using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ZhongWenHub.Business.Wallet;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class VietQrConcurrencySqlServerTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public VietQrConcurrencySqlServerTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task ConcurrentWalletTopupConfirmation_CreditsExactlyOnce()
    {
        Guid adminId, studentId, orderId;
        decimal before;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            adminId = (await db.Users.FirstAsync(u => u.Email == "admin@gmail.com")).Id;
            studentId = (await db.Users.FirstAsync(u => u.Email == "student@zhongwenhub.edu.vn")).Id;
            before = (await db.UserWallets.FirstOrDefaultAsync(w => w.UserId == studentId))?.Balance ?? 0m;
            var service = scope.ServiceProvider.GetRequiredService<IVietQrPaymentService>();
            await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto { BankCode = "MB", BankName = "Test bank", AccountNumber = "0123456789", AccountHolder = "TEST" });
            var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 50000m });
            orderId = order.Id;
        }

        var results = await Task.WhenAll(Enumerable.Range(0, 4).Select(i => Task.Run(async () =>
        {
            using var scope = _factory.Services.CreateScope();
            try
            {
                await scope.ServiceProvider.GetRequiredService<IVietQrPaymentService>().ConfirmOrderAsync(adminId, orderId,
                    new ReviewVietQrOrderDto { BankTransactionReference = $"TEST-{orderId:N}-{i}", ConfirmedAmountVnd = 50000m });
                return true;
            }
            catch { return false; }
        })));
        Assert.Equal(1, results.Count(x => x));
        using var verifyScope = _factory.Services.CreateScope();
        var verify = verifyScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.Equal(before + 50000m, (await verify.UserWallets.SingleAsync(w => w.UserId == studentId)).Balance);
        var confirmed = await verify.VietQrPaymentOrders.SingleAsync(o => o.Id == orderId);
        Assert.Equal("CONFIRMED", confirmed.Status);
        Assert.Equal(1, await verify.WalletTransactions.CountAsync(t => t.ReferenceCode == confirmed.OrderCode && t.TransactionType == "VIETQR_TOPUP"));
    }

    [Fact]
    public async Task ConcurrentConfirmOrder_AllowsOnlyOneSuccess_PreservesWalletBalance_AndBlocksDuplicateBankRef()
    {
        Guid adminId;
        Guid studentId;
        Guid order1Id;
        Guid order2Id;
        decimal initialBalance;

        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var admin = await db.Users.FirstAsync(u => u.Email == "admin@gmail.com");
            var student = await db.Users.FirstAsync(u => u.Email == "student@zhongwenhub.edu.vn");
            adminId = admin.Id;
            studentId = student.Id;

            var wallet = await db.UserWallets.FirstOrDefaultAsync(w => w.UserId == studentId);
            initialBalance = wallet?.Balance ?? 0m;

            var svc = scope.ServiceProvider.GetRequiredService<IVietQrPaymentService>();
            await svc.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto
            {
                BankCode = "MB",
                BankName = "MB Bank",
                AccountNumber = "0123456789",
                AccountHolder = "ZHONGWENHUB",
            });

            var o1 = await svc.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
            order1Id = o1.Id;
            // Create a second distinct order for another plan or after closing o1, or test concurrent CreateOrderAsync reuse
            var concurrentCreateIds = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => Task.Run(async () =>
            {
                using var s2 = _factory.Services.CreateScope();
                var v2 = s2.ServiceProvider.GetRequiredService<IVietQrPaymentService>();
                var res = await v2.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
                return res.Id;
            })));
            Assert.All(concurrentCreateIds, id => Assert.Equal(order1Id, id));

            var o2 = new VietQrPaymentOrder
            {
                OrderCode = $"ZWHQRCONC{Guid.NewGuid():N}"[..16],
                UserId = studentId,
                TargetType = "VIP_PLAN",
                TargetId = "Basic",
                TargetTitle = "Basic",
                AmountVnd = 99000m,
                Status = "AWAITING_VERIFICATION",
                BankCode = "MB",
                BankName = "MB Bank",
                AccountNumber = "0123456789",
                AccountHolder = "ZHONGWENHUB",
                TransferContent = "CONC",
                QrImageUrl = "https://img.vietqr.io/conc.png",
            };
            db.VietQrPaymentOrders.Add(o2);
            await db.SaveChangesAsync();
            order2Id = o2.Id;
        }

        var sharedBankRef = $"FT-CONC-{Guid.NewGuid():N}"[..20];

        try
        {
            var tasks = Enumerable.Range(0, 4).Select(i => Task.Run(async () =>
            {
                using var scope = _factory.Services.CreateScope();
                var svc = scope.ServiceProvider.GetRequiredService<IVietQrPaymentService>();
                try
                {
                    await svc.ConfirmOrderAsync(adminId, order1Id, new ReviewVietQrOrderDto
                    {
                        BankTransactionReference = $"{sharedBankRef}-{i}",
                        AdminNote = "Concurrent confirm",
                    });
                    return true;
                }
                catch
                {
                    return false;
                }
            })).ToArray();

            var results = await Task.WhenAll(tasks);
            Assert.Equal(1, results.Count(r => r));

            using var verifyScope = _factory.Services.CreateScope();
            var verifyDb = verifyScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var walletAfter = await verifyDb.UserWallets.FirstOrDefaultAsync(w => w.UserId == studentId);
            Assert.Equal(initialBalance, walletAfter?.Balance ?? 0m);

            var confirmedOrder = await verifyDb.VietQrPaymentOrders.FirstAsync(o => o.Id == order1Id);
            var usedRef = confirmedOrder.BankTransactionReference!;

            var svc2 = verifyScope.ServiceProvider.GetRequiredService<IVietQrPaymentService>();
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                svc2.ConfirmOrderAsync(adminId, order2Id, new ReviewVietQrOrderDto { BankTransactionReference = usedRef }));
        }
        finally
        {
            using var cleanupScope = _factory.Services.CreateScope();
            var cleanupDb = cleanupScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var txIds = await cleanupDb.VietQrPaymentOrders
                .Where(o => o.Id == order1Id || o.Id == order2Id)
                .Select(o => o.WalletTransactionId)
                .Where(id => id != null)
                .ToListAsync();
            if (txIds.Count > 0)
            {
                await cleanupDb.WalletTransactions.Where(t => txIds.Contains(t.Id)).ExecuteDeleteAsync();
            }
            await cleanupDb.VietQrPaymentOrders.Where(o => o.Id == order1Id || o.Id == order2Id).ExecuteDeleteAsync();
        }
    }
}
