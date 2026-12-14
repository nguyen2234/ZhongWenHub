using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Business.Wallet;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class WalletFinancialConcurrencySqlServerTests
{
    private static ApplicationDbContext CreateSqlServerContext()
    {
        var cs = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
                 ?? throw new InvalidOperationException("ZHONGWENHUB_TEST_SQLSERVER_CS is not configured.");

        var builder = new SqlConnectionStringBuilder(cs);
        if (!DatabaseSafetyGuard.IsAuthorizedTestDatabase(builder.InitialCatalog))
        {
            throw new InvalidOperationException(
                $"Refusing to run SQL Server integration tests against '{builder.InitialCatalog}'. Use ZhongWenHub_Test or an authorized isolated MigrationVerify database.");
        }

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer(cs)
            .Options;
        return new ApplicationDbContext(options);
    }

    private sealed class TestPaymentProviderAdapter : IPaymentProviderAdapter
    {
        public string ProviderName => "TestAdapter";
        public bool IsReady() => true;
        public bool VerifyWebhook(string rawBody, IReadOnlyDictionary<string, string> headers, PaymentWebhookConfirmationDto payload) => true;
    }

    private static readonly SemaphoreSlim MigrateLock = new(1, 1);
    private static bool _migrated;

    private static async Task<(Guid AdminId, Guid UserId, Guid WalletId)> SeedUsersAndWalletAsync(decimal initialBalance)
    {
        await using var db = CreateSqlServerContext();
        if (!_migrated)
        {
            await MigrateLock.WaitAsync();
            try
            {
                if (!_migrated)
                {
                    await db.Database.MigrateAsync();
                    _migrated = true;
                }
            }
            finally
            {
                MigrateLock.Release();
            }
        }
        var adminId = Guid.NewGuid();
        var userId = Guid.NewGuid();
        var walletId = Guid.NewGuid();
        var suffix = userId.ToString("N")[..10];

        db.Users.AddRange(
            new ApplicationUser
            {
                Id = adminId,
                UserName = $"adm_{suffix}",
                NormalizedUserName = $"ADM_{suffix}".ToUpperInvariant(),
                Email = $"adm_{suffix}@zhongwenhub.test",
                NormalizedEmail = $"ADM_{suffix}@ZHONGWENHUB.TEST",
                DisplayName = "Test Admin",
                EmailConfirmed = true,
                SecurityStamp = Guid.NewGuid().ToString("N")
            },
            new ApplicationUser
            {
                Id = userId,
                UserName = $"stu_{suffix}",
                NormalizedUserName = $"STU_{suffix}".ToUpperInvariant(),
                Email = $"stu_{suffix}@zhongwenhub.test",
                NormalizedEmail = $"STU_{suffix}@ZHONGWENHUB.TEST",
                DisplayName = "Test Student",
                EmailConfirmed = true,
                SecurityStamp = Guid.NewGuid().ToString("N")
            });

        db.UserWallets.Add(new UserWallet
        {
            Id = walletId,
            UserId = userId,
            Balance = initialBalance,
            Currency = "VND",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        });

        await db.SaveChangesAsync();
        return (adminId, userId, walletId);
    }

    [SqlServerFact]
    public async Task ConcurrentAdminAdjustments_ShouldPreserveEveryAdjustment_AndZeroDiscrepancy()
    {
        var (adminId, userId, walletId) = await SeedUsersAndWalletAsync(100_000m);
        const int workers = 6;
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        var successes = 0;
        var tasks = Enumerable.Range(0, workers).Select(async i =>
        {
            await gate.Task;
            await using var db = CreateSqlServerContext();
            var svc = new WalletService(db, new[] { new TestPaymentProviderAdapter() });
            try
            {
                await svc.AdminAdjustBalanceAsync(adminId, new AdminWalletAdjustRequestDto(userId, 10_000m, $"Concurrent adjust #{i}"));
                Interlocked.Increment(ref successes);
            }
            catch (Exception ex) when (ex is InvalidOperationException or DbUpdateConcurrencyException)
            {
                // Expected under Serializable/RowVersion contention; must not partially commit.
            }
        }).ToArray();

        gate.SetResult();
        await Task.WhenAll(tasks);

        await using var verifyDb = CreateSqlServerContext();
        var wallet = await verifyDb.UserWallets.AsNoTracking().FirstAsync(w => w.Id == walletId);
        var txCount = await verifyDb.WalletTransactions.AsNoTracking().CountAsync(t => t.WalletId == walletId);
        var auditCount = await verifyDb.AuthAuditRecords.AsNoTracking().CountAsync(a => a.UserId == userId && a.Action == "WALLET_ADMIN_ADJUST");

        Assert.True(successes >= 1);
        Assert.Equal(100_000m + successes * 10_000m, wallet.Balance);
        Assert.Equal(successes, txCount);
        Assert.Equal(successes, auditCount);
    }

    [SqlServerFact]
    public async Task ConcurrentDebits_ShouldNeverOverdrawBalance()
    {
        var (adminId, userId, walletId) = await SeedUsersAndWalletAsync(200_000m);
        const int workers = 4;
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var successes = 0;
        var failures = 0;

        var tasks = Enumerable.Range(0, workers).Select(async i =>
        {
            await gate.Task;
            await using var db = CreateSqlServerContext();
            var svc = new WalletService(db, new[] { new TestPaymentProviderAdapter() });
            try
            {
                await svc.AdminAdjustBalanceAsync(adminId, new AdminWalletAdjustRequestDto(userId, -120_000m, $"Concurrent debit #{i}"));
                Interlocked.Increment(ref successes);
            }
            catch (InvalidOperationException)
            {
                Interlocked.Increment(ref failures);
            }
        }).ToArray();

        gate.SetResult();
        await Task.WhenAll(tasks);

        await using var verifyDb = CreateSqlServerContext();
        var wallet = await verifyDb.UserWallets.AsNoTracking().FirstAsync(w => w.Id == walletId);
        Assert.Equal(80_000m, wallet.Balance);
        Assert.Equal(1, successes);
        Assert.Equal(workers - 1, failures);
    }

    [SqlServerFact]
    public async Task LateDepositCallback_AndConcurrentDuplicates_ShouldCommitExpiredAndSingleAudit()
    {
        var (_, userId, walletId) = await SeedUsersAndWalletAsync(50_000m);
        var refCode = $"ZWH-LATE-{Guid.NewGuid():N}"[..20];
        var txId = Guid.NewGuid();

        await using (var seedDb = CreateSqlServerContext())
        {
            seedDb.WalletTransactions.Add(new WalletTransaction
            {
                Id = txId,
                WalletId = walletId,
                UserId = userId,
                TransactionType = "DEPOSIT",
                Status = "PENDING",
                Amount = 100_000m,
                BalanceBefore = 50_000m,
                BalanceAfter = 50_000m,
                ReferenceCode = refCode,
                Reason = "Expired test deposit",
                ExpiresAt = DateTime.UtcNow.AddMinutes(-10),
                CreatedAt = DateTime.UtcNow.AddMinutes(-40),
                UpdatedAt = DateTime.UtcNow.AddMinutes(-40)
            });
            await seedDb.SaveChangesAsync();
        }

        const int workers = 3;
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var tasks = Enumerable.Range(0, workers).Select(async i =>
        {
            await gate.Task;
            await using var db = CreateSqlServerContext();
            var svc = new WalletService(db, new[] { new TestPaymentProviderAdapter() });
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                svc.ConfirmDepositPaymentAsync(new PaymentWebhookConfirmationDto(
                    ReferenceCode: refCode,
                    ProviderTransactionId: $"ptx-{i}",
                    AmountVnd: 100_000m,
                    PaymentProvider: "TestAdapter",
                    Status: "COMPLETED",
                    RawPayloadJson: "{}",
                    Currency: "VND")));
        }).ToArray();

        gate.SetResult();
        await Task.WhenAll(tasks);

        await using var verifyDb = CreateSqlServerContext();
        var wallet = await verifyDb.UserWallets.AsNoTracking().FirstAsync(w => w.Id == walletId);
        var tx = await verifyDb.WalletTransactions.AsNoTracking().FirstAsync(t => t.Id == txId);
        var auditCount = await verifyDb.AuthAuditRecords.AsNoTracking()
            .CountAsync(a => a.UserId == userId && a.Action == "WALLET_LATE_PAYMENT_RECONCILIATION_REQUIRED");

        Assert.Equal(50_000m, wallet.Balance);
        Assert.Equal("EXPIRED", tx.Status);
        Assert.Equal(1, auditCount);
    }

    [SqlServerFact]
    public async Task Idempotency_SameKeyDifferentPayload_ShouldThrowConflict_AndPreserveState()
    {
        var (_, userId, walletId) = await SeedUsersAndWalletAsync(100_000m);
        var key = $"idem-{Guid.NewGuid():N}";

        await using var db1 = CreateSqlServerContext();
        var svc1 = new WalletService(db1, new[] { new TestPaymentProviderAdapter() });
        var first = await svc1.CreateDepositRequestAsync(userId, new CreateDepositRequestDto(50_000m, key, "First"));

        await using var db2 = CreateSqlServerContext();
        var svc2 = new WalletService(db2, new[] { new TestPaymentProviderAdapter() });
        var replay = await svc2.CreateDepositRequestAsync(userId, new CreateDepositRequestDto(50_000m, key, "Replay"));
        Assert.Equal(first.TransactionId, replay.TransactionId);

        await using var db3 = CreateSqlServerContext();
        var svc3 = new WalletService(db3, new[] { new TestPaymentProviderAdapter() });
        await Assert.ThrowsAsync<IdempotencyConflictException>(() =>
            svc3.CreateDepositRequestAsync(userId, new CreateDepositRequestDto(75_000m, key, "Mismatch")));

        await using var verifyDb = CreateSqlServerContext();
        var wallet = await verifyDb.UserWallets.AsNoTracking().FirstAsync(w => w.Id == walletId);
        var txCount = await verifyDb.WalletTransactions.AsNoTracking().CountAsync(t => t.WalletId == walletId);
        Assert.Equal(100_000m, wallet.Balance);
        Assert.Equal(1, txCount);
    }

    [SqlServerFact]
    public async Task Reconciliation_AfterConcurrentOperations_ShouldHaveZeroDiscrepancy()
    {
        var (adminId, userId, walletId) = await SeedUsersAndWalletAsync(0m);

        await using (var db = CreateSqlServerContext())
        {
            var svc = new WalletService(db, new[] { new TestPaymentProviderAdapter() });
            await svc.AdminAdjustBalanceAsync(adminId, new AdminWalletAdjustRequestDto(userId, 150_000m, "Credit"));
            await svc.AdminAdjustBalanceAsync(adminId, new AdminWalletAdjustRequestDto(userId, -40_000m, "Debit"));
        }

        await using var verifyDb = CreateSqlServerContext();
        var verifySvc = new WalletService(verifyDb, new[] { new TestPaymentProviderAdapter() });
        var report = await verifySvc.GetReconciliationReportAsync(userId);
        var item = Assert.Single(report.Items);
        Assert.Equal(110_000m, item.WalletBalance);
        Assert.Equal(0m, item.Discrepancy);
        Assert.True(item.IsBalanced);
    }
}
