namespace ZhongWenHub.Business.Notifications;

public sealed record UserNotificationDto(
    Guid Id,
    string Title,
    string Message,
    string Type,
    string? LinkUrl,
    bool IsRead,
    DateTime? ReadAt,
    DateTime CreatedAt
);

public sealed record NotificationFeedDto(
    IReadOnlyList<UserNotificationDto> Items,
    int UnreadCount
);

public interface INotificationService
{
    Task<NotificationFeedDto> GetMyNotificationsAsync(Guid userId, bool unreadOnly = false, int limit = 30, CancellationToken cancellationToken = default);
    Task<bool> MarkAsReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken = default);
    Task<int> MarkAllAsReadAsync(Guid userId, CancellationToken cancellationToken = default);
    Task<UserNotificationDto> CreateNotificationAsync(Guid userId, string title, string message, string type = "INFO", string? linkUrl = null, CancellationToken cancellationToken = default);
    Task CreateNotificationsForRoleAsync(string roleName, string title, string message, string type = "INFO", string? linkUrl = null, CancellationToken cancellationToken = default);
}
