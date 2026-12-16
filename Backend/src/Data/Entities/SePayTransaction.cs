using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities;

[Table("sepay_transactions")]
public sealed class SePayTransaction : BaseEntity
{
    [Required, MaxLength(128)] public string ProviderTransactionId { get; set; } = string.Empty;
    [MaxLength(128)] public string? ReferenceCode { get; set; }
    [MaxLength(64)] public string? BankAccountNumber { get; set; }
    [MaxLength(500)] public string? Content { get; set; }
    [MaxLength(20)] public string TransferType { get; set; } = string.Empty;
    [Column(TypeName = "decimal(18,2)")] public decimal AmountVnd { get; set; }
    public DateTimeOffset? TransactionAt { get; set; }
    [MaxLength(30)] public string MatchStatus { get; set; } = "UNMATCHED";
    public Guid? VietQrPaymentOrderId { get; set; }
    public DateTimeOffset ImportedAt { get; set; } = DateTimeOffset.UtcNow;
}
