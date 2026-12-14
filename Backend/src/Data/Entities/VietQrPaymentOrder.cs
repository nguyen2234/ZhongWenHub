using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities;

[Table("vietqr_payment_orders")]
public class VietQrPaymentOrder : BaseEntity
{
    [Required]
    [MaxLength(64)]
    public string OrderCode { get; set; } = string.Empty;

    [MaxLength(128)] public string? IdempotencyKey { get; set; }

    [Required]
    public Guid UserId { get; set; }

    [Required]
    [MaxLength(30)]
    public string TargetType { get; set; } = string.Empty; // VIP_PLAN, TEACHING_PACKAGE

    [Required]
    [MaxLength(64)]
    public string TargetId { get; set; } = string.Empty;

    [Required]
    [MaxLength(250)]
    public string TargetTitle { get; set; } = string.Empty;

    public Guid? TeacherId { get; set; }

    public Guid? EnrollmentId { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal AmountVnd { get; set; }

    [MaxLength(20)] public string PaymentMethod { get; set; } = "QR";
    public int DurationMonths { get; set; } = 1;

    [Required]
    [MaxLength(30)]
    public string Status { get; set; } = "PENDING"; // PENDING, AWAITING_VERIFICATION, CONFIRMED, REJECTED, CANCELLED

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

    [Required]
    [MaxLength(120)]
    public string TransferContent { get; set; } = string.Empty;

    [Required]
    [MaxLength(1000)]
    public string QrImageUrl { get; set; } = string.Empty;

    public DateTime? StudentTransferredAt { get; set; }

    public DateTime? ExpiresAt { get; set; }

    [MaxLength(500)]
    public string? StudentNote { get; set; }

    public Guid? ReviewedByAdminId { get; set; }

    public DateTime? ReviewedAt { get; set; }

    [MaxLength(500)]
    public string? AdminNote { get; set; }

    [MaxLength(128)]
    public string? BankTransactionReference { get; set; }

    [MaxLength(128)]
    public string? RefundReference { get; set; }

    public Guid? RefundedByAdminId { get; set; }

    public DateTime? RefundedAt { get; set; }

    [MaxLength(500)]
    public string? RefundNote { get; set; }

    public Guid? WalletTransactionId { get; set; }

    [Timestamp]
    public byte[]? RowVersion { get; set; }

    // Navigation
    public ApplicationUser User { get; set; } = null!;
}
