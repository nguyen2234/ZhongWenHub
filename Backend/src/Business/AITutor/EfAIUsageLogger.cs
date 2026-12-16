using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ZhongWenHub.Data.Entities.AI;
using ZhongWenHub.Data.Persistence;
using ZhongWenHub.Business.Subscriptions;

namespace ZhongWenHub.Business.AITutor;

public interface IAIUsageLogger
{
    Task EnsureWithinDailyBudgetAsync(Guid userId, CancellationToken cancellationToken = default);
    Task EnsureFeatureAccessAsync(Guid userId, string featureKey, CancellationToken cancellationToken = default) => Task.CompletedTask;
    Task<int> GetTodayRequestCountAsync(Guid userId, CancellationToken cancellationToken = default) => Task.FromResult(0);

    Task LogAsync(
        Guid userId,
        string feature,
        AIProviderResponse? response,
        bool success,
        string? errorCode = null,
        CancellationToken cancellationToken = default);
}

public sealed class EfAIUsageLogger : IAIUsageLogger
{
    private readonly ApplicationDbContext _dbContext;
    private readonly GeminiOptions _options;
    private readonly ISubscriptionService? _subscriptionService;

    public EfAIUsageLogger(ApplicationDbContext dbContext, IOptions<GeminiOptions> options, ISubscriptionService? subscriptionService = null)
    {
        _dbContext = dbContext;
        _options = options.Value;
        _subscriptionService = subscriptionService;
    }

    public async Task EnsureWithinDailyBudgetAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        if (_subscriptionService is not null)
        {
            var entitlements = await _subscriptionService.GetEntitlementsAsync(userId, cancellationToken);
        }

        var budget = Math.Clamp(_options.DailyTokenBudgetPerUser, 2000, 500000);
        var utcToday = DateTime.UtcNow.Date;

        var usedToday = await _dbContext.AiUsageLogs
            .AsNoTracking()
            .Where(x => x.UserId == userId && x.CreatedAt >= utcToday && x.Success)
            .SumAsync(x => (int?)x.TotalTokens, cancellationToken) ?? 0;

        if (usedToday >= budget)
        {
            throw AITutorException.QuotaExceeded();
        }
    }

    public async Task EnsureFeatureAccessAsync(Guid userId, string featureKey, CancellationToken cancellationToken = default)
    {
        if (_subscriptionService is null) return;
        var entitlements = await _subscriptionService.GetEntitlementsAsync(userId, cancellationToken);
        if (entitlements.FeatureEntitlements?.TryGetValue(featureKey, out var allowed) == true && !allowed)
            throw AITutorException.Forbidden($"Gói hiện tại chưa mở khóa tính năng {featureKey.Replace('_', ' ')}. Hãy nâng cấp gói VIP để sử dụng.");

        var limit = entitlements.FeatureDailyLimits?.GetValueOrDefault(featureKey)
            ?? (featureKey == "ai_tutor" ? entitlements.AiTutorDailyLimit : -1);
        var used = entitlements.FeatureRequestsUsedToday?.GetValueOrDefault(featureKey) ?? 0;
        if (limit >= 0 && used >= limit)
            throw AITutorException.PlanLimitExceeded();
    }

    public async Task<int> GetTodayRequestCountAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var utcToday = DateTime.UtcNow.Date;
        return await _dbContext.AiUsageLogs
            .AsNoTracking()
            .CountAsync(x => x.UserId == userId && x.CreatedAt >= utcToday && x.Success, cancellationToken);
    }

    public async Task LogAsync(
        Guid userId,
        string feature,
        AIProviderResponse? response,
        bool success,
        string? errorCode = null,
        CancellationToken cancellationToken = default)
    {
        _dbContext.AiUsageLogs.Add(new AiUsageLog
        {
            UserId = userId,
            Feature = feature,
            Provider = response?.Provider ?? _options.Provider ?? "Gemini",
            Model = response?.Model ?? _options.Model ?? "unknown",
            IsMock = response?.IsMock ?? string.Equals(_options.Provider, "Mock", StringComparison.OrdinalIgnoreCase),
            PromptTokens = response?.PromptTokens ?? 0,
            CompletionTokens = response?.CompletionTokens ?? 0,
            TotalTokens = response?.TotalTokens ?? 0,
            LatencyMs = response?.LatencyMs ?? 0,
            Success = success,
            ErrorCode = errorCode
        });

        await _dbContext.SaveChangesAsync(cancellationToken);
    }
}
