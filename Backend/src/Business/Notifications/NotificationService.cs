using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Notifications;

public sealed class NotificationService : INotificationService
{
    private readonly ApplicationDbContext _dbContext;

    public NotificationService(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<NotificationFeedDto> GetMyNotificationsAsync(
        Guid userId,
        bool unreadOnly = false,
        int limit = 30,
        CancellationToken cancellationToken = default)
    {
        var boundedLimit = Math.Clamp(limit, 1, 100);
        var baseQuery = _dbContext.UserNotifications
            .AsNoTracking()
            .Where(n => n.UserId == userId);

        var unreadCount = await baseQuery.CountAsync(n => !n.IsRead, cancellationToken);

        if (unreadOnly)
        {
            baseQuery = baseQuery.Where(n => !n.IsRead);
        }

        var items = await baseQuery
            .OrderByDescending(n => n.CreatedAt)
            .ThenByDescending(n => n.Id)
            .Take(boundedLimit)
            .Select(n => new UserNotificationDto(
                n.Id,
                n.Title,
                n.Message,
                n.Type,
                n.LinkUrl,
                n.IsRead,
                n.ReadAt,
                n.CreatedAt))
            .ToListAsync(cancellationToken);

        return new NotificationFeedDto(items, unreadCount);
    }

    public async Task<bool> MarkAsReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken = default)
    {
        var notification = await _dbContext.UserNotifications
            .FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == userId, cancellationToken);

        if (notification == null)
        {
            return false;
        }

        if (!notification.IsRead)
        {
            var now = DateTime.UtcNow;
            notification.IsRead = true;
            notification.ReadAt = now;
            notification.UpdatedAt = now;
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        return true;
    }

    public async Task<int> MarkAllAsReadAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var unread = await _dbContext.UserNotifications
            .Where(n => n.UserId == userId && !n.IsRead)
            .ToListAsync(cancellationToken);

        foreach (var item in unread)
        {
            item.IsRead = true;
            item.ReadAt = now;
            item.UpdatedAt = now;
        }

        if (unread.Count > 0)
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        return unread.Count;
    }

    public async Task<UserNotificationDto> CreateNotificationAsync(
        Guid userId,
        string title,
        string message,
        string type = "INFO",
        string? linkUrl = null,
        CancellationToken cancellationToken = default)
    {
        var normalizedType = (type?.Trim().ToUpperInvariant()) switch
        {
            "SUCCESS" => "SUCCESS",
            "WARNING" => "WARNING",
            "SYSTEM" => "SYSTEM",
            _ => "INFO"
        };

        var entity = new UserNotification
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Title = title.Trim(),
            Message = message.Trim(),
            Type = normalizedType,
            LinkUrl = string.IsNullOrWhiteSpace(linkUrl) ? null : linkUrl.Trim(),
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.UserNotifications.Add(entity);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return new UserNotificationDto(
            entity.Id,
            entity.Title,
            entity.Message,
            entity.Type,
            entity.LinkUrl,
            entity.IsRead,
            entity.ReadAt,
            entity.CreatedAt);
    }

    public async Task CreateNotificationsForRoleAsync(
        string roleName,
        string title,
        string message,
        string type = "INFO",
        string? linkUrl = null,
        CancellationToken cancellationToken = default)
    {
        var normalizedRole = roleName.Trim().ToUpperInvariant();
        var roleId = await _dbContext.Roles
            .AsNoTracking()
            .Where(r => r.NormalizedName == normalizedRole)
            .Select(r => (Guid?)r.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (!roleId.HasValue) return;

        var userIds = await _dbContext.UserRoles
            .AsNoTracking()
            .Where(ur => ur.RoleId == roleId.Value)
            .Select(ur => ur.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

        if (userIds.Count == 0) return;

        var now = DateTime.UtcNow;
        foreach (var uid in userIds)
        {
            _dbContext.UserNotifications.Add(new UserNotification
            {
                Id = Guid.NewGuid(),
                UserId = uid,
                Title = title.Trim(),
                Message = message.Trim(),
                Type = type,
                LinkUrl = string.IsNullOrWhiteSpace(linkUrl) ? null : linkUrl.Trim(),
                IsRead = false,
                CreatedAt = now
            });
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<UserNotificationDto> CreateIdempotentNotificationAsync(
        Guid userId,
        string eventKey,
        string title,
        string message,
        string type = "INFO",
        string? linkUrl = null,
        CancellationToken cancellationToken = default)
    {
        var normalizedKey = string.IsNullOrWhiteSpace(eventKey) ? null : eventKey.Trim();
        if (normalizedKey != null)
        {
            var existing = await _dbContext.UserNotifications
                .AsNoTracking()
                .FirstOrDefaultAsync(n => n.UserId == userId && n.EventKey == normalizedKey, cancellationToken);
            if (existing != null)
            {
                return new UserNotificationDto(
                    existing.Id,
                    existing.Title,
                    existing.Message,
                    existing.Type,
                    existing.LinkUrl,
                    existing.IsRead,
                    existing.ReadAt,
                    existing.CreatedAt);
            }
        }

        var normalizedType = (type?.Trim().ToUpperInvariant()) switch
        {
            "SUCCESS" => "SUCCESS",
            "WARNING" => "WARNING",
            "SYSTEM" => "SYSTEM",
            _ => "INFO"
        };

        var entity = new UserNotification
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            EventKey = normalizedKey,
            Title = title.Trim(),
            Message = message.Trim(),
            Type = normalizedType,
            LinkUrl = string.IsNullOrWhiteSpace(linkUrl) ? null : linkUrl.Trim(),
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.UserNotifications.Add(entity);
        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException) when (normalizedKey != null)
        {
            _dbContext.Entry(entity).State = EntityState.Detached;
            var existing = await _dbContext.UserNotifications
                .AsNoTracking()
                .FirstOrDefaultAsync(n => n.UserId == userId && n.EventKey == normalizedKey, cancellationToken);
            if (existing != null)
            {
                return new UserNotificationDto(
                    existing.Id,
                    existing.Title,
                    existing.Message,
                    existing.Type,
                    existing.LinkUrl,
                    existing.IsRead,
                    existing.ReadAt,
                    existing.CreatedAt);
            }
            throw;
        }

        return new UserNotificationDto(
            entity.Id,
            entity.Title,
            entity.Message,
            entity.Type,
            entity.LinkUrl,
            entity.IsRead,
            entity.ReadAt,
            entity.CreatedAt);
    }

    public async Task CreateIdempotentNotificationsForRoleAsync(
        string roleName,
        string eventKey,
        string title,
        string message,
        string type = "INFO",
        string? linkUrl = null,
        CancellationToken cancellationToken = default)
    {
        var normalizedRole = roleName.Trim().ToUpperInvariant();
        var roleId = await _dbContext.Roles
            .AsNoTracking()
            .Where(r => r.NormalizedName == normalizedRole)
            .Select(r => (Guid?)r.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (!roleId.HasValue) return;

        var userIds = await _dbContext.UserRoles
            .AsNoTracking()
            .Where(ur => ur.RoleId == roleId.Value)
            .Select(ur => ur.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

        foreach (var uid in userIds)
        {
            await CreateIdempotentNotificationAsync(uid, eventKey, title, message, type, linkUrl, cancellationToken);
        }
    }
}
