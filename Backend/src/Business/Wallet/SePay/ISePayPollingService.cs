namespace ZhongWenHub.Business.Wallet.SePay;

public interface ISePayPollingService
{
    Task PollOnceAsync(CancellationToken cancellationToken = default);
    Task ImportWebhookAsync(SePayBankTransaction transaction, CancellationToken cancellationToken = default);
    Task<ZhongWenHub.Business.Common.DTOs.PagedResponse<SePayTransactionAdminDto>> GetAdminTransactionsAsync(int page = 1, int pageSize = 50, string? matchStatus = null, string? search = null, CancellationToken cancellationToken = default);
    Task<SePayAdminConfigDto> GetAdminConfigAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<SePayBankAccountOptionDto>> ValidateApiTokenAsync(string apiToken, CancellationToken cancellationToken = default);
    Task<SePayAdminConfigDto> UpdateAdminConfigAsync(Guid adminId, UpdateSePayAdminConfigDto dto, CancellationToken cancellationToken = default);
    Task<SePayAdminConfigDto> DisconnectAsync(Guid adminId, CancellationToken cancellationToken = default) => throw new NotSupportedException("Không thể ngắt kết nối SePay.");
}
