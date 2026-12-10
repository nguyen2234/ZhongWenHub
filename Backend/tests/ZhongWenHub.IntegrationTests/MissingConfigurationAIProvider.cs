using ZhongWenHub.Business.AITutor;

namespace ZhongWenHub.IntegrationTests;

/// <summary>Deterministic provider behavior for integration cases with no configured credentials.</summary>
internal sealed class MissingConfigurationAIProvider : IAIProvider
{
    public Task<AIProviderResponse> GenerateContentAsync(
        AIProviderRequest request,
        CancellationToken cancellationToken = default)
        => Task.FromException<AIProviderResponse>(AITutorException.MissingConfiguration());
}
