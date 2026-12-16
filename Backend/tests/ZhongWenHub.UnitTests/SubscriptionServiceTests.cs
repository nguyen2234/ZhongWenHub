using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Data.Entities.AI;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class SubscriptionServiceTests
{
    private static ApplicationDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"sub-test-{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task GetEntitlementsAsync_CountsVoiceUsageAgainstConversationQuota()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        db.AiUsageLogs.AddRange(
            new AiUsageLog { UserId = userId, Feature = "AI_CONVERSATION", Success = true },
            new AiUsageLog { UserId = userId, Feature = "AI_CONVERSATION_STT", Success = true },
            new AiUsageLog { UserId = userId, Feature = "AI_CONVERSATION_TTS", Success = true },
            new AiUsageLog { UserId = userId, Feature = "AI_CONVERSATION_STT", Success = false },
            new AiUsageLog { UserId = Guid.NewGuid(), Feature = "AI_CONVERSATION", Success = true });
        await db.SaveChangesAsync();

        var entitlements = await new SubscriptionService(db, NullLogger<SubscriptionService>.Instance)
            .GetEntitlementsAsync(userId);

        Assert.Equal(3, entitlements.FeatureRequestsUsedToday!["ai_conversation"]);
    }

    [Fact]
    public async Task EnsureFeatureAccessAsync_RejectsLockedFreeFeature()
    {
        await using var db = CreateInMemoryDb();
        var service = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);
        var usageLogger = new EfAIUsageLogger(db, Options.Create(new GeminiOptions()), service);

        var exception = await Assert.ThrowsAsync<AITutorException>(() =>
            usageLogger.EnsureFeatureAccessAsync(Guid.NewGuid(), "ai_conversation"));

        Assert.Equal(403, exception.StatusCode);
        Assert.Equal("Tính năng chưa được mở khóa", exception.Title);
    }

    [Fact]
    public async Task EnsureFeatureAccessAsync_RejectsWhenDailyFeatureQuotaIsExhausted()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        db.AiUsageLogs.AddRange(Enumerable.Range(0, 10).Select(_ => new AiUsageLog
        {
            UserId = userId,
            Feature = "AI_TUTOR",
            Success = true
        }));
        await db.SaveChangesAsync();
        var service = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);
        var usageLogger = new EfAIUsageLogger(db, Options.Create(new GeminiOptions()), service);

        var exception = await Assert.ThrowsAsync<AITutorException>(() =>
            usageLogger.EnsureFeatureAccessAsync(userId, "ai_tutor"));

        Assert.Equal(429, exception.StatusCode);
        Assert.Equal("Đã hết lượt trong gói", exception.Title);
    }

    [Fact]
    public async Task GetMySubscriptionAsync_DefaultsToFree_WhenNoSubscriptionExists()
    {
        await using var db = CreateInMemoryDb();
        var service = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);

        var summary = await service.GetMySubscriptionAsync(Guid.NewGuid());

        Assert.Equal("Free", summary.EffectivePlan);
        Assert.Equal("Free", summary.Plan);
        Assert.Equal(10, summary.Entitlements.AiTutorDailyLimit);
        Assert.False(summary.Entitlements.HasAdvancedAiPath);
        Assert.False(summary.Entitlements.FeatureEntitlements["ai_personalized_exercises"]);
        Assert.False(summary.Entitlements.FeatureEntitlements["ai_conversation"]);

        var plans = await service.GetPlansAsync();
        var freePlan = Assert.Single(plans, p => p.Code == "Free");
        Assert.NotNull(freePlan.FeatureEntitlements);
        Assert.False(freePlan.FeatureEntitlements!["ai_personalized_exercises"]);
        Assert.False(freePlan.FeatureEntitlements!["ai_conversation"]);
    }

    [Fact]
    public async Task GetMySubscriptionAsync_FallsBackToFree_WhenPaidPlanIsExpired()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        db.UserSubscriptions.Add(new UserSubscription
        {
            UserId = userId,
            Plan = "Premium",
            Status = "ACTIVE",
            StartDate = DateTime.UtcNow.AddMonths(-2),
            EndDate = DateTime.UtcNow.AddDays(-1)
        });
        await db.SaveChangesAsync();

        var service = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);
        var summary = await service.GetMySubscriptionAsync(userId);

        Assert.Equal("Free", summary.EffectivePlan);
        Assert.Equal("EXPIRED", summary.Status);
        Assert.False(summary.IsActive);
        Assert.False(summary.Entitlements.HasPriorityAiGrading);
    }

    [Fact]
    public async Task UpgradeAsync_DebitsWalletAtomically_AndIsIdempotentWithSameKey()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        db.UserWallets.Add(new UserWallet { Id = Guid.NewGuid(), UserId = userId, Balance = 300000m, Currency = "VND" });
        await db.SaveChangesAsync();

        var service = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);
        var req = new UpgradeSubscriptionRequestDto("Basic", 1, "idem-key-1");

        var first = await service.UpgradeAsync(userId, req);
        Assert.True(first.Success);
        Assert.Equal("Basic", first.Subscription!.EffectivePlan);
        Assert.Equal(201000m, first.Subscription.WalletBalanceVnd);

        // Retry with same idempotency key must not double-debit
        var second = await service.UpgradeAsync(userId, req);
        Assert.True(second.Success);
        Assert.Equal(201000m, second.Subscription!.WalletBalanceVnd);
        Assert.Single(db.WalletTransactions.Where(t => t.UserId == userId));
    }

    [Fact]
    public async Task UpgradeAsync_RejectsInsufficientBalance_WithoutMutatingWalletOrSubscription()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        db.UserWallets.Add(new UserWallet { Id = Guid.NewGuid(), UserId = userId, Balance = 50000m, Currency = "VND" });
        await db.SaveChangesAsync();

        var service = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);
        var result = await service.UpgradeAsync(userId, new UpgradeSubscriptionRequestDto("Basic", 1, "idem-low"));

        Assert.False(result.Success);
        Assert.Equal(400, result.StatusCode);
        Assert.Equal(50000m, (await db.UserWallets.FirstAsync(w => w.UserId == userId)).Balance);
        Assert.Empty(db.UserSubscriptions);
    }

    [Fact]
    public async Task CancelAsync_SetsCancelAtPeriodEnd_AndPreservesEntitlementsUntilEndDate()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        db.UserSubscriptions.Add(new UserSubscription
        {
            UserId = userId,
            Plan = "Premium",
            Status = "ACTIVE",
            StartDate = DateTime.UtcNow.AddDays(-5),
            EndDate = DateTime.UtcNow.AddDays(25)
        });
        await db.SaveChangesAsync();

        var service = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);
        var cancelResult = await service.CancelAsync(userId);

        Assert.True(cancelResult.Success);
        Assert.Equal("CANCELLED", cancelResult.Subscription!.Status);
        Assert.True(cancelResult.Subscription.CancelAtPeriodEnd);
        Assert.Equal("Premium", cancelResult.Subscription.EffectivePlan);
        Assert.True(cancelResult.Subscription.Entitlements.HasPriorityAiGrading);
    }

    [Fact]
    public async Task UpdateAdminPlanAsync_PersistsPlanChanges_AndBlocksInactiveUpgrade()
    {
        await using var db = CreateInMemoryDb();
        var service = new SubscriptionService(db, NullLogger<SubscriptionService>.Instance);

        var updated = await service.UpdateAdminPlanAsync("Basic", new UpdateAdminSubscriptionPlanDto(
            Name: "VIP Basic Pro",
            Description: "Updated",
            MonthlyPriceVnd: 120000m,
            DefaultDurationMonths: 3,
            IsActive: false,
            AiTutorDailyLimit: 80,
            MockExamMonthlyLimit: 15,
            HasAdvancedAiPath: true,
            HasPriorityAiGrading: true,
            IsAdFree: true));

        Assert.Equal("VIP Basic Pro", updated.Name);
        Assert.Equal(120000m, updated.MonthlyPriceVnd);
        Assert.False(updated.IsActive);

        var publicPlans = await service.GetPlansAsync(includeInactive: false);
        Assert.Equal(2, publicPlans.Count);

        var userId = Guid.NewGuid();
        db.UserWallets.Add(new UserWallet { Id = Guid.NewGuid(), UserId = userId, Balance = 500000m, Currency = "VND" });
        await db.SaveChangesAsync();

        var upgradeBlocked = await service.UpgradeAsync(userId, new UpgradeSubscriptionRequestDto("Basic", 1));
        Assert.False(upgradeBlocked.Success);
        Assert.Equal(400, upgradeBlocked.StatusCode);
    }
}
