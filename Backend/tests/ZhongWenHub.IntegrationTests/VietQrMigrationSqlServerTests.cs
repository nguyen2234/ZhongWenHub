using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class VietQrMigrationSqlServerTests
{
    private sealed record LedgerSnapshot(Guid Id, decimal Amount, decimal BalanceBefore, decimal BalanceAfter, string TransactionType, string Status, string? ReferenceCode);

    [Fact]
    public async Task EnforceVietQrSingleOpenOrderIndex_DeduplicatesSafely_PreservesReportedTransfers_AndSupportsRollbackReapply()
    {
        var dbName = $"ZhongWenHub_MigrationVerify_{Guid.NewGuid():N}";
        var testConnection = new SqlConnectionStringBuilder(
            Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? Environment.GetEnvironmentVariable("TEST_SQLSERVER_CONNECTION_STRING")
            ?? "Server=.\\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;");
        if (!DatabaseSafetyGuard.IsAuthorizedTestDatabase(testConnection.InitialCatalog))
        {
            throw new InvalidOperationException("VietQR migration verification requires an authorized isolated test database as its SQL Server anchor.");
        }

        var masterConnection = new SqlConnectionStringBuilder(testConnection.ConnectionString) { InitialCatalog = "master" };
        testConnection.InitialCatalog = dbName;
        var connStr = testConnection.ConnectionString;
        var masterConnStr = masterConnection.ConnectionString;

        DatabaseSafetyGuard.ValidateRuntimeConnection(connStr, "Testing");
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(connStr);

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer(connStr)
            .Options;

        var createdByThisInvocation = false;
        try
        {
            await using (var masterConn = new SqlConnection(masterConnStr))
            {
                await masterConn.OpenAsync();
                await using var createCmd = masterConn.CreateCommand();
                createCmd.CommandText = "SELECT DB_ID(@name)";
                createCmd.Parameters.AddWithValue("@name", dbName);
                var existingDbId = await createCmd.ExecuteScalarAsync();
                if (existingDbId != null && existingDbId != DBNull.Value)
                    throw new InvalidOperationException($"Refusing to use pre-existing migration verification database '{dbName}'.");
                createCmd.Parameters.Clear();
                createCmd.CommandText = $"CREATE DATABASE [{dbName}]";
                await createCmd.ExecuteNonQueryAsync();
                createdByThisInvocation = true;
            }

            using (var db = new ApplicationDbContext(options))
            {
                var migrator = db.GetService<IMigrator>();
                // Build the schema only up to the migration under test. Seed duplicate
                // legacy orders before the unique index migration is applied.
                await migrator.MigrateAsync("20261204150304_AddVietQrBankAndRefundReferences");

                var studentId = Guid.NewGuid();
                var teacherId = Guid.NewGuid();
                db.Users.Add(new ApplicationUser
                {
                    Id = studentId,
                    Email = "migtest@zhongwenhub.test",
                    UserName = "migtest@zhongwenhub.test",
                    DisplayName = "Migration Test Student",
                });
                db.Users.Add(new ApplicationUser
                {
                    Id = teacherId,
                    Email = "migteacher@zhongwenhub.test",
                    UserName = "migteacher@zhongwenhub.test",
                    DisplayName = "Migration Test Teacher",
                });
                var teachingClass = new TeachingClass
                {
                    TeacherId = teacherId,
                    Name = "Migration invariant class",
                    Code = "MIG-001",
                    HskLevelId = "level-hsk-1",
                    Status = "ACTIVE",
                    StartDate = DateTime.UtcNow.Date,
                    LocationType = "ONLINE",
                };
                db.TeachingClasses.Add(teachingClass);
                db.TeachingClassAttendances.Add(new TeachingClassAttendance
                {
                    ClassId = teachingClass.Id,
                    StudentId = studentId,
                    AttendanceDate = DateTime.UtcNow.Date,
                    Status = "PRESENT",
                    RecordedByTeacherId = teacherId,
                    Notes = "Preserve across upgrade",
                });
                await db.SaveChangesAsync();
                // Seed the legacy wallet schema with SQL because the current EF model
                // includes reservation/ledger columns introduced by later migrations.
                var walletId = Guid.NewGuid();
                var ledgerId = Guid.NewGuid();
                var seededAt = DateTime.UtcNow;
                await db.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO [user_wallets] ([Id],[UserId],[Balance],[Currency],[CreatedAt],[UpdatedAt])
                    VALUES ({walletId},{studentId},{123456m},{"VND"},{seededAt},{null});
                    INSERT INTO [wallet_transactions] ([Id],[WalletId],[UserId],[Amount],[BalanceBefore],[BalanceAfter],[TransactionType],[Reason],[PerformedByAdminId],[CreatedAt],[UpdatedAt])
                    VALUES ({ledgerId},{walletId},{studentId},{23456m},{100000m},{123456m},{"ADMIN_ADJUST"},{"VietQR migration invariant test"},{null},{seededAt},{null});
                    """);

                var classId = teachingClass.Id;
                var attendanceId = await db.TeachingClassAttendances.AsNoTracking()
                    .Where(a => a.ClassId == classId).Select(a => a.Id).SingleAsync();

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

                // Insert legacy rows using the pre-expiry schema. The runtime model is
                // newer than the migration point, so EF would otherwise reference the
                // not-yet-created ExpiresAt column while arranging this upgrade fixture.
                foreach (var legacyOrder in new[] { orderPendingOld, orderAwaitingOlder, orderAwaitingNewest })
                {
                    await db.Database.ExecuteSqlInterpolatedAsync($"""
                        INSERT INTO [vietqr_payment_orders]
                            ([Id],[CreatedAt],[UpdatedAt],[OrderCode],[UserId],[TargetType],[TargetId],[TargetTitle],[TeacherId],[EnrollmentId],[AmountVnd],[Status],[BankCode],[BankName],[AccountNumber],[AccountHolder],[TransferContent],[QrImageUrl],[StudentTransferredAt],[StudentNote],[ReviewedByAdminId],[ReviewedAt],[AdminNote],[BankTransactionReference],[RefundReference],[RefundedByAdminId],[RefundedAt],[RefundNote],[WalletTransactionId])
                        VALUES
                            ({legacyOrder.Id},{legacyOrder.CreatedAt},{legacyOrder.UpdatedAt},{legacyOrder.OrderCode},{legacyOrder.UserId},{legacyOrder.TargetType},{legacyOrder.TargetId},{legacyOrder.TargetTitle},{legacyOrder.TeacherId},{legacyOrder.EnrollmentId},{legacyOrder.AmountVnd},{legacyOrder.Status},{legacyOrder.BankCode},{legacyOrder.BankName},{legacyOrder.AccountNumber},{legacyOrder.AccountHolder},{legacyOrder.TransferContent},{legacyOrder.QrImageUrl},{legacyOrder.StudentTransferredAt},{legacyOrder.StudentNote},{legacyOrder.ReviewedByAdminId},{legacyOrder.ReviewedAt},{legacyOrder.AdminNote},{legacyOrder.BankTransactionReference},{legacyOrder.RefundReference},{legacyOrder.RefundedByAdminId},{legacyOrder.RefundedAt},{legacyOrder.RefundNote},{legacyOrder.WalletTransactionId})
                        """);
                }

                // Apply the duplicate reconciliation migration before adding a new
                // legacy PENDING order, then run the remaining migrations.
                await migrator.MigrateAsync("20261205020938_ReconcileDuplicatePendingOrders");
                var legacyPendingId = Guid.NewGuid();
                var legacyPendingCreatedAt = now.AddMinutes(-45);
                await db.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO [vietqr_payment_orders]
                        ([Id],[CreatedAt],[UpdatedAt],[OrderCode],[UserId],[TargetType],[TargetId],[TargetTitle],[TeacherId],[EnrollmentId],[AmountVnd],[Status],[BankCode],[BankName],[AccountNumber],[AccountHolder],[TransferContent],[QrImageUrl],[StudentTransferredAt],[StudentNote],[ReviewedByAdminId],[ReviewedAt],[AdminNote],[BankTransactionReference],[RefundReference],[RefundedByAdminId],[RefundedAt],[RefundNote],[WalletTransactionId])
                    VALUES
                        ({legacyPendingId},{legacyPendingCreatedAt},{null},{"ZWHQRMIG05"},{studentId},{"VIP_PLAN"},{"Gold"},{"Gold"},{null},{null},{199000m},{"PENDING"},{"MB"},{"MB Bank"},{"0123456789"},{"ZHONGWENHUB"},{"ZWHQRMIG05"},{"https://img.vietqr.io/5.png"},{null},{null},{null},{null},{null},{null},{null},{null},{null},{null},{null})
                    """);

                // Apply the VietQR index migration and subsequent SePay/withdrawal
                // schema changes after seeding legacy data.
                await migrator.MigrateAsync();

                var allOrders = await db.VietQrPaymentOrders
                    .AsNoTracking()
                    .Where(o => o.UserId == studentId)
                    .ToListAsync();

                Assert.Equal(4, allOrders.Count);
                Assert.Equal("Migration invariant class", await db.TeachingClasses.AsNoTracking()
                    .Where(c => c.Id == classId).Select(c => c.Name).SingleAsync());
                Assert.Equal("PRESENT", await db.TeachingClassAttendances.AsNoTracking()
                    .Where(a => a.Id == attendanceId).Select(a => a.Status).SingleAsync());
                Assert.Equal("AWAITING_VERIFICATION", allOrders.Single(o => o.OrderCode == "ZWHQRMIG03").Status);
                Assert.Equal("RECONCILE_DUPLICATE", allOrders.Single(o => o.OrderCode == "ZWHQRMIG02").Status);
                Assert.Equal("RECONCILE_DUPLICATE", allOrders.Single(o => o.OrderCode == "ZWHQRMIG01").Status);
                var migratedPending = allOrders.Single(o => o.OrderCode == "ZWHQRMIG05");
                Assert.Equal("PENDING", migratedPending.Status);
                Assert.Equal(legacyPendingCreatedAt.AddMinutes(30), migratedPending.ExpiresAt);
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
                await migrator.MigrateAsync("20261204140622_AddSimpleVietQrPayment");
                await AssertWalletAndLedgerUnchangedAsync(db, studentId, balanceBefore, ledgerBefore);
                await db.Database.ExecuteSqlRawAsync(@"
UPDATE vietqr_payment_orders
SET Status = 'CANCELLED', AdminNote = N'Đơn PENDING trùng tự động đóng khi migrate.'
WHERE OrderCode = 'ZWHQRMIG01';");
                await migrator.MigrateAsync("20261205003904_EnforceVietQrSingleOpenOrderIndex");
                Assert.Equal("CANCELLED", await db.VietQrPaymentOrders.AsNoTracking().Where(o => o.OrderCode == "ZWHQRMIG01").Select(o => o.Status).SingleAsync());
                await migrator.MigrateAsync();

                var afterReapplyOrders = await db.VietQrPaymentOrders.AsNoTracking().Where(o => o.UserId == studentId).ToListAsync();
                Assert.Equal(4, afterReapplyOrders.Count);
                Assert.Equal("AWAITING_VERIFICATION", afterReapplyOrders.Single(order => order.OrderCode == "ZWHQRMIG03").Status);
                Assert.Equal("PENDING", afterReapplyOrders.Single(order => order.OrderCode == "ZWHQRMIG05").Status);
                Assert.All(afterReapplyOrders.Where(order => order.OrderCode is "ZWHQRMIG01" or "ZWHQRMIG02"), order => Assert.Equal("RECONCILE_DUPLICATE", order.Status));
                await AssertWalletAndLedgerUnchangedAsync(db, studentId, balanceBefore, ledgerBefore);

                db.VietQrPaymentOrders.Add(new VietQrPaymentOrder
                {
                    OrderCode = "ZWHQRMIG06", UserId = studentId, TargetType = "VIP_PLAN", TargetId = "Gold",
                    TargetTitle = "Gold", AmountVnd = 199000m, Status = "PENDING", BankCode = "MB", BankName = "MB Bank",
                    AccountNumber = "0123456789", AccountHolder = "ZHONGWENHUB", TransferContent = "ZWHQRMIG06",
                    QrImageUrl = "https://img.vietqr.io/5.png",
                });
                await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
                db.ChangeTracker.Clear();

                Assert.False(db.Database.HasPendingModelChanges());
            }
        }
        finally
        {
            if (createdByThisInvocation)
            {
                DatabaseSafetyGuard.AssertSafeToDropTestDatabase(connStr);
                SqlConnection.ClearAllPools();
                await using var masterConn = new SqlConnection(masterConnStr);
                await masterConn.OpenAsync();
                await using var cmd = masterConn.CreateCommand();
                cmd.CommandText = $"IF DB_ID(N'{dbName}') IS NOT NULL BEGIN ALTER DATABASE [{dbName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{dbName}]; END";
                await cmd.ExecuteNonQueryAsync();
            }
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
