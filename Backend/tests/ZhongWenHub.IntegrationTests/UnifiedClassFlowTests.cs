using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Exceptions;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Business.Wallet;
using ZhongWenHub.Business.Wallet.SePay;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public sealed class UnifiedClassFlowTests
{
    // Only bank configuration is synthetic. Payment, wallet and enrollment use the real services.
    private sealed class SandboxBankConfiguration : ISePayPollingService
    {
        public Task<SePayAdminConfigDto> GetAdminConfigAsync(CancellationToken cancellationToken = default) =>
            Task.FromResult(new SePayAdminConfigDto { IsReady = true, BankCode = "MB", BankName = "Sandbox", AccountNumber = "0000000000", AccountHolder = "QA" });
        public Task PollOnceAsync(CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task ImportWebhookAsync(SePayBankTransaction transaction, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task<PagedResponse<SePayTransactionAdminDto>> GetAdminTransactionsAsync(int page = 1, int pageSize = 50, string? matchStatus = null, string? search = null, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task<IReadOnlyList<SePayBankAccountOptionDto>> ValidateApiTokenAsync(string apiToken, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task<SePayAdminConfigDto> UpdateAdminConfigAsync(Guid adminId, UpdateSePayAdminConfigDto dto, CancellationToken cancellationToken = default) => throw new NotSupportedException();
    }

    private sealed class TeacherUser(Guid id) : ICurrentUserService
    {
        public Guid? UserId => id;
        public string? Username => "qa_teacher";
        public string? Email => "qa-teacher@example.test";
        public string? FullName => "QA Teacher";
        public IReadOnlyList<string> Roles => [RoleConstants.Teacher];
        public bool IsAuthenticated => true;
    }

    [SqlServerFact]
    public async Task ApprovedOffering_OneClass_EnrollmentAndScheduleStayLinked()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var database = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlServer(database.ConnectionString).Options;
        await using var db = new ApplicationDbContext(options);
        await db.Database.MigrateAsync();

        var teacher = Guid.NewGuid();
        var student = Guid.NewGuid();
        var reviewer = Guid.NewGuid();
        db.Users.AddRange(
            new ApplicationUser { Id = teacher, UserName = "qa_teacher", DisplayName = "QA Teacher" },
            new ApplicationUser { Id = student, UserName = "qa_student", DisplayName = "QA Student", Email = "qa-student@example.test" });
        await db.SaveChangesAsync();

        var packages = new TeachingPackageService(db);
        var approval = new AdminOperationsService(db, null!, NullLogger<AdminOperationsService>.Instance);
        var classes = new TeacherClassService(db, new TeacherUser(teacher), NullLogger<TeacherClassService>.Instance);
        var start = DateTime.UtcNow.Date.AddDays(3);
        var package = await packages.CreatePackageAsync(teacher, new CreateTeachingPackageDto(
            "QA class", "Synthetic", "level-hsk-2", null, [], 0, 4, "Weekly", 10, start, start.AddDays(14)));
        await packages.SubmitForApprovalAsync(package.Id, teacher);
        var approved = (await approval.ApproveTeachingPackageAsync(package.Id, reviewer))!;
        var classId = approved.TargetClassId!.Value;
        Assert.Equal(1, await db.TeachingPackages.CountAsync(p => p.LinkedClassId == classId));
        Assert.Equal(1, await db.TeachingClasses.CountAsync(c => c.Id == classId));
        Assert.False((await db.TeachingClasses.SingleAsync(c => c.Id == classId)).IsScheduleConfirmed);
        await Assert.ThrowsAsync<ArgumentException>(() => approval.ApproveTeachingPackageAsync(package.Id, reviewer));
        await Assert.ThrowsAsync<InvalidOperationException>(() => packages.ApplyToClassAsync(package.Id, Guid.NewGuid(), teacher, new ApplyTeachingPackageDto()));
        await Assert.ThrowsAsync<InvalidOperationException>(() => classes.ArchiveClassAsync(classId));

        var edited = await packages.UpdatePackageAsync(package.Id, teacher, new UpdateTeachingPackageDto(
            "QA class updated", "Synthetic", "level-hsk-2", null, [], 0, 4, "Weekly", 10, start, start.AddDays(14)));
        Assert.Equal("DRAFT", edited.Status);
        Assert.Equal("DRAFT", (await db.TeachingClasses.SingleAsync(c => c.Id == classId)).Status);
        await packages.SubmitForApprovalAsync(package.Id, teacher);
        var reapproved = (await approval.ApproveTeachingPackageAsync(package.Id, reviewer))!;
        Assert.Equal(classId, reapproved.TargetClassId);
        Assert.Equal("UPCOMING", (await db.TeachingClasses.SingleAsync(c => c.Id == classId)).Status);

        var enrollment = await packages.EnrollAsync(package.Id, student, new EnrollPackageRequestDto());
        Assert.Equal(classId, enrollment.TargetClassId);
        Assert.False((await db.TeachingClasses.SingleAsync(c => c.Id == classId)).IsScheduleConfirmed);
        await Assert.ThrowsAsync<InvalidOperationException>(() => packages.ArchivePackageAsync(package.Id, teacher));
        await Assert.ThrowsAsync<InvalidOperationException>(() => classes.AddMemberAsync(classId,
            new AddClassMemberDto { StudentIdentifier = "qa-student@example.test" }));

        await classes.UpdateClassSchedulesAsync(classId,
            [new ClassScheduleDto { DayOfWeek = start.DayOfWeek.ToString().ToUpperInvariant(), StartTime = "19:00", EndTime = "20:00" }]);
        var sessions = await classes.GenerateOfficialScheduleAsync(classId);
        Assert.NotEmpty(sessions);
        Assert.True((await db.TeachingClasses.SingleAsync(c => c.Id == classId)).IsScheduleConfirmed);
        Assert.True((await classes.GetClassByIdAsync(classId)).ClassInfo.IsScheduleConfirmed);
        await Assert.ThrowsAsync<ScheduleConflictException>(() => classes.UpdateClassSchedulesAsync(classId, []));
        Assert.Equal(1, await db.TeachingClassMembers.CountAsync(m => m.ClassId == classId && m.StudentId == student && m.Status == "ACTIVE"));
    }

    [SqlServerFact]
    public async Task PaidOffering_WalletAndQr_EnrollOnlyAfterPayment()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var database = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlServer(database.ConnectionString).Options;
        await using var db = new ApplicationDbContext(options);
        await db.Database.MigrateAsync();

        var teacher = Guid.NewGuid();
        var walletStudent = Guid.NewGuid();
        var qrStudent = Guid.NewGuid();
        var reviewer = Guid.NewGuid();
        db.Users.AddRange(
            new ApplicationUser { Id = teacher, UserName = "qa_teacher", DisplayName = "QA Teacher" },
            new ApplicationUser { Id = walletStudent, UserName = "qa_wallet", DisplayName = "QA Wallet" },
            new ApplicationUser { Id = qrStudent, UserName = "qa_qr", DisplayName = "QA QR" },
            new ApplicationUser { Id = reviewer, UserName = "qa_reviewer", DisplayName = "QA Reviewer" });
        await db.SaveChangesAsync();

        var packages = new TeachingPackageService(db);
        var approval = new AdminOperationsService(db, null!, NullLogger<AdminOperationsService>.Instance);
        var subscriptions = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);
        var payments = new VietQrPaymentService(db, subscriptions, new SandboxBankConfiguration());
        var start = DateTime.UtcNow.Date.AddDays(3);
        var package = await packages.CreatePackageAsync(teacher, new CreateTeachingPackageDto(
            "QA paid class", "Synthetic", "level-hsk-2", null, [], 120000, 4, "Weekly", 10, start, start.AddDays(14)));
        await packages.SubmitForApprovalAsync(package.Id, teacher);
        var classId = (await approval.ApproveTeachingPackageAsync(package.Id, reviewer))!.TargetClassId!.Value;
        await Assert.ThrowsAsync<InvalidOperationException>(() => packages.EnrollAsync(package.Id, walletStudent, new EnrollPackageRequestDto()));
        Assert.Empty(await db.TeachingClassMembers.Where(m => m.ClassId == classId).ToListAsync());

        var topup = await payments.CreateOrderAsync(walletStudent, new CreateVietQrOrderRequestDto
        {
            TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 200000
        });
        await payments.ConfirmOrderAsync(reviewer, topup.Id, new ReviewVietQrOrderDto
        {
            BankTransactionReference = "QA-TOPUP", ConfirmedAmountVnd = 200000
        });
        var walletOrder = await payments.CreateOrderAsync(walletStudent, new CreateVietQrOrderRequestDto
        {
            TargetType = "TEACHING_PACKAGE", TargetId = package.Id.ToString(), PaymentMethod = "WALLET", IdempotencyKey = "qa-wallet-class"
        });
        Assert.Equal("CONFIRMED", walletOrder.Status);

        var qrOrder = await payments.CreateOrderAsync(qrStudent, new CreateVietQrOrderRequestDto
        {
            TargetType = "TEACHING_PACKAGE", TargetId = package.Id.ToString(), PaymentMethod = "QR", IdempotencyKey = "qa-qr-class"
        });
        Assert.Equal("PENDING", qrOrder.Status);
        Assert.False(await db.TeachingClassMembers.AnyAsync(m => m.ClassId == classId && m.StudentId == qrStudent));
        var confirmed = await payments.ConfirmOrderAsync(reviewer, qrOrder.Id, new ReviewVietQrOrderDto
        {
            BankTransactionReference = "QA-CLASS-QR", ConfirmedAmountVnd = 120000
        });
        Assert.Equal("CONFIRMED", confirmed.Status);
        await Assert.ThrowsAsync<InvalidOperationException>(() => payments.ConfirmOrderAsync(reviewer, qrOrder.Id,
            new ReviewVietQrOrderDto { BankTransactionReference = "QA-CLASS-QR", ConfirmedAmountVnd = 120000 }));

        db.ChangeTracker.Clear();
        var enrollments = await db.TeachingPackageEnrollments.AsNoTracking().Where(e => e.PackageId == package.Id).ToListAsync();
        Assert.Equal(2, enrollments.Count);
        Assert.All(enrollments, e => { Assert.Equal("APPROVED", e.Status); Assert.Equal(classId, e.TargetClassId); });
        Assert.Equal(2, await db.TeachingClassMembers.CountAsync(m => m.ClassId == classId && m.Status == "ACTIVE"));
        Assert.Equal(80000, (await db.UserWallets.SingleAsync(w => w.UserId == walletStudent)).Balance);
        var ledger = await db.WalletTransactions.Where(t => t.UserId == walletStudent || t.UserId == qrStudent).ToListAsync();
        Assert.Equal(3, ledger.Count);
        Assert.Single(ledger, t => t.ReferenceCode == walletOrder.OrderCode && t.Amount == -120000);
        Assert.Single(ledger, t => t.ReferenceCode == qrOrder.OrderCode && t.Amount == 0);
    }
}
