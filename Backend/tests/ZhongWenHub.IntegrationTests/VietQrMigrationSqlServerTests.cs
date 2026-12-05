using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class VietQrMigrationSqlServerTests
{
    [Fact]
    public async Task EnforceVietQrSingleOpenOrderIndex_DeduplicatesSafely_PreservesReportedTransfers_AndSupportsRollbackReapply()
    {
        var dbName = $"ZhongWenHub_Clean_{Guid.NewGuid():N}";
        var connStr = $"Server=.\\SQLEXPRESS;Database={dbName};Trusted_Connection=True;TrustServerCertificate=True;";
        var masterConnStr = "Server=.\\SQLEXPRESS;Database=master;Trusted_Connection=True;TrustServerCertificate=True;";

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
                await migrator.MigrateAsync();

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
}
