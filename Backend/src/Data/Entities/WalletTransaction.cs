namespace ZhongWenHub.Data.Entities;

public class WalletTransaction : BaseEntity
{
    public Guid WalletId { get; set; }
    public Guid UserId { get; set; }
    public decimal Amount { get; set; }
    public decimal BalanceBefore { get; set; }
    public decimal BalanceAfter { get; set; }
    public decimal ReservedBalanceBefore { get; set; }
    public decimal ReservedBalanceAfter { get; set; }
    public string TransactionType { get; set; } = "ADMIN_ADJUST";
    public string Status { get; set; } = "COMPLETED";
    public string? ReferenceCode { get; set; }
    public string? IdempotencyKey { get; set; }
    public string? PaymentProvider { get; set; }
    public string? ProviderTransactionId { get; set; }
    public DateTime? ExpiresAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public string? MetadataJson { get; set; }
    public string Reason { get; set; } = string.Empty;
    public Guid? PerformedByAdminId { get; set; }

    // Navigation
    public UserWallet Wallet { get; set; } = null!;
    public ApplicationUser User { get; set; } = null!;
}
