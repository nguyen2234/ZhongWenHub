using ZhongWenHub.Business.Common.DTOs;

namespace ZhongWenHub.Business.Wallet;

public interface IVietQrPaymentService
{
    Task<VietQrBankConfigDto> GetBankConfigAsync(CancellationToken cancellationToken = default);
    Task<VietQrBankConfigDto> UpdateBankConfigAsync(Guid adminId, UpdateVietQrBankConfigDto dto, CancellationToken cancellationToken = default);

    Task<VietQrOrderDto> CreateOrderAsync(Guid studentId, CreateVietQrOrderRequestDto dto, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto> MarkTransferredAsync(Guid studentId, Guid orderId, SubmitVietQrTransferProofDto dto, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto> CancelOrderAsync(Guid studentId, Guid orderId, CancellationToken cancellationToken = default);
    Task<PagedResponse<VietQrOrderDto>> GetMyOrdersAsync(Guid studentId, int page = 1, int pageSize = 20, string? status = null, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto?> GetMyOrderByIdAsync(Guid studentId, Guid orderId, CancellationToken cancellationToken = default);

    Task<PagedResponse<VietQrOrderDto>> GetAdminOrdersAsync(int page = 1, int pageSize = 20, string? status = null, string? targetType = null, string? search = null, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto?> GetAdminOrderByIdAsync(Guid orderId, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto> ConfirmOrderAsync(Guid adminId, Guid orderId, ReviewVietQrOrderDto dto, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto> RejectOrderAsync(Guid adminId, Guid orderId, ReviewVietQrOrderDto dto, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto> ReconcileDuplicateCancelAsync(Guid adminId, Guid orderId, ReviewVietQrOrderDto dto, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto> ReconcileDuplicateToRefundRequiredAsync(Guid adminId, Guid orderId, ReviewVietQrOrderDto dto, CancellationToken cancellationToken = default);
    Task<VietQrOrderDto> MarkRefundedAsync(Guid adminId, Guid orderId, RefundVietQrOrderDto dto, CancellationToken cancellationToken = default);
    Task<VietQrRevenueSummaryDto> GetAdminRevenueSummaryAsync(CancellationToken cancellationToken = default);

    Task<PagedResponse<VietQrOrderDto>> GetTeacherPackageOrdersAsync(Guid teacherId, int page = 1, int pageSize = 20, string? status = null, CancellationToken cancellationToken = default);
    Task<VietQrRevenueSummaryDto> GetTeacherRevenueSummaryAsync(Guid teacherId, CancellationToken cancellationToken = default);
}
