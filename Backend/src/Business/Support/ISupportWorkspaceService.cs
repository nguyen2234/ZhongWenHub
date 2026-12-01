namespace ZhongWenHub.Business.Support;

public sealed record SupportUserLookupItemDto(
    Guid Id,
    string FullName,
    string Email,
    IReadOnlyList<string> Roles,
    string AccountStatus,
    string SubscriptionPlan,
    int? SelectedHskLevel,
    int XpTotal,
    int StreakDays
);

public sealed record SupportUserClassSummaryDto(
    Guid ClassId,
    string ClassName,
    string ClassCode,
    string Status
);

public sealed record SupportUserTicketSummaryDto(
    Guid Id,
    string TicketCode,
    string Subject,
    string Category,
    string Priority,
    string Status,
    DateTime CreatedAt
);

public sealed record SupportUserLookupDetailDto(
    Guid Id,
    string FullName,
    string Email,
    IReadOnlyList<string> Roles,
    string AccountStatus,
    string SubscriptionPlan,
    int? SelectedHskLevel,
    int XpTotal,
    int StreakDays,
    int CompletedLessonsCount,
    IReadOnlyList<SupportUserClassSummaryDto> Classes,
    IReadOnlyList<SupportUserTicketSummaryDto> SupportHistory
);

public sealed record SupportKnowledgeArticleDto(
    Guid Id,
    string Title,
    string Slug,
    string Category,
    string Summary,
    string Content,
    IReadOnlyList<string> Tags,
    bool IsPublished,
    string AuthorName,
    int ViewCount,
    DateTime CreatedAt,
    DateTime? UpdatedAt
);

public sealed record UpsertKnowledgeArticleDto(
    string Title,
    string Category,
    string Summary,
    string Content,
    IReadOnlyList<string>? Tags = null,
    bool IsPublished = false
);

public sealed record SupportResponseTemplateDto(
    Guid Id,
    string Title,
    string Category,
    string? Shortcut,
    string Content,
    bool IsActive,
    string CreatedByName,
    DateTime CreatedAt,
    DateTime? UpdatedAt
);

public sealed record UpsertResponseTemplateDto(
    string Title,
    string Category,
    string? Shortcut,
    string Content,
    bool IsActive = true
);

public sealed record SupportAiAssistResponseDto(
    bool Available,
    string StatusCode,
    string? ErrorMessage,
    string Summary,
    string SuggestedCategory,
    string SuggestedPriority,
    string SuggestedActionPlan,
    string DraftReply,
    IReadOnlyList<string> SuggestedArticleTitles,
    string? Model,
    string? Provider,
    bool IsMock
);

public interface ISupportWorkspaceService
{
    Task<IReadOnlyList<SupportUserLookupItemDto>> SearchUsersAsync(Guid actorId, string actorName, string? search, CancellationToken cancellationToken = default);
    Task<SupportUserLookupDetailDto> GetUserDetailAsync(Guid actorId, string actorName, Guid targetUserId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<SupportKnowledgeArticleDto>> GetKnowledgeArticlesAsync(string? category, string? search, bool includeUnpublished, CancellationToken cancellationToken = default);
    Task<SupportKnowledgeArticleDto> UpsertKnowledgeArticleAsync(Guid? articleId, Guid actorId, string actorName, bool canPublish, UpsertKnowledgeArticleDto dto, CancellationToken cancellationToken = default);
    Task<SupportKnowledgeArticleDto> SetArticlePublishedAsync(Guid articleId, Guid actorId, string actorName, bool isPublished, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<SupportResponseTemplateDto>> GetResponseTemplatesAsync(string? category, string? search, bool includeInactive, CancellationToken cancellationToken = default);
    Task<SupportResponseTemplateDto> UpsertResponseTemplateAsync(Guid? templateId, Guid actorId, string actorName, UpsertResponseTemplateDto dto, CancellationToken cancellationToken = default);

    Task<SupportAiAssistResponseDto> GenerateTicketAssistanceAsync(Guid ticketId, Guid actorId, CancellationToken cancellationToken = default);
}
