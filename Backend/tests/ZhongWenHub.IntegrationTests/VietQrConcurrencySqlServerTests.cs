using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Business.Wallet;
using ZhongWenHub.Business.Wallet.SePay;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class VietQrConcurrencySqlServerTests : IClassFixture<CustomWebApplicationFactory>, IAsyncLifetime
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly List<Guid> _orders = [];
    private readonly List<string> _transactionIds = [];
    private Guid _studentId;
    private decimal _initialBalance;
    private string? _previousConfig;
    private bool _initialized;

    public VietQrConcurrencySqlServerTests(CustomWebApplicationFactory factory) => _factory = factory;

    private sealed class TestOptions : IOptionsMonitor<SePayOptions>
    {
        public SePayOptions CurrentValue { get; } = new() { LivePollingAuthorized = true };
        public SePayOptions Get(string? name) => CurrentValue;
        public IDisposable? OnChange(Action<SePayOptions, string?> listener) => null;
    }

    private sealed class FakeTransactionClient(SePayBankTransaction transaction) : ISePayTransactionClient
    {
        public Task<SePayTransactionPage> GetTransactionsAsync(string? cursor, CancellationToken cancellationToken = default)
            => Task.FromResult(new SePayTransactionPage([transaction], transaction.Id.ToString()));
    }

    public async Task InitializeAsync()
    {
        var name = DatabaseSafetyGuard.ExtractDatabaseName(_factory.TestConnectionString);
        if (!DatabaseSafetyGuard.IsMigrationVerificationDatabase(name) && !DatabaseSafetyGuard.IsDisposableTestDatabase(name))
            throw new InvalidOperationException("Payment concurrency tests require a disposable database.");
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        _studentId = (await db.Users.SingleAsync(u => u.Email == "student@zhongwenhub.edu.vn")).Id;
        _initialBalance = (await db.UserWallets.FirstOrDefaultAsync(w => w.UserId == _studentId))?.Balance ?? 0m;
        var setting = await db.SystemSettings.SingleOrDefaultAsync(x => x.Key == "sepay_config");
        _previousConfig = setting?.Value;
        var config = JsonSerializer.Serialize(new SePayOptions
        {
            ApiToken = "synthetic-test-token", BankCode = "MB", BankName = "Test bank",
            AccountNumber = "0123456789", AccountHolder = "TEST", PollingEnabled = true
        });
        if (setting == null) db.SystemSettings.Add(new SystemSetting { Key = "sepay_config", Value = config });
        else setting.Value = config;
        await db.SaveChangesAsync();
        _initialized = true;
    }

    private SePayPollingService CreatePolling(IServiceProvider services, SePayBankTransaction transaction) =>
        new(services.GetRequiredService<ApplicationDbContext>(), new FakeTransactionClient(transaction),
            new TestOptions(), services.GetRequiredService<IDataProtectionProvider>(),
            services.GetRequiredService<ISubscriptionService>());

    private async Task<VietQrOrderDto> CreateOrderAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var services = scope.ServiceProvider;
        var dummy = new SePayBankTransaction(1, "MB", null, "0123456789", null, null, 0, 0, null, "MB");
        var service = new VietQrPaymentService(services.GetRequiredService<ApplicationDbContext>(),
            services.GetRequiredService<ISubscriptionService>(), CreatePolling(services, dummy));
        var order = await service.CreateOrderAsync(_studentId, new CreateVietQrOrderRequestDto
        {
            TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 50000m
        });
        _orders.Add(order.Id);
        return order;
    }

    private SePayBankTransaction TransactionFor(VietQrOrderDto order, long id) =>
        new(id, "MB", DateTime.UtcNow.AddHours(7).AddSeconds(2).ToString("yyyy-MM-dd HH:mm:ss"),
            "0123456789", null, order.OrderCode, 50000m, 0m, $"TEST-{id}", "MB");

    private async Task ImportAsync(SePayBankTransaction transaction)
    {
        // Concurrent SQL Server serializable transactions can deadlock. Retry
        // only a deadlock or duplicate-key race using a fresh context.
        for (var attempt = 0; ; attempt++)
        {
            using var scope = _factory.Services.CreateScope();
            try
            {
                var client = new FakeTransactionClient(transaction);
                var page = await client.GetTransactionsAsync(null);
                await CreatePolling(scope.ServiceProvider, transaction).ImportWebhookAsync(page.Transactions.Single());
                return;
            }
            catch (Exception ex) when (attempt < 4 && IsSqlRace(ex))
            {
                await Task.Delay(25 * (attempt + 1));
            }
        }
    }

    private static bool IsSqlRace(Exception ex) =>
        ex is SqlException sql && sql.Number is 1205 or 2601 or 2627
        || ex.InnerException is not null && IsSqlRace(ex.InnerException);

    [Fact]
    public async Task ConcurrentWalletTopupConfirmation_CreditsExactlyOnce()
    {
        var order = await CreateOrderAsync();
        var id = Random.Shared.NextInt64(1000000000, long.MaxValue);
        _transactionIds.Add(id.ToString());
        var transaction = TransactionFor(order, id);
        await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Task.Run(() => ImportAsync(transaction))));

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.Equal(_initialBalance + 50000m, (await db.UserWallets.SingleAsync(w => w.UserId == _studentId)).Balance);
        var confirmed = await db.VietQrPaymentOrders.SingleAsync(o => o.Id == order.Id);
        Assert.Equal("CONFIRMED", confirmed.Status);
        Assert.Equal(1, await db.WalletTransactions.CountAsync(t => t.ReferenceCode == confirmed.OrderCode && t.TransactionType == "VIETQR_TOPUP"));
        Assert.Equal(1, await db.SePayTransactions.CountAsync(t => t.ProviderTransactionId == id.ToString()));
    }

    [Fact]
    public async Task ReplayedProviderTransaction_CannotCreditAnotherOrder()
    {
        var first = await CreateOrderAsync();
        var second = await CreateOrderAsync();
        var id = Random.Shared.NextInt64(1000000000, long.MaxValue);
        _transactionIds.Add(id.ToString());
        await ImportAsync(TransactionFor(first, id));
        await ImportAsync(TransactionFor(second, id));

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.Equal("CONFIRMED", (await db.VietQrPaymentOrders.SingleAsync(o => o.Id == first.Id)).Status);
        Assert.Equal("PENDING", (await db.VietQrPaymentOrders.SingleAsync(o => o.Id == second.Id)).Status);
        Assert.Equal(_initialBalance + 50000m, (await db.UserWallets.SingleAsync(w => w.UserId == _studentId)).Balance);
        Assert.Equal(1, await db.SePayTransactions.CountAsync(t => t.ProviderTransactionId == id.ToString()));
        Assert.Equal(1, await db.WalletTransactions.CountAsync(t => t.ReferenceCode == first.OrderCode && t.TransactionType == "VIETQR_TOPUP"));
        Assert.Equal(0, await db.WalletTransactions.CountAsync(t => t.ReferenceCode == second.OrderCode && t.TransactionType == "VIETQR_TOPUP"));
    }

    public async Task DisposeAsync()
    {
        if (!_initialized) return;
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var orderCodes = await db.VietQrPaymentOrders.Where(o => _orders.Contains(o.Id)).Select(o => o.OrderCode).ToListAsync();
        await db.SePayTransactions.Where(t => _transactionIds.Contains(t.ProviderTransactionId)).ExecuteDeleteAsync();
        await db.VietQrPaymentOrders.Where(o => _orders.Contains(o.Id)).ExecuteDeleteAsync();
        await db.WalletTransactions.Where(t => orderCodes.Contains(t.ReferenceCode)).ExecuteDeleteAsync();
        var wallet = await db.UserWallets.FirstOrDefaultAsync(w => w.UserId == _studentId);
        if (wallet != null) wallet.Balance = _initialBalance;
        var setting = await db.SystemSettings.SingleOrDefaultAsync(x => x.Key == "sepay_config");
        if (setting != null)
        {
            if (_previousConfig == null) db.SystemSettings.Remove(setting);
            else setting.Value = _previousConfig;
        }
        await db.SaveChangesAsync();
    }
}
