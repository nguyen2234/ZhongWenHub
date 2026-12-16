using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities;

[Table("wallet_withdrawal_requests")]
public sealed class WalletWithdrawalRequest : BaseEntity
{
    public Guid UserId { get; set; }
    public Guid WalletId { get; set; }
    [MaxLength(128)] public string? IdempotencyKey { get; set; }
    [Column(TypeName = "decimal(18,2)")] public decimal AmountVnd { get; set; }
    [Required, MaxLength(30)] public string Status { get; set; } = "PENDING";
    [Required, MaxLength(30)] public string BankCode { get; set; } = string.Empty;
    [Required, MaxLength(120)] public string BankName { get; set; } = string.Empty;
    [Required, MaxLength(64)] public string AccountNumber { get; set; } = string.Empty;
    [Required, MaxLength(150)] public string AccountHolder { get; set; } = string.Empty;
    [MaxLength(500)] public string? AdminNote { get; set; }
    public Guid? ReviewedByAdminId { get; set; }
    public DateTime? ReviewedAt { get; set; }
    [MaxLength(128)] public string? PayoutTransactionReference { get; set; }
    public DateTime? PaidAt { get; set; }
}
