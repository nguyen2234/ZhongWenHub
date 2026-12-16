using System.ComponentModel.DataAnnotations;
using ZhongWenHub.Business.Common.DTOs;

namespace ZhongWenHub.Business.Wallet;

public class VietQrBankConfigDto
{
    public string BankCode { get; set; } = string.Empty;
    public string BankName { get; set; } = string.Empty;
    public string AccountNumber { get; set; } = string.Empty;
    public string AccountHolder { get; set; } = string.Empty;
    public string QrTemplate { get; set; } = "compact2";
    public bool IsConfigured { get; set; }
}

public class UpdateVietQrBankConfigDto
{
    [Required]
    [MaxLength(30)]
    public string BankCode { get; set; } = string.Empty;

    [Required]
    [MaxLength(120)]
    public string BankName { get; set; } = string.Empty;

    [Required]
    [MaxLength(64)]
    public string AccountNumber { get; set; } = string.Empty;

    [Required]
    [MaxLength(150)]
    public string AccountHolder { get; set; } = string.Empty;

    [MaxLength(30)]
    public string QrTemplate { get; set; } = "compact2";
}

public class CreateVietQrOrderRequestDto
{
    [Required]
    [MaxLength(30)]
    public string TargetType { get; set; } = string.Empty; // VIP_PLAN, TEACHING_PACKAGE

    [Required]
    [MaxLength(64)]
    public string TargetId { get; set; } = string.Empty;
    [MaxLength(128)] public string? IdempotencyKey { get; set; }

    public decimal? AmountVnd { get; set; }
    public int DurationMonths { get; set; } = 1;
    [MaxLength(20)] public string PaymentMethod { get; set; } = "QR";
    [MaxLength(500)]
    public string? StudentNote { get; set; }
}

public class SubmitVietQrTransferProofDto
{
    [MaxLength(500)]
    public string? StudentNote { get; set; }
}

public class ReviewVietQrOrderDto
{
    public decimal? ConfirmedAmountVnd { get; set; }
    [MaxLength(128)]
    public string? BankTransactionReference { get; set; }

    [MaxLength(500)]
    public string? AdminNote { get; set; }
}

public class RefundVietQrOrderDto
{
    [Required]
    [MaxLength(128)]
    public string RefundReference { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? RefundNote { get; set; }
}

public class VietQrOrderDto
{
    public Guid Id { get; set; }
    public string OrderCode { get; set; } = string.Empty;
    public Guid UserId { get; set; }
    public string UserEmail { get; set; } = string.Empty;
    public string UserDisplayName { get; set; } = string.Empty;
    public string TargetType { get; set; } = string.Empty;
    public string TargetId { get; set; } = string.Empty;
    public string TargetTitle { get; set; } = string.Empty;
    public Guid? TeacherId { get; set; }
    public Guid? EnrollmentId { get; set; }
    public decimal AmountVnd { get; set; }
    public string PaymentMethod { get; set; } = "QR";
    public int DurationMonths { get; set; } = 1;
    public string Status { get; set; } = string.Empty;
    public string BankCode { get; set; } = string.Empty;
    public string BankName { get; set; } = string.Empty;
    public string AccountNumber { get; set; } = string.Empty;
    public string AccountHolder { get; set; } = string.Empty;
    public string TransferContent { get; set; } = string.Empty;
    public string QrImageUrl { get; set; } = string.Empty;
    public DateTime? StudentTransferredAt { get; set; }
    public DateTime? ExpiresAt { get; set; }
    public string? StudentNote { get; set; }
    public Guid? ReviewedByAdminId { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? AdminNote { get; set; }
    public string? BankTransactionReference { get; set; }
    public string? RefundReference { get; set; }
    public Guid? RefundedByAdminId { get; set; }
    public DateTime? RefundedAt { get; set; }
    public string? RefundNote { get; set; }
    public Guid? WalletTransactionId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public class VietQrRevenueSummaryDto
{
    public decimal TotalConfirmedRevenueVnd { get; set; }
    public int ConfirmedOrdersCount { get; set; }
    public int AwaitingVerificationCount { get; set; }
    public int PendingCount { get; set; }
    public int RejectedCount { get; set; }
    public int RefundRequiredCount { get; set; }
    public decimal RefundRequiredAmountVnd { get; set; }
    public int RefundedCount { get; set; }
    public decimal RefundedAmountVnd { get; set; }
    public int ReconcileDuplicateCount { get; set; }
    public decimal ReconcileDuplicateAmountVnd { get; set; }
    public decimal VipRevenueVnd { get; set; }
    public decimal TeachingPackageRevenueVnd { get; set; }
}
