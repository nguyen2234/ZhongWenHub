using ZhongWenHub.Business.Common.DTOs;

namespace ZhongWenHub.Business.Wallet;

public interface IWalletService
{
    Task<StudentWalletSummaryDto> GetMyWalletSummaryAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<PagedResponse<WalletTransactionItemDto>> GetMyTransactionsAsync(
        Guid userId,
        int page = 1,
        int pageSize = 20,
        string? transactionType = null,
        string? status = null,
        DateTime? from = null,
        DateTime? to = null,
        CancellationToken cancellationToken = default);

    Task<WalletTransactionDetailDto?> GetMyTransactionByIdAsync(
        Guid userId,
        Guid transactionId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<WithdrawalRequestDto>> GetMyWithdrawalsAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<WithdrawalRequestDto> CreateWithdrawalAsync(Guid userId, CreateWithdrawalRequestDto dto, CancellationToken cancellationToken = default);
    Task<ZhongWenHub.Business.Common.DTOs.PagedResponse<WithdrawalRequestDto>> GetAdminWithdrawalsAsync(int page = 1, int pageSize = 50, string? status = null, CancellationToken cancellationToken = default);
    Task<WithdrawalRequestDto> ReviewWithdrawalAsync(Guid adminId, Guid withdrawalId, bool approve, ReviewWithdrawalRequestDto dto, CancellationToken cancellationToken = default);
    Task<WithdrawalRequestDto> CompleteWithdrawalAsync(Guid adminId, Guid withdrawalId, string payoutReference, CancellationToken cancellationToken = default);

    Task<StudentVipHistoryDto> GetMyVipHistoryAsync(
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<DepositRequestResultDto> CreateDepositRequestAsync(
        Guid userId,
        CreateDepositRequestDto dto,
        CancellationToken cancellationToken = default);

    Task<WalletTransactionDetailDto> ConfirmDepositPaymentAsync(
        PaymentWebhookConfirmationDto dto,
        string? correlationId = null,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<AdminWalletTransactionListItemDto>> GetAdminTransactionsAsync(
        int page = 1,
        int pageSize = 20,
        string? search = null,
        string? transactionType = null,
        string? status = null,
        Guid? userId = null,
        DateTime? from = null,
        DateTime? to = null,
        CancellationToken cancellationToken = default);

    Task<AdminWalletTransactionListItemDto?> GetAdminTransactionByIdAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<AdminWalletAuditLogDto>> GetAdminAuditLogsAsync(
        int page = 1,
        int pageSize = 20,
        string? search = null,
        string? action = null,
        Guid? targetUserId = null,
        DateTime? from = null,
        DateTime? to = null,
        CancellationToken cancellationToken = default);

    Task<AdminWalletTransactionListItemDto> AdminAdjustBalanceAsync(
        Guid actorAdminId,
        AdminWalletAdjustRequestDto dto,
        string? correlationId = null,
        CancellationToken cancellationToken = default);

    Task<WalletReconciliationReportDto> GetReconciliationReportAsync(
        Guid? userId = null,
        CancellationToken cancellationToken = default);
}
