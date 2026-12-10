using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class VietQrMigrationSqlServerTests
{
    private sealed record LedgerSnapshot(Guid Id, decimal Amount, decimal BalanceBefore, decimal BalanceAfter, string TransactionType, string Status, string? ReferenceCode);

    [Fact]
    public async Task EnforceVietQrSingleOpenOrderIndex_DeduplicatesSafely_PreservesReportedTransfers_AndSupportsRollbackReapply()
    {
        var dbName = $"ZhongWenHub_Clean_{Guid.NewGuid():N}";
        var testConnection = new SqlConnectionStringBuilder(
            Environment.GetEnvironmentVariable("TEST_SQLSERVER_CONNECTION_STRING")
            ?? "Server=.\\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;");
        if (!DatabaseSafetyGuard.IsAuthorizedTestDatabase(testConnection.InitialCatalog))
        {
            throw new InvalidOperationException("VietQR migration test requires an explicitly authorized isolated test database (ZhongWenHub_Test, ZhongWenHub_FreshTest, or ZhongWenHub_Clean_{GUID}).");
        }

        var masterConnection = new SqlConnectionStringBuilder(testConnection.ConnectionString) { InitialCatalog = "master" };
        testConnection.InitialCatalog = dbName;
        var connStr = testConnection.ConnectionString;
        var masterConnStr = masterConnection.ConnectionString;

        DatabaseSafetyGuard.ValidateRuntimeConnection(connStr, "Testing");

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer(connStr)
            .Options;

        try
        {
            using (var db = new ApplicationDbContext(options))
            {
                var migrator = db.GetService<IMigrator>();
                await migrator.MigrateAsync("20261204150304_AddVietQrBankAndRefundReferences");

                var studentId = Guid.NewGuid();
                db.Users.Add(new ApplicationUser
                {
                    Id = studentId,
                    Email = "migtest@zhongwenhub.test",
                    UserName = "migtest@zhongwenhub.test",
                    DisplayName = "Migration Test Student",
                });
                var wallet = new UserWallet { UserId = studentId, Balance = 123456m, Currency = "VND" };
                db.UserWallets.Add(wallet);
                db.WalletTransactions.Add(new WalletTransaction
                {
                    Wallet = wallet,
                    UserId = studentId,
                    Amount = 23456m,
                    BalanceBefore = 100000m,
                    BalanceAfter = 123456m,
                    TransactionType = "ADMIN_ADJUST",
                    Status = "COMPLETED",
                    Reason = "VietQR migration invariant test",
                    ReferenceCode = "VQR-MIGRATION-LEDGER",
                });
                await db.SaveChangesAsync();

                var balanceBefore = await db.UserWallets.AsNoTracking().Where(w => w.UserId == studentId).Select(w => w.Balance).SingleAsync();
                var ledgerBefore = await db.WalletTransactions.AsNoTracking().Where(t => t.UserId == studentId)
                    .Select(t => new LedgerSnapshot(t.Id, t.Amount, t.BalanceBefore, t.BalanceAfter, t.TransactionType, t.Status, t.ReferenceCode))
                    .ToListAsync();

                var now = DateTime.UtcNow;
                var orderPendingOld = new VietQrPaymentOrder
                {
                    OrderCode = "ZWHQRMIG01",
                    UserId = studentId,
                    TargetType = "VIP_PLAN",
                    TargetId = "Premium",
                    TargetTitle = "Premium",
                    AmountVnd = 199000m,
                    Status = "PENDING",
                    BankCode = "MB",
                    BankName = "MB Bank",
                    AccountNumber = "0123456789",
                    AccountHolder = "ZHONGWENHUB",
                    TransferContent = "ZWHQRMIG01",
                    QrImageUrl = "https://img.vietqr.io/1.png",
                    CreatedAt = now.AddMinutes(-20),
                };
                var orderAwaitingOlder = new VietQrPaymentOrder
                {
                    OrderCode = "ZWHQRMIG02",
                    UserId = studentId,
                    TargetType = "VIP_PLAN",
                    TargetId = "Premium",
                    TargetTitle = "Premium",
                    AmountVnd = 199000m,
                    Status = "AWAITING_VERIFICATION",
                    StudentTransferredAt = now.AddMinutes(-10),
                    BankCode = "MB",
                    BankName = "MB Bank",
                    AccountNumber = "0123456789",
                    AccountHolder = "ZHONGWENHUB",
                    TransferContent = "ZWHQRMIG02",
                    QrImageUrl = "https://img.vietqr.io/2.png",
                    CreatedAt = now.AddMinutes(-15),
                };
                var orderAwaitingNewest = new VietQrPaymentOrder
                {
                    OrderCode = "ZWHQRMIG03",
                    UserId = studentId,
                    TargetType = "VIP_PLAN",
                    TargetId = "Premium",
                    TargetTitle = "Premium",
                    AmountVnd = 199000m,
                    Status = "AWAITING_VERIFICATION",
                    StudentTransferredAt = now.AddMinutes(-1),
                    BankCode = "MB",
                    BankName = "MB Bank",
                    AccountNumber = "0123456789",
                    AccountHolder = "ZHONGWENHUB",
                    TransferContent = "ZWHQRMIG03",
                    QrImageUrl = "https://img.vietqr.io/3.png",
                    CreatedAt = now.AddMinutes(-5),
                };

                db.VietQrPaymentOrders.AddRange(orderPendingOld, orderAwaitingOlder, orderAwaitingNewest);
                await db.SaveChangesAsync();

                // Apply latest migration without any manual cleanup
                await migrator.MigrateAsync();

                var allOrders = await db.VietQrPaymentOrders
                    .AsNoTracking()
                    .Where(o => o.UserId == studentId)
                    .ToListAsync();

                Assert.Equal(3, allOrders.Count);
                Assert.Equal("AWAITING_VERIFICATION", allOrders.Single(o => o.OrderCode == "ZWHQRMIG03").Status);
                Assert.Equal("RECONCILE_DUPLICATE", allOrders.Single(o => o.OrderCode == "ZWHQRMIG02").Status);
                Assert.Equal("RECONCILE_DUPLICATE", allOrders.Single(o => o.OrderCode == "ZWHQRMIG01").Status);
                await AssertWalletAndLedgerUnchangedAsync(db, studentId, balanceBefore, ledgerBefore);

                // Unique index blocks inserting another open order for same (UserId, TargetType, TargetId)
                db.VietQrPaymentOrders.Add(new VietQrPaymentOrder
                {
                    OrderCode = "ZWHQRMIG04",
                    UserId = studentId,
                    TargetType = "VIP_PLAN",
                    TargetId = "Premium",
                    TargetTitle = "Premium",
                    AmountVnd = 199000m,
                    Status = "PENDING",
                    BankCode = "MB",
                    BankName = "MB Bank",
                    AccountNumber = "0123456789",
                    AccountHolder = "ZHONGWENHUB",
                    TransferContent = "ZWHQRMIG04",
                    QrImageUrl = "https://img.vietqr.io/4.png",
                });
                await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
                db.ChangeTracker.Clear();

                // Verify rollback and reapply
                await migrator.MigrateAsync("20261204150304_AddVietQrBankAndRefundReferences");
                await AssertWalletAndLedgerUnchangedAsync(db, studentId, balanceBefore, ledgerBefore);
                await db.Database.ExecuteSqlRawAsync(@"
UPDATE vietqr_payment_orders
SET Status = 'CANCELLED', AdminNote = N'Đơn PENDING trùng tự động đóng khi migrate.'
WHERE OrderCode = 'ZWHQRMIG01';");
                await migrator.MigrateAsync("20261205003904_EnforceVietQrSingleOpenOrderIndex");
                Assert.Equal("CANCELLED", await db.VietQrPaymentOrders.AsNoTracking().Where(o => o.OrderCode == "ZWHQRMIG01").Select(o => o.Status).SingleAsync());
                await migrator.MigrateAsync();

                var afterReapplyOrders = await db.VietQrPaymentOrders.AsNoTracking().Where(o => o.UserId == studentId).ToListAsync();
                Assert.Equal(3, afterReapplyOrders.Count);
                Assert.Equal("AWAITING_VERIFICATION", afterReapplyOrders.Single(order => order.OrderCode == "ZWHQRMIG03").Status);
                Assert.All(afterReapplyOrders.Where(order => order.OrderCode != "ZWHQRMIG03"), order => Assert.Equal("RECONCILE_DUPLICATE", order.Status));
                await AssertWalletAndLedgerUnchangedAsync(db, studentId, balanceBefore, ledgerBefore);

                db.VietQrPaymentOrders.Add(new VietQrPaymentOrder
                {
                    OrderCode = "ZWHQRMIG05", UserId = studentId, TargetType = "VIP_PLAN", TargetId = "Premium",
                    TargetTitle = "Premium", AmountVnd = 199000m, Status = "PENDING", BankCode = "MB", BankName = "MB Bank",
                    AccountNumber = "0123456789", AccountHolder = "ZHONGWENHUB", TransferContent = "ZWHQRMIG05",
                    QrImageUrl = "https://img.vietqr.io/5.png",
                });
                await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
                db.ChangeTracker.Clear();

                Assert.False(db.Database.HasPendingModelChanges());
            }
        }
        finally
        {
            await using var masterConn = new SqlConnection(masterConnStr);
            await masterConn.OpenAsync();
            await using var cmd = masterConn.CreateCommand();
            cmd.CommandText = $"IF DB_ID(N'{dbName}') IS NOT NULL BEGIN ALTER DATABASE [{dbName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{dbName}]; END";
            await cmd.ExecuteNonQueryAsync();
        }
    }

    private static async Task AssertWalletAndLedgerUnchangedAsync(
        ApplicationDbContext db,
        Guid studentId,
        decimal expectedBalance,
        IReadOnlyCollection<LedgerSnapshot> expectedLedger)
    {
        var balanceAfter = await db.UserWallets.AsNoTracking().Where(w => w.UserId == studentId).Select(w => w.Balance).SingleAsync();
        Assert.Equal(expectedBalance, balanceAfter);

        var ledgerAfter = await db.WalletTransactions.AsNoTracking().Where(t => t.UserId == studentId)
            .Select(t => new { t.Id, t.Amount, t.BalanceBefore, t.BalanceAfter, t.TransactionType, t.Status, t.ReferenceCode })
            .ToListAsync();
        Assert.Equal(expectedLedger.Count, ledgerAfter.Count);
        foreach (var before in expectedLedger)
        {
            Assert.Contains(ledgerAfter, after => after.Id == before.Id && after.Amount == before.Amount
                && after.BalanceBefore == before.BalanceBefore && after.BalanceAfter == before.BalanceAfter
                && after.TransactionType == before.TransactionType && after.Status == before.Status
                && after.ReferenceCode == before.ReferenceCode);
        }
    }
}
