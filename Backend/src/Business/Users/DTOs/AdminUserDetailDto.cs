namespace ZhongWenHub.Business.Users.DTOs;

public class AdminUserClassSummaryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public int StudentCount { get; set; }
}

public class AdminUserPackageSummaryDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public decimal PriceVnd { get; set; }
    public int TotalSessions { get; set; }
    public int EnrollmentCount { get; set; }
    public string Status { get; set; } = string.Empty;
}

public class AdminUserTicketSummaryDto
{
    public Guid Id { get; set; }
    public string TicketCode { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public string Priority { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public class AdminUserSubscriptionHistoryDto
{
    public Guid Id { get; set; }
    public string Plan { get; set; } = string.Empty;
    public DateTime StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public string Status { get; set; } = string.Empty;
}

public class AdminUserDetailDto : AdminUserListItemDto
{
    public string? Phone { get; set; }
    public string? Notes { get; set; }
    public string? LockReason { get; set; }
    public string? LockedAt { get; set; }
    public UserLearningSummaryDto LearningSummary { get; set; } = new();

    // Wallet transaction history
    public List<AdminWalletTransactionDto> WalletTransactions { get; set; } = new();

    // Role-specific operational details
    public List<AdminUserSubscriptionHistoryDto> SubscriptionHistory { get; set; } = new();
    public List<AdminUserClassSummaryDto> RelatedClasses { get; set; } = new();
    public List<AdminUserPackageSummaryDto> TeachingPackages { get; set; } = new();
    public List<AdminUserTicketSummaryDto> SupportTickets { get; set; } = new();
}
