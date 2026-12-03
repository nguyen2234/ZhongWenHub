namespace ZhongWenHub.Business.AILearning.Services.Companion;

public interface IAILearningCompanionService
{
    Task<LearningCompanionResponseDto> GetRecommendationsAsync(
        Guid userId,
        CancellationToken cancellationToken = default);
}
