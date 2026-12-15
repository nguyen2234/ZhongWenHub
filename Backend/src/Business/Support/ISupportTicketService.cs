namespace ZhongWenHub.Business.Support;

public sealed record TicketNoteDto(
    string Id,
    string Author,
    string Content,
    DateTime CreatedAt,
    bool IsInternal,
    string AuthorRole = "SUPPORT",
    string? ClientMessageId = null
);

public sealed record TicketActivityDto(
    string Id,
    string ActorName,
    string ActorRole,
    string Action,
    DateTime Timestamp
);

public sealed record TicketAttachmentDto(
    string Id,
    string FileName,
    string ContentType,
    long SizeBytes,
    string UploadedByName,
    string UploadedByRole,
    DateTime UploadedAt
);

public sealed record SupportTicketDto(
    Guid Id,
    string TicketCode,
    Guid StudentId,
    string StudentName,
    string StudentEmail,
    string Subject,
    string Description,
    string Category,
    string Priority,
    string Status,
    Guid? AssigneeId,
    string AssigneeName,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    DateTime SlaDeadline,
    bool IsOverdue,
    string? ContentIssueId,
    List<TicketNoteDto> Notes,
    List<TicketActivityDto> History,
    string RequesterRole = "STUDENT",
    DateTime? FirstResponseDeadline = null,
    DateTime? FirstRespondedAt = null,
    DateTime? ResolvedAt = null,
    DateTime? ClosedAt = null,
    DateTime? ReopenedAt = null,
    int ReopenCount = 0,
    string? EscalatedToRole = null,
    string? EscalatedByName = null,
    string? EscalationReason = null,
    DateTime? EscalatedAt = null,
    int? CustomerRating = null,
    string? CustomerFeedback = null,
    List<TicketAttachmentDto>? Attachments = null,
    bool IsDueSoon = false,
    bool NeedsStaffReply = false
);

public sealed record CreateSupportTicketDto(
    string Subject,
    string Description,
    string Category = "OTHER",
    string Priority = "MEDIUM"
);

public sealed record UpdateTicketStatusDto(
    string Status,
    string? Note = null
);

public sealed record AddTicketNoteDto(
    string Content,
    bool IsInternal = true,
    string? ClientMessageId = null
);

public sealed record AssignTicketDto(
    Guid? AssigneeId,
    string AssigneeName
);

public sealed record EscalateTicketDto(
    string TargetRole,
    string Reason,
    string? ContentIssueId = null
);

public sealed record CustomerResolutionResponseDto(
    string Action, // CONFIRM | REOPEN
    int? Rating = null,
    string? Feedback = null,
    string? ReopenReason = null
);

public sealed record SupportTicketQueryDto(
    string? Status = null,
    string? Priority = null,
    string? Category = null,
    string? RequesterRole = null,
    Guid? AssigneeId = null,
    bool UnassignedOnly = false,
    bool AssignedToMe = false,
    bool EscalatedOnly = false,
    bool OverdueOnly = false,
    bool DueSoonOnly = false,
    DateTime? FromDate = null,
    DateTime? ToDate = null,
    string? Search = null,
    string SortBy = "createdAt",
    string SortDir = "desc",
    int Page = 1,
    int PageSize = 20
);

public sealed record PagedSupportTicketsDto(
    IReadOnlyList<SupportTicketDto> Items,
    int TotalCount,
    int Page,
    int PageSize
);

public sealed record SupportMetricsDto(
    int Total,
    int NewCount,
    int InProgress,
    int Resolved,
    int Urgent,
    int SlaOverdue,
    int UnassignedCount = 0,
    int EscalatedCount = 0,
    int DueSoonCount = 0,
    double AvgFirstResponseHours = 0,
    double AvgResolutionHours = 0,
    double ReopenRatePercent = 0,
    double SatisfactionRatePercent = 0
);

public sealed record SupportInboxThreadDto(
    Guid TicketId,
    string TicketCode,
    string Subject,
    string StudentName,
    string RequesterRole,
    string Category,
    string Priority,
    string Status,
    Guid? AssigneeId,
    string AssigneeName,
    bool NeedsStaffReply,
    bool IsOverdue,
    int PublicMessageCount,
    string LastMessagePreview,
    string LastMessageAuthor,
    DateTime LastActivityAt
);

public sealed record SupportBreakdownItemDto(
    string Key,
    int Count
);

public sealed record SupportDailyTrendItemDto(
    string Date,
    int CreatedCount,
    int ResolvedCount
);

public sealed record SupportAnalyticsDto(
    string Scope,
    int TotalTickets,
    int NewCount,
    int UnassignedCount,
    int InProgressCount,
    int WaitingCustomerCount,
    int EscalatedCount,
    int ResolvedCount,
    int ClosedCount,
    int ReopenedCount,
    int OverdueCount,
    int DueSoonCount,
    double AvgFirstResponseHours,
    double AvgResolutionHours,
    double ReopenRatePercent,
    double SatisfactionRatePercent,
    int RatedCount,
    IReadOnlyList<SupportBreakdownItemDto> ByCategory,
    IReadOnlyList<SupportBreakdownItemDto> ByStatus,
    IReadOnlyList<SupportBreakdownItemDto> ByPriority,
    IReadOnlyList<SupportDailyTrendItemDto> DailyTrend
);

public sealed record SupportAttachmentFileResult(
    byte[] Content,
    string FileName,
    string ContentType
);

public interface ISupportTicketService
{
    Task<SupportTicketDto> CreateTicketAsync(Guid userId, CreateSupportTicketDto dto, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<SupportTicketDto>> GetMyTicketsAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<SupportTicketDto>> GetAllTicketsAsync(string? status = null, string? priority = null, string? category = null, string? search = null, CancellationToken cancellationToken = default);
    Task<PagedSupportTicketsDto> QueryTicketsAsync(SupportTicketQueryDto query, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> GetTicketByIdAsync(Guid ticketId, Guid currentUserId, bool isSupportStaff, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> UpdateStatusAsync(Guid ticketId, string actorName, UpdateTicketStatusDto dto, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> AddNoteAsync(Guid ticketId, string actorName, string actorRole, AddTicketNoteDto dto, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> ReplyAsOwnerAsync(Guid ticketId, Guid ownerUserId, string actorName, string actorRole, AddTicketNoteDto dto, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> AssignTicketAsync(Guid ticketId, string actorName, AssignTicketDto dto, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> ClaimTicketAsync(Guid ticketId, Guid staffUserId, string staffName, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> EscalateTicketAsync(Guid ticketId, Guid actorId, string actorName, EscalateTicketDto dto, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> RespondToResolutionAsync(Guid ticketId, Guid ownerUserId, string actorName, string actorRole, CustomerResolutionResponseDto dto, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> AddAttachmentAsync(Guid ticketId, Guid actorUserId, bool isSupportStaff, string actorName, string actorRole, string fileName, string contentType, byte[] content, CancellationToken cancellationToken = default);
    Task<SupportAttachmentFileResult> GetAttachmentAsync(Guid ticketId, string attachmentId, Guid actorUserId, string actorName, bool isSupportStaff, CancellationToken cancellationToken = default, string? actorRole = null);
    Task<SupportMetricsDto> GetMetricsAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<SupportInboxThreadDto>> GetInboxThreadsAsync(Guid currentUserId, string? filter = null, string? search = null, CancellationToken cancellationToken = default);
    Task<SupportAnalyticsDto> GetAnalyticsAsync(Guid currentUserId, bool isAdmin, DateTime? fromDate = null, DateTime? toDate = null, string scope = "all", CancellationToken cancellationToken = default);
    Task<IReadOnlyList<SupportTicketDto>> GetEscalatedTicketsForRoleAsync(string targetRole, string? status = null, string? priority = null, string? search = null, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> ClaimEscalatedTicketAsync(Guid ticketId, string targetRole, Guid actorId, string actorName, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> ResolveEscalatedTicketAsync(Guid ticketId, string targetRole, Guid actorId, string actorName, string resolutionNotes, string feedbackToSupport, CancellationToken cancellationToken = default);
    Task<SupportTicketDto> UpdateEscalatedTicketStatusAsync(Guid ticketId, string targetRole, Guid actorId, string actorName, string newStatus, string? reason = null, CancellationToken cancellationToken = default);
}

public sealed record ContentIssueActionDto(
    string? ResolutionNotes = null,
    string? FeedbackToSupport = null,
    string? Reason = null
);
