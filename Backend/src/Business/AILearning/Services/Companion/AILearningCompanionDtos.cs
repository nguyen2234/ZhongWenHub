namespace ZhongWenHub.Business.AILearning.Services.Companion;

public sealed record LearningCompanionRecommendationItemDto(
    string Id,
    int Priority,
    string Category,
    string Title,
    string Reason,
    string TargetRoute
);

public sealed record LearningCompanionResponseDto(
    string Source,
    bool AiEnhanced,
    string? AiUnavailableReason,
    string Greeting,
    string AdviceSummary,
    DateTime GeneratedAtUtc,
    IReadOnlyList<LearningCompanionRecommendationItemDto> Recommendations
);
