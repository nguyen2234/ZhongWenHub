using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Business.Wallet;
using ZhongWenHub.Business.Wallet.SePay;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class VipFulfillmentSqlServerTests
{
    [SqlServerFact]
    public async Task WalletAndSyntheticBankPayments_UpdateOneSubscriptionAndPreserveLedger()
    {
        var anchor = new SqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated SQL Server test connection is required."));
        if (!DatabaseSafetyGuard.IsMigrationVerificationDatabase(anchor.InitialCatalog))
            throw new InvalidOperationException("An isolated migration verification database is required.");
        var name = $"ZhongWenHub_MigrationVerify_{Guid.NewGuid():N}";
        var master = new SqlConnectionStringBuilder(anchor.ConnectionString) { InitialCatalog = "master" };
        var isolated = new SqlConnectionStringBuilder(anchor.ConnectionString) { InitialCatalog = name };
        DatabaseSafetyGuard.ValidateRuntimeConnection(isolated.ConnectionString, "Testing");
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(isolated.ConnectionString);
        var created = false;
        try
        {
            await using (var connection = new SqlConnection(master.ConnectionString))
            {
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = "SELECT DB_ID(@name)";
                command.Parameters.AddWithValue("@name", name);
                var existing = await command.ExecuteScalarAsync();
                if (existing is not null && existing != DBNull.Value) throw new InvalidOperationException("Database already exists.");
                command.Parameters.Clear();
                command.CommandText = $"CREATE DATABASE [{name}]";
                await command.ExecuteNonQueryAsync();
                created = true;
            }
            var dbOptions = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlServer(isolated.ConnectionString).Options;
            await using var db = new ApplicationDbContext(dbOptions);
            await db.Database.MigrateAsync();
            var userId = Guid.NewGuid();
            var config = new TestOptions();
            db.Users.Add(new ApplicationUser { Id = userId, UserName = "vip-test", Email = "vip@example.test" });
            db.UserWallets.Add(new UserWallet { UserId = userId, Balance = 1000000m, Currency = "VND" });
            db.SystemSettings.Add(new SystemSetting { Key = "sepay_config", Value = JsonSerializer.Serialize(config.CurrentValue) });
            await db.SaveChangesAsync();

            var subscriptions = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);
            var sepay = new SePayPollingService(db, new NoNetworkClient(), config, DataProtectionProvider.Create("vip-test"), subscriptions);
            var orders = new VietQrPaymentService(db, subscriptions, sepay);
            async Task<VietQrOrderDto> Buy(string plan, string key, string method = "WALLET") =>
                await orders.CreateOrderAsync(userId, new CreateVietQrOrderRequestDto
                { TargetType = "VIP_PLAN", TargetId = plan, PaymentMethod = method, IdempotencyKey = key });

            var basic = await Buy("Basic", "basic");
            Assert.Equal("CONFIRMED", basic.Status);
            var subscriptionId = (await db.UserSubscriptions.AsNoTracking().SingleAsync(s => s.UserId == userId)).Id;
            var premium = await Buy("Premium", "premium", "QR");
            await sepay.ImportWebhookAsync(new SePayBankTransaction(12345, "TEST", DateTime.UtcNow.ToString("O"),
                config.CurrentValue.AccountNumber, premium.OrderCode, premium.OrderCode, 199000m, 0m, "TEST-12345", "TEST"));
            Assert.Equal("CONFIRMED", (await db.VietQrPaymentOrders.AsNoTracking().SingleAsync(o => o.Id == premium.Id)).Status);
            var current = await subscriptions.GetMySubscriptionAsync(userId);
            Assert.Equal("Premium", current.EffectivePlan);
            Assert.True(current.Entitlements.HasPriorityAiGrading);
            var end = current.EndDate;
            Assert.True((await subscriptions.CancelAsync(userId)).Success);
            Assert.True((await subscriptions.GetMySubscriptionAsync(userId)).CancelAtPeriodEnd);
            Assert.Equal("CONFIRMED", (await Buy("Premium", "renew")).Status);
            current = await subscriptions.GetMySubscriptionAsync(userId);
            Assert.Equal(end!.Value.AddMonths(1), current.EndDate);
            Assert.False(current.CancelAtPeriodEnd);
            Assert.Equal("CONFIRMED", (await Buy("Basic", "downgrade")).Status);
            current = await subscriptions.GetMySubscriptionAsync(userId);
            Assert.Equal("Basic", current.EffectivePlan);
            Assert.False(current.Entitlements.HasPriorityAiGrading);
            Assert.Equal("CONFIRMED", (await Buy("Basic", "downgrade")).Status);
            Assert.Equal(subscriptionId, (await db.UserSubscriptions.AsNoTracking().SingleAsync(s => s.UserId == userId)).Id);
            Assert.Equal(4, await db.VietQrPaymentOrders.CountAsync(o => o.UserId == userId && o.Status == "CONFIRMED"));
            Assert.Equal(4, await db.WalletTransactions.CountAsync(t => t.UserId == userId && t.TransactionType == "VIETQR_VIP_PAYMENT"));
            Assert.Equal(603000m, (await db.UserWallets.AsNoTracking().SingleAsync(w => w.UserId == userId)).Balance);
        }
        finally
        {
            if (created)
            {
                DatabaseSafetyGuard.AssertSafeToDropTestDatabase(isolated.ConnectionString);
                SqlConnection.ClearAllPools();
                await using var connection = new SqlConnection(master.ConnectionString);
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = $"ALTER DATABASE [{name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{name}];";
                await command.ExecuteNonQueryAsync();
            }
        }
    }

    private sealed class TestOptions : IOptionsMonitor<SePayOptions>
    {
        public SePayOptions CurrentValue { get; } = new()
        {
            LivePollingAuthorized = true, PollingEnabled = true, ApiToken = "synthetic-test-token",
            BankCode = "MB", BankName = "Test bank", AccountNumber = "0123456789", AccountHolder = "TEST"
        };
        public SePayOptions Get(string? name) => CurrentValue;
        public IDisposable? OnChange(Action<SePayOptions, string?> listener) => null;
    }

    private sealed class NoNetworkClient : ISePayTransactionClient
    {
        public Task<SePayTransactionPage> GetTransactionsAsync(string? cursor, CancellationToken cancellationToken = default) =>
            throw new InvalidOperationException("External provider calls are forbidden in this test.");
    }
}
