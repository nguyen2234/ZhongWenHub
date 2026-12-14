namespace ZhongWenHub.Business.Wallet.SePay;

public interface ISePayPollingService
{
    Task PollOnceAsync(CancellationToken cancellationToken = default);
    Task<ZhongWenHub.Business.Common.DTOs.PagedResponse<SePayTransactionAdminDto>> GetAdminTransactionsAsync(int page = 1, int pageSize = 50, string? matchStatus = null, CancellationToken cancellationToken = default);
    Task<SePayAdminConfigDto> GetAdminConfigAsync(CancellationToken cancellationToken = default);
    Task<SePayAdminConfigDto> UpdateAdminConfigAsync(Guid adminId, UpdateSePayAdminConfigDto dto, CancellationToken cancellationToken = default);
}
