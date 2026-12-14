using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Business.Wallet;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class VietQrPaymentServiceTests
{
    private class FakeSubscriptionService : ISubscriptionService
    {
        public IReadOnlyList<SubscriptionPlanDto> GetPlans() => new List<SubscriptionPlanDto>
        {
            new SubscriptionPlanDto("Premium", "Gói Premium", "VIP", 199000m, 100, 10, true, true, true, Array.Empty<string>(), 1, true),
        };

        public Task<IReadOnlyList<SubscriptionPlanDto>> GetPlansAsync(bool includeInactive = false, CancellationToken cancellationToken = default) =>
            Task.FromResult<IReadOnlyList<SubscriptionPlanDto>>(new List<SubscriptionPlanDto>
            {
                new SubscriptionPlanDto("Premium", "Gói Premium", "VIP", 199000m, 100, 10, true, true, true, Array.Empty<string>(), 1, true),
            });

        public Task<SubscriptionPlanDto> UpdateAdminPlanAsync(string planCode, UpdateAdminSubscriptionPlanDto dto, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<UserSubscriptionSummaryDto> GetMySubscriptionAsync(Guid userId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<SubscriptionEntitlementsDto> GetEntitlementsAsync(Guid userId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<SubscriptionActionResultDto> UpgradeAsync(Guid userId, UpgradeSubscriptionRequestDto request, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<SubscriptionActionResultDto> RenewAsync(Guid userId, RenewSubscriptionRequestDto request, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<SubscriptionActionResultDto> CancelAsync(Guid userId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<AdminSubscriberItemDto>> GetAdminSubscribersAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<UserSubscriptionSummaryDto> GrantAdminSubscriptionAsync(AdminGrantSubscriptionDto dto, CancellationToken cancellationToken = default) => throw new NotImplementedException();
    }

    private static ApplicationDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task WalletTopup_RequiresMatchingAmount_AndCreditsOnce()
    {
        using var db = CreateDb();
        var studentId = Guid.NewGuid();
        var adminId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "topup@test.local", UserName = "topup@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 50000m, Currency = "VND" });
        await db.SaveChangesAsync();
        var service = new VietQrPaymentService(db, new FakeSubscriptionService());
        await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto { BankCode = "MB", BankName = "MB", AccountNumber = "0123456789", AccountHolder = "TEST" });
        var request = new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 100000m };
        var order = await service.CreateOrderAsync(studentId, request);
        Assert.Equal(order.Id, (await service.CreateOrderAsync(studentId, request)).Id);
        request.AmountVnd = 200000m;
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.CreateOrderAsync(studentId, request));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.MarkTransferredAsync(Guid.NewGuid(), order.Id, new SubmitVietQrTransferProofDto()));
        await service.MarkTransferredAsync(studentId, order.Id, new SubmitVietQrTransferProofDto());
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "TEST-TOPUP", ConfirmedAmountVnd = 99999m }));
        Assert.Equal(50000m, (await db.UserWallets.SingleAsync()).Balance);
        var confirmed = await service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "TEST-TOPUP", ConfirmedAmountVnd = 100000m });
        Assert.Equal("CONFIRMED", confirmed.Status);
        var ledger = await db.WalletTransactions.SingleAsync();
        Assert.Equal(100000m, ledger.Amount);
        Assert.Equal(50000m, ledger.BalanceBefore);
        Assert.Equal(150000m, ledger.BalanceAfter);
        Assert.Equal(0m, (await service.GetAdminRevenueSummaryAsync()).TotalConfirmedRevenueVnd);
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "TEST-TOPUP", ConfirmedAmountVnd = 100000m }));
        Assert.Equal(150000m, (await db.UserWallets.SingleAsync()).Balance);
        Assert.Equal(1, await db.WalletTransactions.CountAsync());
    }

    [Fact]
    public async Task VipOrder_FullFlow_ActivatesVip_RecordsLedgerZeroAmount_AndBlocksDuplicateConfirm()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = studentId, Email = "stu@test.local", UserName = "stu@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 50000m, Currency = "VND" });
        await db.SaveChangesAsync();

        var service = new VietQrPaymentService(db, new FakeSubscriptionService());
        await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto
        {
            BankCode = "MB",
            BankName = "MB Bank",
            AccountNumber = "0123456789",
            AccountHolder = "ZHONGWENHUB",
        });

        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto
        {
            TargetType = "VIP_PLAN",
            TargetId = "Premium",
        });

        Assert.Equal(199000m, order.AmountVnd);
        Assert.Equal("PENDING", order.Status);
        Assert.Contains("amount=199000", order.QrImageUrl);

        var transferred = await service.MarkTransferredAsync(studentId, order.Id, new SubmitVietQrTransferProofDto { StudentNote = "Đã CK" });
        Assert.Equal("AWAITING_VERIFICATION", transferred.Status);

        var confirmed = await service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-001", AdminNote = "Khớp sao kê" });
        Assert.Equal("CONFIRMED", confirmed.Status);
        Assert.Equal("FT-UNIT-001", confirmed.BankTransactionReference);
        Assert.NotNull(confirmed.WalletTransactionId);

        // Wallet balance untouched (no double charge), ledger entry recorded with Amount = 0
        var wallet = await db.UserWallets.FirstAsync(w => w.UserId == studentId);
        Assert.Equal(50000m, wallet.Balance);
        var ledger = await db.WalletTransactions.FirstAsync(t => t.Id == confirmed.WalletTransactionId);
        Assert.Equal(0m, ledger.Amount);
        Assert.Equal("VIETQR_VIP_PAYMENT", ledger.TransactionType);

        // VIP activated
        var sub = await db.UserSubscriptions.FirstOrDefaultAsync(s => s.UserId == studentId && s.Status == "Active");
        Assert.NotNull(sub);
        Assert.Equal("Premium", sub!.Plan);

        // Duplicate confirm blocked
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-002" }));

        // Duplicate bank reference across another order blocked
        var order2 = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ConfirmOrderAsync(adminId, order2.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-001" }));
    }

    [Fact]
    public async Task VipDuplicateOrder_RequiresRefund_WhileLaterRenewalExtendsSubscription()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "vip-renewal@test.local", UserName = "vip-renewal@test.local", DisplayName = "VIP Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 250000m, Currency = "VND" });
        await db.SaveChangesAsync();

        var service = new VietQrPaymentService(db, new FakeSubscriptionService());
        await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto
        {
            BankCode = "MB", BankName = "MB Bank", AccountNumber = "0123456789", AccountHolder = "ZHONGWENHUB",
        });

        var firstOrder = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        Assert.Equal("CONFIRMED", (await service.ConfirmOrderAsync(adminId, firstOrder.Id,
            new ReviewVietQrOrderDto { BankTransactionReference = "FT-VIP-FIRST" })).Status);

        var subscription = await db.UserSubscriptions.SingleAsync(s => s.UserId == studentId && s.Status == "Active");
        var firstEndDate = subscription.EndDate;
        var ledgerCountAfterFirst = await db.WalletTransactions.CountAsync(t => t.UserId == studentId);

        var legacyDuplicate = new VietQrPaymentOrder
        {
            OrderCode = "ZWHQRVIPDUP01", UserId = studentId, TargetType = "VIP_PLAN", TargetId = "Premium",
            TargetTitle = "Gói Premium", AmountVnd = 199000m, Status = "RECONCILE_DUPLICATE",
            BankCode = "MB", BankName = "MB Bank", AccountNumber = "0123456789", AccountHolder = "ZHONGWENHUB",
            TransferContent = "ZWHQRVIPDUP01", QrImageUrl = "https://img.vietqr.io/test.png",
            CreatedAt = subscription.StartDate.AddSeconds(-1),
        };
        db.VietQrPaymentOrders.Add(legacyDuplicate);
        await db.SaveChangesAsync();
        // ApplicationDbContext intentionally stamps CreatedAt for newly added BaseEntity
        // instances. Set the historical timestamp after insertion to model a legacy order.
        legacyDuplicate.CreatedAt = subscription.StartDate.AddSeconds(-1);
        await db.SaveChangesAsync();

        var duplicateResult = await service.ConfirmOrderAsync(adminId, legacyDuplicate.Id,
            new ReviewVietQrOrderDto { BankTransactionReference = "FT-VIP-DUPLICATE" });
        Assert.Equal("REFUND_REQUIRED", duplicateResult.Status);
        Assert.Equal("FT-VIP-DUPLICATE", duplicateResult.BankTransactionReference);
        Assert.Equal(firstEndDate, (await db.UserSubscriptions.SingleAsync(s => s.Id == subscription.Id)).EndDate);
        Assert.Equal(ledgerCountAfterFirst, await db.WalletTransactions.CountAsync(t => t.UserId == studentId));
        Assert.Contains(await db.AuthAuditRecords.ToListAsync(), audit => audit.Action == "VIETQR_VIP_DUPLICATE_TO_REFUND_REQUIRED");

        // A fresh order created after the current term started is a legitimate renewal.
        var renewalOrder = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        var renewalResult = await service.ConfirmOrderAsync(adminId, renewalOrder.Id,
            new ReviewVietQrOrderDto { BankTransactionReference = "FT-VIP-RENEWAL" });
        Assert.Equal("CONFIRMED", renewalResult.Status);
        Assert.Equal(firstEndDate!.Value.AddDays(30), (await db.UserSubscriptions.SingleAsync(s => s.Id == subscription.Id)).EndDate);
        Assert.Equal(ledgerCountAfterFirst + 1, await db.WalletTransactions.CountAsync(t => t.UserId == studentId));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.MarkTransferredAsync(studentId, legacyDuplicate.Id, new SubmitVietQrTransferProofDto()));
    }

    [Fact]
    public async Task TeachingPackageOrder_ConfirmCreatesPendingEnrollment_AndScopesTeacherRevenue()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();
        var otherTeacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = studentId, Email = "stu2@test.local", UserName = "stu2@test.local", DisplayName = "Student 2" });
        var cohort = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Lớp HSK 1 Cấp tốc", Code = "PKGTEST01", Capacity = 30, StartDate = DateTime.UtcNow.Date };
        db.TeachingClasses.Add(cohort);
        var pkg = new TeachingPackage
        {
            TeacherId = teacherId,
            Title = "Lớp HSK 1 Cấp tốc",
            FeeVnd = 1200000m,
            Status = "OPEN",
            LinkedClassId = cohort.Id,
            Capacity = 30,
        };
        db.TeachingPackages.Add(pkg);
        await db.SaveChangesAsync();

        var service = new VietQrPaymentService(db, new FakeSubscriptionService());
        await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto
        {
            BankCode = "VCB",
            BankName = "Vietcombank",
            AccountNumber = "999888777",
            AccountHolder = "ZHONGWENHUB",
        });

        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto
        {
            TargetType = "TEACHING_PACKAGE",
            TargetId = pkg.Id.ToString(),
        });

        var confirmed = await service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-PKG-001" });
        Assert.Equal("CONFIRMED", confirmed.Status);
        Assert.NotNull(confirmed.EnrollmentId);

        var enrollment = await db.TeachingPackageEnrollments.FirstAsync(e => e.Id == confirmed.EnrollmentId);
        Assert.Equal("APPROVED", enrollment.Status);
        Assert.True(await db.TeachingClassMembers.AnyAsync(m => m.ClassId == cohort.Id && m.StudentId == studentId && m.Status == "ACTIVE"));

        var teacherRev = await service.GetTeacherRevenueSummaryAsync(teacherId);
        Assert.Equal(1200000m, teacherRev.TotalConfirmedRevenueVnd);
        Assert.Equal(1, teacherRev.ConfirmedOrdersCount);

        var otherRev = await service.GetTeacherRevenueSummaryAsync(otherTeacherId);
        Assert.Equal(0m, otherRev.TotalConfirmedRevenueVnd);

        // Blocking new order when PENDING/APPROVED enrollment or CONFIRMED order exists
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto
            {
                TargetType = "TEACHING_PACKAGE",
                TargetId = pkg.Id.ToString(),
            }));

        // Duplicate paid order confirmed -> routed to REFUND_REQUIRED without re-activating enrollment
        var dupOrder = new VietQrPaymentOrder
        {
            OrderCode = "ZWHQRDUP001",
            UserId = studentId,
            TargetType = "TEACHING_PACKAGE",
            TargetId = pkg.Id.ToString(),
            TargetTitle = pkg.Title,
            TeacherId = teacherId,
            AmountVnd = pkg.FeeVnd,
            Status = "AWAITING_VERIFICATION",
            BankCode = "VCB",
            BankName = "Vietcombank",
            AccountNumber = "999888777",
            AccountHolder = "ZHONGWENHUB",
            TransferContent = "ZWHQRDUP001",
            QrImageUrl = "https://img.vietqr.io/test.png",
        };
        db.VietQrPaymentOrders.Add(dupOrder);
        await db.SaveChangesAsync();

        var dupConfirmed = await service.ConfirmOrderAsync(adminId, dupOrder.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-DUP-REF" });
        Assert.Equal("REFUND_REQUIRED", dupConfirmed.Status);
        Assert.Null(dupConfirmed.EnrollmentId);
    }

    [Fact]
    public async Task TeachingPackageOrder_ConfirmationAtCapacityRequiresRefund_WithoutEnrollment()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var enrolledStudentId = Guid.NewGuid();
        db.Users.AddRange(
            new ApplicationUser { Id = studentId, Email = "payer@test.local", UserName = "payer@test.local", DisplayName = "Payer" },
            new ApplicationUser { Id = enrolledStudentId, Email = "active@test.local", UserName = "active@test.local", DisplayName = "Active" });
        var cohort = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Small course", Code = "PKGFULL01", Capacity = 1, StartDate = DateTime.UtcNow.Date };
        var package = new TeachingPackage { TeacherId = teacherId, Title = "Small course", FeeVnd = 120000m, Status = "OPEN", LinkedClassId = cohort.Id, Capacity = 1 };
        db.TeachingClasses.Add(cohort);
        db.TeachingPackages.Add(package);
        db.TeachingPackageEnrollments.Add(new TeachingPackageEnrollment { PackageId = package.Id, StudentId = enrolledStudentId, Status = "APPROVED" });
        await db.SaveChangesAsync();

        var service = new VietQrPaymentService(db, new FakeSubscriptionService());
        await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto { BankCode = "VCB", BankName = "Vietcombank", AccountNumber = "999888777", AccountHolder = "ZHONGWENHUB" });
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "TEACHING_PACKAGE", TargetId = package.Id.ToString() });

        var confirmed = await service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-PKG-FULL" });

        Assert.Equal("REFUND_REQUIRED", confirmed.Status);
        Assert.Null(confirmed.EnrollmentId);
        Assert.Single(await db.TeachingPackageEnrollments.Where(e => e.PackageId == package.Id).ToListAsync());
        Assert.Empty(await db.WalletTransactions.Where(t => t.ReferenceCode == order.OrderCode).ToListAsync());
    }

    [Fact]
    public async Task CreateOrder_ReusesOpenOrder_ForSameStudentAndTarget()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "stu3@test.local", UserName = "stu3@test.local", DisplayName = "Student 3" });
        await db.SaveChangesAsync();

        var service = new VietQrPaymentService(db, new FakeSubscriptionService());
        await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto
        {
            BankCode = "MB",
            BankName = "MB Bank",
            AccountNumber = "0123456789",
            AccountHolder = "ZHONGWENHUB",
        });

        var first = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        var second = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        Assert.Equal(first.Id, second.Id);
        Assert.Equal(first.OrderCode, second.OrderCode);
    }
    [Fact]
    public async Task CancelOrder_IsOwnerScopedIdempotent_AndDoesNotChangeWalletOrLedger()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "cancel@test.local", UserName = "cancel@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 75000m, Currency = "VND" });
        await db.SaveChangesAsync();
        var service = new VietQrPaymentService(db, new FakeSubscriptionService());
        await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto { BankCode = "MB", BankName = "MB", AccountNumber = "0123", AccountHolder = "TEST" });
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 50000m });

        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.CancelOrderAsync(Guid.NewGuid(), order.Id));
        Assert.Equal("CANCELLED", (await service.CancelOrderAsync(studentId, order.Id)).Status);
        Assert.Equal("CANCELLED", (await service.CancelOrderAsync(studentId, order.Id)).Status);
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { ConfirmedAmountVnd = 50000m, BankTransactionReference = "CANCELLED-REF" }));
        Assert.Equal(75000m, (await db.UserWallets.SingleAsync()).Balance);
        Assert.Empty(await db.WalletTransactions.ToListAsync());
    }

    [Fact]
    public async Task ExpiredOrder_IsClosedByConfirmWithoutChangingWalletOrLedger()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "expiry@test.local", UserName = "expiry@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 75000m, Currency = "VND" });
        await db.SaveChangesAsync();
        var service = new VietQrPaymentService(db, new FakeSubscriptionService());
        await service.UpdateBankConfigAsync(adminId, new UpdateVietQrBankConfigDto { BankCode = "MB", BankName = "MB", AccountNumber = "0123", AccountHolder = "TEST" });
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 50000m });
        var entity = await db.VietQrPaymentOrders.SingleAsync(o => o.Id == order.Id);
        entity.ExpiresAt = DateTime.UtcNow.AddMinutes(-1);
        await db.SaveChangesAsync();

        var result = await service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { ConfirmedAmountVnd = 50000m, BankTransactionReference = "EXPIRED-REF" });
        Assert.Equal("CANCELLED", result.Status);
        Assert.Equal(75000m, (await db.UserWallets.SingleAsync()).Balance);
        Assert.Empty(await db.WalletTransactions.ToListAsync());
    }
}
