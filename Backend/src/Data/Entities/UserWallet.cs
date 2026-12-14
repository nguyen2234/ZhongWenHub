namespace ZhongWenHub.Data.Entities;

public class UserWallet : BaseEntity
{
    public Guid UserId { get; set; }
    public decimal Balance { get; set; } = 0m;
    public decimal ReservedBalance { get; set; } = 0m;
    public string Currency { get; set; } = "VND";
    public byte[]? RowVersion { get; set; }

    // Navigation
    public ApplicationUser User { get; set; } = null!;
    public ICollection<WalletTransaction> Transactions { get; set; } = new List<WalletTransaction>();
}
