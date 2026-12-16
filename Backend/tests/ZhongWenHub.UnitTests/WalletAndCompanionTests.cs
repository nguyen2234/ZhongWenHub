using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using Xunit;
using ZhongWenHub.Business.AILearning.Services.Companion;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Wallet;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class WalletAndCompanionTests
{
    private sealed class FakeReadyAdapter : IPaymentProviderAdapter
    {
        public string ProviderName => "TestPay";
        public bool IsReady() => true;
        public bool VerifyWebhook(string rawBody, IReadOnlyDictionary<string, string> headers, PaymentWebhookConfirmationDto payload) => true;
    }

    private static ApplicationDbContext CreateInMemoryDb(string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName ?? $"WalletCompanion_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private static IConfiguration EmptyConfig() =>
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>()).Build();

    [Fact]
    public async Task DepositRequest_FailsClosed_WhenNoProviderAdapterReady()
    {
        await using var db = CreateInMemoryDb();
        var service = new WalletService(db);

        await Assert.ThrowsAsync<PaymentProviderUnavailableException>(() =>
            service.CreateDepositRequestAsync(Guid.NewGuid(), new CreateDepositRequestDto(100_000m, "idem-no-prov")));
    }

    [Fact]
    public async Task WalletOwnership_BlocksReadingAnotherUsersTransaction()
    {
        await using var db = CreateInMemoryDb();
        var userA = Guid.NewGuid();
        var userB = Guid.NewGuid();
        var service = new WalletService(db, [new FakeReadyAdapter()]);

        var dep = await service.CreateDepositRequestAsync(userA, new CreateDepositRequestDto(100_000m, "idem-1"));

        var owned = await service.GetMyTransactionByIdAsync(userA, dep.TransactionId);
        var foreign = await service.GetMyTransactionByIdAsync(userB, dep.TransactionId);

        Assert.NotNull(owned);
        Assert.Null(foreign);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(5_000)]
    [InlineData(50_000_001)]
    [InlineData(10_000.5)]
    public async Task InvalidDepositAmount_ThrowsArgumentException(double amount)
    {
        await using var db = CreateInMemoryDb();
        var service = new WalletService(db, [new FakeReadyAdapter()]);

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CreateDepositRequestAsync(Guid.NewGuid(), new CreateDepositRequestDto((decimal)amount)));
    }

    [Fact]
    public async Task DuplicateDepositAndIdempotencyConflict_AndConcurrentConfirmation_WorkCorrectly()
    {
        var dbName = $"ConcurrentWallet_{Guid.NewGuid()}";
        var userId = Guid.NewGuid();

        string refCode;
        await using (var db = CreateInMemoryDb(dbName))
        {
            db.Users.Add(new ApplicationUser { Id = userId, UserName = "u1", Email = "u1@test.local", DisplayName = "U1" });
            await db.SaveChangesAsync();

            var svc = new WalletService(db, [new FakeReadyAdapter()]);
            var d1 = await svc.CreateDepositRequestAsync(userId, new CreateDepositRequestDto(250_000m, "idem-dup"));
            var d2 = await svc.CreateDepositRequestAsync(userId, new CreateDepositRequestDto(250_000m, "idem-dup"));
            Assert.Equal(d1.TransactionId, d2.TransactionId);
            Assert.True(d1.ProviderConfigured);
            Assert.Null(d1.QrPayload);
            refCode = d1.ReferenceCode;

            // Same key, different amount -> IdempotencyConflictException (409)
            await Assert.ThrowsAsync<IdempotencyConflictException>(() =>
                svc.CreateDepositRequestAsync(userId, new CreateDepositRequestDto(300_000m, "idem-dup")));
        }

        await using (var db1 = CreateInMemoryDb(dbName))
        {
            var svc1 = new WalletService(db1, [new FakeReadyAdapter()]);
            var r1 = await svc1.ConfirmDepositPaymentAsync(new PaymentWebhookConfirmationDto(refCode, "PROV-TX-1", 250_000m, "TestPay", "COMPLETED"));
            var r2 = await svc1.ConfirmDepositPaymentAsync(new PaymentWebhookConfirmationDto(refCode, "PROV-TX-1", 250_000m, "TestPay", "COMPLETED"));
            Assert.Equal("COMPLETED", r1.Status);
            Assert.Equal(250_000m, r1.BalanceAfter);
            Assert.Equal(250_000m, r2.BalanceAfter);
        }

        await using (var verifyDb = CreateInMemoryDb(dbName))
        {
            var svc = new WalletService(verifyDb, [new FakeReadyAdapter()]);
            var summary = await svc.GetMyWalletSummaryAsync(userId);
            Assert.Equal(250_000m, summary.BalanceVnd);
            Assert.Equal(250_000m, summary.TotalDepositedVnd);
            Assert.Equal(0m, summary.TotalSpentVnd);

            var recon = await svc.GetReconciliationReportAsync(userId);
            Assert.Equal(1, recon.BalancedCount);
            Assert.Equal(0, recon.MismatchedCount);
        }
    }

    [Fact]
    public async Task WalletSummary_IncludesVietQrTopUpInTotalDeposited()
    {
        var dbName = Guid.NewGuid().ToString("N");
        var userId = Guid.NewGuid();
        await using (var db = CreateInMemoryDb(dbName))
        {
            var wallet = new UserWallet { Id = Guid.NewGuid(), UserId = userId, Balance = 10_000m, Currency = "VND" };
            db.UserWallets.Add(wallet);
            db.WalletTransactions.Add(new WalletTransaction
            {
                Id = Guid.NewGuid(),
                WalletId = wallet.Id,
                UserId = userId,
                Amount = 10_000m,
                BalanceBefore = 0m,
                BalanceAfter = 10_000m,
                TransactionType = "VIETQR_TOPUP",
                Status = "COMPLETED",
                PaymentProvider = "SePay",
                ReferenceCode = "ZWH-TOPUP-TEST"
            });
            await db.SaveChangesAsync();
        }

        await using (var verifyDb = CreateInMemoryDb(dbName))
        {
            var svc = new WalletService(verifyDb, [new FakeReadyAdapter()]);
            var summary = await svc.GetMyWalletSummaryAsync(userId);
            Assert.Equal(10_000m, summary.BalanceVnd);
            Assert.Equal(10_000m, summary.TotalDepositedVnd);
        }
    }

    [Fact]
    public async Task Companion_OnlyRecommendsActiveMembershipsAndScheduledClasses()
    {
        await using var db = CreateInMemoryDb();
        var student = Guid.NewGuid();
        var active = new TeachingClass { Id = Guid.NewGuid(), Name = "Active class" };
        var paused = new TeachingClass { Id = Guid.NewGuid(), Name = "Paused class" };
        var archived = new TeachingClass { Id = Guid.NewGuid(), Name = "Archived class", IsArchived = true };
        db.TeachingClasses.AddRange(active, paused, archived);
        foreach (var (cls, status) in new[] { (active, "ACTIVE"), (paused, "SUSPENDED"), (archived, "ACTIVE") })
        {
            db.TeachingClassMembers.Add(new TeachingClassMember { ClassId = cls.Id, StudentId = student, Status = status });
            db.TeachingClassSchedules.Add(new TeachingClassSchedule { ClassId = cls.Id, SessionDate = DateTime.UtcNow.Date.AddDays(status == "ACTIVE" && !cls.IsArchived ? 1 : 0), Status = "SCHEDULED" });
            var assignment = new TeachingAssignment { Id = Guid.NewGuid(), Title = cls.Name, Status = "PUBLISHED" };
            db.TeachingAssignments.Add(assignment);
            db.AssignmentTargets.Add(new AssignmentTarget { AssignmentId = assignment.Id, ClassId = cls.Id, DueDate = DateTime.UtcNow.AddDays(cls == active ? 2 : 1) });
        }
        db.TeachingClassSchedules.Add(new TeachingClassSchedule { ClassId = active.Id, SessionDate = DateTime.UtcNow.Date, Status = "CANCELLED" });
        var graded = new TeachingAssignment { Id = Guid.NewGuid(), Title = "Already graded", Status = "PUBLISHED" };
        db.TeachingAssignments.Add(graded);
        db.AssignmentTargets.Add(new AssignmentTarget { AssignmentId = graded.Id, ClassId = active.Id, DueDate = DateTime.UtcNow.AddHours(1) });
        db.StudentAssignmentSubmissions.Add(new StudentAssignmentSubmission { AssignmentId = graded.Id, ClassId = active.Id, StudentId = student, Status = "GRADED" });
        await db.SaveChangesAsync();

        var service = new AILearningCompanionService(db, Options.Create(new GeminiOptions()), EmptyConfig());
        var result = await service.GetRecommendationsAsync(student);
        Assert.Contains(result.Recommendations, r => r.Category == "HOMEWORK" && r.Title.Contains("Active class"));
        Assert.Contains(result.Recommendations, r => r.Category == "CLASS_SCHEDULE" && r.Title.Contains("Active class") && r.Reason.Contains(DateTime.UtcNow.Date.AddDays(1).ToString("dd/MM")));
        Assert.DoesNotContain(result.Recommendations, r => r.Title.Contains("Paused class") || r.Title.Contains("Archived class") || r.Title.Contains("Already graded"));
    }

    [Fact]
    public async Task CompanionRecommendations_FallsBackToRuleBased_WhenAiUnavailableOrMock()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = userId, UserName = "s1", Email = "s1@test.local", DisplayName = "Minh" });
        db.StudentLearningProfiles.Add(new StudentLearningProfile { Id = Guid.NewGuid(), UserId = userId, TargetDailyMinutes = 20 });
        db.StudentVocabularyProgresses.Add(new StudentVocabularyProgress
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            NextReviewAt = DateTime.UtcNow.AddMinutes(-10)
        });
        await db.SaveChangesAsync();

        var svcNoKey = new AILearningCompanionService(
            db,
            Options.Create(new GeminiOptions { Provider = "Gemini", ApiKey = "" }),
            EmptyConfig(),
            aiProvider: null);

        var res1 = await svcNoKey.GetRecommendationsAsync(userId);
        Assert.Equal("RULE_BASED", res1.Source);
        Assert.False(res1.AiEnhanced);
        Assert.InRange(res1.Recommendations.Count, 1, 3);
        Assert.Contains(res1.Recommendations, r => r.Category == "VOCABULARY_SRS");

        var svcMock = new AILearningCompanionService(
            db,
            Options.Create(new GeminiOptions { Provider = "Mock", ApiKey = "x" }),
            EmptyConfig(),
            aiProvider: new MockAIProvider());

        var res2 = await svcMock.GetRecommendationsAsync(userId);
        Assert.Equal("RULE_BASED", res2.Source);
        Assert.False(res2.AiEnhanced);
        Assert.Equal("MOCK_PROVIDER_DISALLOWED", res2.AiUnavailableReason);
    }
}
