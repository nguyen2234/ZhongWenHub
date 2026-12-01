using System.Threading;
using System.Threading.Tasks;
using ZhongWenHub.Business.Admin.DTOs;

namespace ZhongWenHub.Business.Admin;

public interface IAdminOperationsService
{
    Task<AdminAIOperationsStatsDto> GetAIOperationsStatsAsync(CancellationToken cancellationToken = default);

    Task<AdminAnalyticsReportDto> GetAnalyticsReportAsync(string range = "30d", CancellationToken cancellationToken = default);

    Task<AdminSystemSettingsDto> GetSystemSettingsAsync(CancellationToken cancellationToken = default);

    Task<AdminSystemSettingsDto> UpdateSystemSettingsAsync(AdminSystemSettingsDto dto, CancellationToken cancellationToken = default);

    Task<AdminAiProviderConfigDto> GetAiProviderConfigAsync(CancellationToken cancellationToken = default);

    Task<AdminAiProviderConfigDto> UpdateAiProviderConfigAsync(UpdateAdminAiProviderConfigDto dto, CancellationToken cancellationToken = default);

    Task<TestAiConnectionResultDto> TestAiProviderConnectionAsync(TestAiConnectionRequestDto dto, CancellationToken cancellationToken = default);

    Task<List<AdminTeachingPackageOversightDto>> GetAdminTeachingPackagesAsync(CancellationToken cancellationToken = default);

    Task<AdminTeachingPackageOversightDto?> UpdateAdminTeachingPackageStatusAsync(Guid packageId, string status, CancellationToken cancellationToken = default);
}
