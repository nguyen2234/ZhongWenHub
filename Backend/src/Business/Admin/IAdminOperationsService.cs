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

    Task<VerifyAndSaveAiConfigResultDto> VerifyAndSaveAiProviderConfigAsync(UpdateAdminAiProviderConfigDto dto, CancellationToken cancellationToken = default);

    Task<List<AdminTeachingPackageOversightDto>> GetAdminTeachingPackagesAsync(CancellationToken cancellationToken = default);

    Task<AdminTeachingPackageOversightDto?> UpdateAdminTeachingPackageStatusAsync(Guid packageId, string status, CancellationToken cancellationToken = default);

    Task<AdminTeachingPackageOversightDto?> ApproveTeachingPackageAsync(Guid packageId, Guid adminId, CancellationToken cancellationToken = default);

    Task<AdminTeachingPackageOversightDto?> RejectTeachingPackageAsync(Guid packageId, Guid adminId, string reason, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<ZhongWenHub.Business.Support.AdminSupportRequestDto>> GetAdminSupportRequestsAsync(string? status, string? search, CancellationToken cancellationToken = default);
    Task<ZhongWenHub.Business.Support.AdminSupportRequestDto> SendAdminSupportResponseAsync(Guid ticketId, Guid adminId, string adminName, ZhongWenHub.Business.Support.SendAdminSupportResponseDto dto, CancellationToken cancellationToken = default);
    Task<ZhongWenHub.Business.Support.AdminSupportRequestDto> CloseAdminSupportRequestAsync(Guid ticketId, CancellationToken cancellationToken = default);
}
