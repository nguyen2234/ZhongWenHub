namespace ZhongWenHub.Business.Subscriptions;

public sealed record SubscriptionPlanDto(
    string Code,
    string Name,
    string Description,
    decimal MonthlyPriceVnd,
    int AiTutorDailyLimit,
    int MockExamMonthlyLimit,
    bool HasAdvancedAiPath,
    bool HasPriorityAiGrading,
    bool IsAdFree,
    IReadOnlyList<string> Features,
    int DefaultDurationMonths = 1,
    bool IsActive = true,
    IReadOnlyDictionary<string, bool>? FeatureEntitlements = null,
    IReadOnlyDictionary<string, int>? FeatureDailyLimits = null
);

public sealed record UpdateAdminSubscriptionPlanDto(
    string Name,
    string Description,
    decimal MonthlyPriceVnd,
    int DefaultDurationMonths,
    bool IsActive,
    int AiTutorDailyLimit,
    int MockExamMonthlyLimit,
    bool HasAdvancedAiPath,
    bool HasPriorityAiGrading,
    bool IsAdFree,
    IReadOnlyList<string>? Features = null,
    IReadOnlyDictionary<string, bool>? FeatureEntitlements = null,
    IReadOnlyDictionary<string, int>? FeatureDailyLimits = null
);

public sealed record SubscriptionEntitlementsDto(
    string EffectivePlan,
    int AiTutorDailyLimit,
    int MockExamMonthlyLimit,
    bool HasAdvancedAiPath,
    bool HasPriorityAiGrading,
    bool IsAdFree,
    IReadOnlyDictionary<string, bool>? FeatureEntitlements = null,
    int AiTutorRequestsUsedToday = 0,
    IReadOnlyDictionary<string, int>? FeatureDailyLimits = null,
    IReadOnlyDictionary<string, int>? FeatureRequestsUsedToday = null,
    int MockExamAttemptsUsedThisMonth = 0
);

public sealed record AdminSubscriberItemDto(
    Guid Id,
    Guid UserId,
    string UserName,
    string UserEmail,
    string Plan,
    DateTime StartDate,
    DateTime? EndDate,
    string Status
);

public sealed record AdminGrantSubscriptionDto(
    Guid UserId,
    string Plan,
    int DurationMonths = 1
);

public sealed record UserSubscriptionSummaryDto(
    string Plan,
    string EffectivePlan,
    string Status,
    DateTime? StartDate,
    DateTime? EndDate,
    bool IsActive,
    bool CancelAtPeriodEnd,
    decimal WalletBalanceVnd,
    string WalletCurrency,
    SubscriptionEntitlementsDto Entitlements
);

public sealed record UpgradeSubscriptionRequestDto(
    string Plan,
    int DurationMonths = 1,
    string? IdempotencyKey = null
);

public sealed record RenewSubscriptionRequestDto(
    int DurationMonths = 1,
    string? IdempotencyKey = null
);

public sealed record SubscriptionActionResultDto(
    bool Success,
    int StatusCode,
    string? ErrorTitle,
    string? ErrorDetail,
    UserSubscriptionSummaryDto? Subscription
)
{
    public static SubscriptionActionResultDto Succeeded(UserSubscriptionSummaryDto subscription) =>
        new(true, 200, null, null, subscription);

    public static SubscriptionActionResultDto Failed(int statusCode, string title, string detail) =>
        new(false, statusCode, title, detail, null);
}

public interface ISubscriptionService
{
    IReadOnlyList<SubscriptionPlanDto> GetPlans();
    Task<IReadOnlyList<SubscriptionPlanDto>> GetPlansAsync(bool includeInactive = false, CancellationToken cancellationToken = default);
    Task<SubscriptionPlanDto> UpdateAdminPlanAsync(string planCode, UpdateAdminSubscriptionPlanDto dto, CancellationToken cancellationToken = default);
    Task<UserSubscriptionSummaryDto> GetMySubscriptionAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<SubscriptionEntitlementsDto> GetEntitlementsAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<SubscriptionActionResultDto> UpgradeAsync(Guid userId, UpgradeSubscriptionRequestDto request, CancellationToken cancellationToken = default);
    Task<SubscriptionActionResultDto> RenewAsync(Guid userId, RenewSubscriptionRequestDto request, CancellationToken cancellationToken = default);
    Task<SubscriptionActionResultDto> CancelAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<AdminSubscriberItemDto>> GetAdminSubscribersAsync(CancellationToken cancellationToken = default);
    Task<UserSubscriptionSummaryDto> GrantAdminSubscriptionAsync(AdminGrantSubscriptionDto dto, CancellationToken cancellationToken = default);
}
