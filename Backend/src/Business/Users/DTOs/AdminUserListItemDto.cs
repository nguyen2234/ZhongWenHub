namespace ZhongWenHub.Business.Users.DTOs;

public class AdminUserListItemDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public string HskLevel { get; set; } = "HSK 1";
    public string Status { get; set; } = "ACTIVE";
    public List<string> Roles { get; set; } = new();
    public double ProgressPercentage { get; set; } = 0;
    public string JoinedAt { get; set; } = string.Empty;
    public string JoinedDateRaw { get; set; } = string.Empty;
    public string LastActiveAt { get; set; } = string.Empty;
    public string LastActiveDateRaw { get; set; } = string.Empty;

    // Wallet & Subscription fields (Only applicable for STUDENT and TEACHER)
    public decimal? WalletBalance { get; set; }
    public string? Plan { get; set; }
    public DateTime? PlanStartDate { get; set; }
    public DateTime? PlanEndDate { get; set; }

    // Teacher oversight counts
    public int ClassCount { get; set; }
    public int StudentCount { get; set; }
    public int PackageCount { get; set; }

    // Support staff oversight counts
    public int AssignedTicketsOpen { get; set; }
    public int AssignedTicketsInProgress { get; set; }
    public int AssignedTicketsResolved { get; set; }
}
