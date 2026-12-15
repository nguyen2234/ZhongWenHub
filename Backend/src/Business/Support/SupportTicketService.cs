using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Support;

public sealed class SupportTicketService : ISupportTicketService
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private static readonly HashSet<string> ValidCategories = new(StringComparer.OrdinalIgnoreCase)
    {
        "CONTENT", "TECHNICAL", "ACCOUNT", "BILLING", "OTHER",
        "HSK_CURRICULUM", "HOMEWORK", "CLASSES", "AI"
    };

    private static readonly HashSet<string> ValidPriorities = new(StringComparer.OrdinalIgnoreCase)
    {
        "URGENT", "HIGH", "MEDIUM", "NORMAL", "LOW"
    };

    private static readonly HashSet<string> ValidStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "NEW", "OPEN", "IN_PROGRESS", "WAITING_STUDENT", "WAITING_CUSTOMER", "ESCALATED", "RESOLVED", "CLOSED", "REOPENED"
    };

    private static readonly Dictionary<string, HashSet<string>> AllowedTransitions = new(StringComparer.OrdinalIgnoreCase)
    {
        ["NEW"] = new(StringComparer.OrdinalIgnoreCase) { "IN_PROGRESS", "WAITING_STUDENT", "ESCALATED", "RESOLVED", "CLOSED" },
        ["REOPENED"] = new(StringComparer.OrdinalIgnoreCase) { "IN_PROGRESS", "WAITING_STUDENT", "ESCALATED", "RESOLVED", "CLOSED" },
        ["IN_PROGRESS"] = new(StringComparer.OrdinalIgnoreCase) { "WAITING_STUDENT", "ESCALATED", "RESOLVED", "CLOSED" },
        ["WAITING_STUDENT"] = new(StringComparer.OrdinalIgnoreCase) { "IN_PROGRESS", "ESCALATED", "RESOLVED", "CLOSED" },
        ["ESCALATED"] = new(StringComparer.OrdinalIgnoreCase) { "IN_PROGRESS", "WAITING_STUDENT", "RESOLVED", "CLOSED" },
        ["RESOLVED"] = new(StringComparer.OrdinalIgnoreCase) { "CLOSED", "REOPENED" },
        ["CLOSED"] = new(StringComparer.OrdinalIgnoreCase) { "REOPENED" },
    };

    private static readonly HashSet<string> ValidEscalationRoles = new(StringComparer.OrdinalIgnoreCase)
    {
        RoleConstants.Admin, RoleConstants.ContentManager, RoleConstants.Teacher
    };

    private static readonly Dictionary<string, string> AllowedAttachmentExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = "image/png",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".webp"] = "image/webp",
        [".pdf"] = "application/pdf",
        [".txt"] = "text/plain"
    };

    private const long MaxAttachmentBytes = 5 * 1024 * 1024;

    private readonly ApplicationDbContext _dbContext;
    private readonly INotificationService _notificationService;
    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> TicketLocks = new();

    public SupportTicketService(ApplicationDbContext dbContext, INotificationService notificationService)
    {
        _dbContext = dbContext;
        _notificationService = notificationService;
    }

    private static string NormalizeStatus(string? status)
    {
        var s = (status ?? string.Empty).Trim().ToUpperInvariant();
        return s switch
        {
            "OPEN" => "NEW",
            "WAITING_CUSTOMER" => "WAITING_STUDENT",
            _ => s
        };
    }

    private static string NormalizePriority(string? priority)
    {
        var p = (priority ?? string.Empty).Trim().ToUpperInvariant();
        return p == "NORMAL" ? "MEDIUM" : p;
    }

    private static (int FirstResponseHours, int ResolutionHours) GetSlaHours(string priority) => priority switch
    {
        "URGENT" => (1, 4),
        "HIGH" => (2, 8),
        "MEDIUM" => (6, 24),
        _ => (12, 48)
    };

    private async Task<string> ResolveUserPrimaryRoleAsync(Guid userId, CancellationToken cancellationToken)
    {
        var roleNames = await (
            from ur in _dbContext.UserRoles.AsNoTracking()
            join r in _dbContext.Roles.AsNoTracking() on ur.RoleId equals r.Id
            where ur.UserId == userId
            select r.Name
        ).ToListAsync(cancellationToken);

        if (roleNames.Any(r => string.Equals(r, RoleConstants.Admin, StringComparison.OrdinalIgnoreCase))) return RoleConstants.Admin;
        if (roleNames.Any(r => string.Equals(r, RoleConstants.Teacher, StringComparison.OrdinalIgnoreCase))) return RoleConstants.Teacher;
        if (roleNames.Any(r => string.Equals(r, RoleConstants.ContentManager, StringComparison.OrdinalIgnoreCase))) return RoleConstants.ContentManager;

        return RoleConstants.Student;
    }

    public async Task<SupportTicketDto> CreateTicketAsync(
        Guid userId,
        CreateSupportTicketDto dto,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Subject) || dto.Subject.Trim().Length > 250)
        {
            throw new ArgumentException("Tiêu đề báo cáo không hợp lệ (1-250 ký tự).", nameof(dto.Subject));
        }

        if (string.IsNullOrWhiteSpace(dto.Description) || dto.Description.Trim().Length > 4000)
        {
            throw new ArgumentException("Nội dung chi tiết không hợp lệ (1-4000 ký tự).", nameof(dto.Description));
        }

        var category = ValidCategories.Contains(dto.Category) ? dto.Category.Trim().ToUpperInvariant() : "OTHER";
        var priority = ValidPriorities.Contains(dto.Priority) ? NormalizePriority(dto.Priority) : "MEDIUM";

        var user = await _dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            ?? throw new KeyNotFoundException("Không thấy tài khoản người dùng.");

        var requesterRole = await ResolveUserPrimaryRoleAsync(userId, cancellationToken);
        var now = DateTime.UtcNow;
        var (firstResponseHours, resolutionHours) = GetSlaHours(priority);

        var history = new List<TicketActivityDto>
        {
            new(
                Id: $"hist-{Guid.NewGuid():N}"[..12],
                ActorName: user.DisplayName ?? user.UserName ?? "Người dùng",
                ActorRole: requesterRole,
                Action: "Gửi yêu cầu hỗ trợ mới.",
                Timestamp: now)
        };

        var ticket = new SupportTicket
        {
            Id = Guid.NewGuid(),
            TicketCode = $"TICK-{now:yyMMdd}-{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}",
            StudentId = userId,
            StudentName = user.DisplayName ?? user.UserName ?? "Người dùng",
            StudentEmail = user.Email ?? string.Empty,
            RequesterRole = requesterRole,
            Subject = dto.Subject.Trim(),
            Description = dto.Description.Trim(),
            Category = category,
            Priority = priority,
            Status = "NEW",
            AssigneeName = "Chưa phân công",
            FirstResponseDeadline = now.AddHours(firstResponseHours),
            SlaDeadline = now.AddHours(resolutionHours),
            LastCustomerMessageAt = now,
            AttachmentsJson = "[]",
            NotesJson = "[]",
            HistoryJson = JsonSerializer.Serialize(history, JsonOptions),
            CreatedAt = now,
            UpdatedAt = now
        };

        _dbContext.SupportTickets.Add(ticket);
        await _dbContext.SaveChangesAsync(cancellationToken);

        await _notificationService.CreateNotificationAsync(
            userId,
            "Đã tiếp nhận yêu cầu hỗ trợ",
            $"Yêu cầu [{ticket.TicketCode}] \"{ticket.Subject}\" đã được ghi nhận.",
            "INFO",
            requesterRole switch
            {
                RoleConstants.Teacher => "/management/teacher/support",
                RoleConstants.Admin => "/management/admin/support-requests",
                _ => "/support"
            },
            cancellationToken);

        await _notificationService.CreateNotificationsForRoleAsync(
            RoleConstants.Admin,
            "Yêu cầu hỗ trợ mới",
            $"[{ticket.TicketCode}] {ticket.Subject} (từ {ticket.StudentName})",
            "INFO",
            "/management/support/tickets",
            cancellationToken);

        return MapToDto(ticket);
    }

    public async Task<IReadOnlyList<SupportTicketDto>> GetMyTicketsAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var items = await _dbContext.SupportTickets
            .AsNoTracking()
            .Where(t => t.StudentId == userId)
            .OrderByDescending(t => t.CreatedAt)
            .ToListAsync(cancellationToken);

        return items.Select(MapOwnerVisibleDto).ToList();
    }

    public async Task<IReadOnlyList<SupportTicketDto>> GetAllTicketsAsync(
        string? status = null,
        string? priority = null,
        string? category = null,
        string? search = null,
        CancellationToken cancellationToken = default)
    {
        var query = ApplyTicketFilters(
            _dbContext.SupportTickets.AsNoTracking().AsQueryable(),
            new SupportTicketQueryDto(Status: status, Priority: priority, Category: category, Search: search),
            Guid.Empty);

        var items = await query
            .OrderByDescending(t => t.CreatedAt)
            .Take(200)
            .ToListAsync(cancellationToken);

        return items.Select(MapToDto).ToList();
    }

    public async Task<PagedSupportTicketsDto> QueryTicketsAsync(
        SupportTicketQueryDto queryDto,
        Guid currentUserId,
        CancellationToken cancellationToken = default)
    {
        var page = Math.Max(1, queryDto.Page);
        var pageSize = Math.Clamp(queryDto.PageSize, 1, 100);

        var query = ApplyTicketFilters(_dbContext.SupportTickets.AsNoTracking().AsQueryable(), queryDto, currentUserId);

        query = (queryDto.SortBy?.ToLowerInvariant(), queryDto.SortDir?.ToLowerInvariant()) switch
        {
            ("sladeadline", "asc") => query.OrderBy(t => t.SlaDeadline),
            ("sladeadline", _) => query.OrderByDescending(t => t.SlaDeadline),
            ("updatedat", "asc") => query.OrderBy(t => t.UpdatedAt ?? t.CreatedAt),
            ("updatedat", _) => query.OrderByDescending(t => t.UpdatedAt ?? t.CreatedAt),
            ("priority", "asc") => query.OrderBy(t => t.Priority),
            ("priority", _) => query.OrderByDescending(t => t.Priority),
            ("createdat", "asc") => query.OrderBy(t => t.CreatedAt),
            _ => query.OrderByDescending(t => t.CreatedAt),
        };

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedSupportTicketsDto(
            Items: items.Select(MapToDto).ToList(),
            TotalCount: totalCount,
            Page: page,
            PageSize: pageSize);
    }

    private static IQueryable<SupportTicket> ApplyTicketFilters(
        IQueryable<SupportTicket> query,
        SupportTicketQueryDto dto,
        Guid currentUserId)
    {
        var now = DateTime.UtcNow;
        var dueSoonCutoff = now.AddHours(2);

        if (!string.IsNullOrWhiteSpace(dto.Status) && !string.Equals(dto.Status, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var normalizedStatus = NormalizeStatus(dto.Status);
            query = query.Where(t => t.Status == normalizedStatus);
        }

        if (!string.IsNullOrWhiteSpace(dto.Priority) && !string.Equals(dto.Priority, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var normalizedPriority = NormalizePriority(dto.Priority);
            query = query.Where(t => t.Priority == normalizedPriority);
        }

        if (!string.IsNullOrWhiteSpace(dto.Category) && !string.Equals(dto.Category, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var normalizedCategory = dto.Category.Trim().ToUpperInvariant();
            query = query.Where(t => t.Category == normalizedCategory);
        }

        if (!string.IsNullOrWhiteSpace(dto.RequesterRole) && !string.Equals(dto.RequesterRole, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var normalizedRole = dto.RequesterRole.Trim().ToUpperInvariant();
            query = query.Where(t => t.RequesterRole == normalizedRole);
        }

        if (dto.AssigneeId.HasValue)
        {
            query = query.Where(t => t.AssigneeId == dto.AssigneeId.Value);
        }

        if (dto.UnassignedOnly)
        {
            query = query.Where(t => t.AssigneeId == null);
        }

        if (dto.AssignedToMe && currentUserId != Guid.Empty)
        {
            query = query.Where(t => t.AssigneeId == currentUserId);
        }

        if (dto.EscalatedOnly)
        {
            query = query.Where(t => t.Status == "ESCALATED" || t.EscalatedAt != null);
        }

        if (dto.OverdueOnly)
        {
            query = query.Where(t => t.SlaDeadline < now && t.Status != "RESOLVED" && t.Status != "CLOSED");
        }

        if (dto.DueSoonOnly)
        {
            query = query.Where(t => t.SlaDeadline >= now && t.SlaDeadline <= dueSoonCutoff && t.Status != "RESOLVED" && t.Status != "CLOSED");
        }

        if (dto.FromDate.HasValue)
        {
            query = query.Where(t => t.CreatedAt >= dto.FromDate.Value);
        }

        if (dto.ToDate.HasValue)
        {
            query = query.Where(t => t.CreatedAt <= dto.ToDate.Value);
        }

        if (!string.IsNullOrWhiteSpace(dto.Search))
        {
            var q = dto.Search.Trim();
            query = query.Where(t =>
                t.TicketCode.Contains(q) ||
                t.Subject.Contains(q) ||
                t.StudentName.Contains(q) ||
                t.StudentEmail.Contains(q));
        }

        return query;
    }

    public async Task<SupportTicketDto> GetTicketByIdAsync(
        Guid ticketId,
        Guid currentUserId,
        bool isSupportStaff,
        CancellationToken cancellationToken = default)
    {
        var ticket = await _dbContext.SupportTickets
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

        if (!isSupportStaff && ticket.StudentId != currentUserId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem yêu cầu hỗ trợ này.");
        }

        return isSupportStaff ? MapToDto(ticket) : MapOwnerVisibleDto(ticket);
    }

    public async Task<SupportTicketDto> UpdateStatusAsync(
        Guid ticketId,
        string actorName,
        UpdateTicketStatusDto dto,
        CancellationToken cancellationToken = default)
    {
        if (!ValidStatuses.Contains(dto.Status))
        {
            throw new ArgumentException("Trạng thái ticket không hợp lệ.", nameof(dto.Status));
        }

        var newStatus = NormalizeStatus(dto.Status);
        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            var currentStatus = NormalizeStatus(ticket.Status);
            if (!string.Equals(currentStatus, newStatus, StringComparison.OrdinalIgnoreCase))
            {
                if (!AllowedTransitions.TryGetValue(currentStatus, out var allowed) || !allowed.Contains(newStatus))
                {
                    throw new ArgumentException($"Không thể chuyển trạng thái từ '{currentStatus}' sang '{newStatus}'.", nameof(dto.Status));
                }
            }

            var now = DateTime.UtcNow;
            var notes = DeserializeList<TicketNoteDto>(ticket.NotesJson);
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);

            if (!string.IsNullOrWhiteSpace(dto.Note))
            {
                notes.Add(new TicketNoteDto($"note-{Guid.NewGuid():N}"[..12], actorName, dto.Note.Trim(), now, true));
            }

            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                "SUPPORT",
                $"Cập nhật trạng thái từ {ticket.Status} sang {newStatus}.",
                now));

            ticket.Status = newStatus;
            if (newStatus == "RESOLVED" && ticket.ResolvedAt == null)
            {
                ticket.ResolvedAt = now;
            }
            if (newStatus == "CLOSED")
            {
                ticket.ClosedAt = now;
                ticket.ResolvedAt ??= now;
            }
            if (newStatus == "REOPENED")
            {
                ticket.ReopenedAt = now;
                ticket.ReopenCount += 1;
            }

            ticket.NotesJson = JsonSerializer.Serialize(notes, JsonOptions);
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            await _dbContext.SaveChangesAsync(cancellationToken);

            await _notificationService.CreateNotificationAsync(
                ticket.StudentId,
                "Cập nhật yêu cầu hỗ trợ",
                $"Yêu cầu [{ticket.TicketCode}] đã chuyển sang trạng thái: {newStatus}.",
                newStatus == "RESOLVED" ? "SUCCESS" : "INFO",
                "/support",
                cancellationToken);

            return MapToDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> AddNoteAsync(
        Guid ticketId,
        string actorName,
        string actorRole,
        AddTicketNoteDto dto,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Content))
        {
            throw new ArgumentException("Nội dung ghi chú không được để trống.", nameof(dto.Content));
        }

        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            var now = DateTime.UtcNow;
            var notes = DeserializeList<TicketNoteDto>(ticket.NotesJson);
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);

            var trimmedClientMessageId = string.IsNullOrWhiteSpace(dto.ClientMessageId) ? null : dto.ClientMessageId.Trim();
            if (trimmedClientMessageId != null &&
                notes.Any(n => string.Equals(n.ClientMessageId, trimmedClientMessageId, StringComparison.Ordinal)))
            {
                return MapToDto(ticket);
            }

            var normalizedRole = string.IsNullOrWhiteSpace(actorRole) ? "SUPPORT" : actorRole.Trim().ToUpperInvariant();
            notes.Add(new TicketNoteDto(
                $"note-{Guid.NewGuid():N}"[..12],
                actorName,
                dto.Content.Trim(),
                now,
                dto.IsInternal,
                normalizedRole,
                trimmedClientMessageId));

            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                normalizedRole,
                dto.IsInternal ? "Thêm ghi chú nội bộ." : "Phản hồi tới người gửi.",
                now));

            if (!dto.IsInternal)
            {
                ticket.FirstRespondedAt ??= now;
                ticket.LastStaffReplyAt = now;
                if (ticket.Status == "NEW" || ticket.Status == "REOPENED")
                {
                    ticket.Status = "WAITING_STUDENT";
                }
            }

            ticket.NotesJson = JsonSerializer.Serialize(notes, JsonOptions);
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            await _dbContext.SaveChangesAsync(cancellationToken);

            if (!dto.IsInternal)
            {
                await _notificationService.CreateNotificationAsync(
                    ticket.StudentId,
                    $"Phản hồi hỗ trợ [{ticket.TicketCode}]",
                    dto.Content.Trim().Length > 100 ? dto.Content.Trim()[..100] + "..." : dto.Content.Trim(),
                    "INFO",
                    "/support",
                    cancellationToken);
            }

            return MapToDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> ReplyAsOwnerAsync(
        Guid ticketId,
        Guid ownerUserId,
        string actorName,
        string actorRole,
        AddTicketNoteDto dto,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Content))
        {
            throw new ArgumentException("Nội dung tin nhắn không được để trống.", nameof(dto.Content));
        }

        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            if (ticket.StudentId != ownerUserId)
            {
                throw new UnauthorizedAccessException("Bạn không có quyền phản hồi ticket này.");
            }

            var now = DateTime.UtcNow;
            var notes = DeserializeList<TicketNoteDto>(ticket.NotesJson);
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);

            var trimmedClientMessageId = string.IsNullOrWhiteSpace(dto.ClientMessageId) ? null : dto.ClientMessageId.Trim();
            if (trimmedClientMessageId != null &&
                notes.Any(n => string.Equals(n.ClientMessageId, trimmedClientMessageId, StringComparison.Ordinal)))
            {
                return MapOwnerVisibleDto(ticket);
            }

            var normalizedRole = string.IsNullOrWhiteSpace(actorRole) ? "TEACHER" : actorRole.Trim().ToUpperInvariant();
            notes.Add(new TicketNoteDto(
                $"note-{Guid.NewGuid():N}"[..12],
                actorName,
                dto.Content.Trim(),
                now,
                false,
                normalizedRole,
                trimmedClientMessageId));

            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                normalizedRole,
                "Người tạo ticket gửi phản hồi mới.",
                now));

            ticket.LastCustomerMessageAt = now;
            if (ticket.Status == "WAITING_STUDENT")
            {
                ticket.Status = "IN_PROGRESS";
            }

            ticket.NotesJson = JsonSerializer.Serialize(notes, JsonOptions);
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            await _dbContext.SaveChangesAsync(cancellationToken);

            var preview = dto.Content.Trim().Length > 80 ? dto.Content.Trim()[..80] + "..." : dto.Content.Trim();
            if (ticket.AssigneeId.HasValue)
            {
                await _notificationService.CreateNotificationAsync(
                    ticket.AssigneeId.Value,
                    $"Tin nhắn mới trên [{ticket.TicketCode}]",
                    $"{actorName} vừa phản hồi: {preview}",
                    "INFO",
                    "/management/support/inbox",
                    cancellationToken);
            }
            else
            {
                await _notificationService.CreateNotificationsForRoleAsync(
                    RoleConstants.Admin,
                    $"Tin nhắn mới trên [{ticket.TicketCode}]",
                    $"{actorName} vừa phản hồi: {preview}",
                    "INFO",
                    "/management/support/inbox",
                    cancellationToken);
            }

            return MapOwnerVisibleDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> AssignTicketAsync(
        Guid ticketId,
        string actorName,
        AssignTicketDto dto,
        CancellationToken cancellationToken = default)
    {
        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            var now = DateTime.UtcNow;
            var assigneeName = "Chưa phân công";
            if (dto.AssigneeId.HasValue)
            {
                var targetUser = await _dbContext.Users.AsNoTracking()
                    .FirstOrDefaultAsync(u => u.Id == dto.AssigneeId.Value, cancellationToken)
                    ?? throw new ArgumentException("Nhân viên được phân công không tồn tại.", nameof(dto.AssigneeId));

                var hasAllowedRole = await (
                    from ur in _dbContext.UserRoles.AsNoTracking()
                    join r in _dbContext.Roles.AsNoTracking() on ur.RoleId equals r.Id
                    where ur.UserId == dto.AssigneeId.Value &&
                          (r.Name == RoleConstants.Admin || r.Name == RoleConstants.Admin)
                    select r.Id
                ).AnyAsync(cancellationToken);

                if (!hasAllowedRole)
                {
                    throw new ArgumentException("Chỉ có thể phân công ticket cho nhân viên có quyền Support hoặc Admin.", nameof(dto.AssigneeId));
                }

                assigneeName = !string.IsNullOrWhiteSpace(targetUser.DisplayName)
                    ? targetUser.DisplayName.Trim()
                    : (!string.IsNullOrWhiteSpace(targetUser.Email) ? targetUser.Email.Trim() : (targetUser.UserName ?? "Support Staff"));
            }

            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);
            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                "SUPPORT",
                $"Phân công xử lý vé cho: {assigneeName}.",
                now));

            ticket.AssigneeId = dto.AssigneeId;
            ticket.AssigneeName = assigneeName;
            if (ticket.Status == "NEW" || ticket.Status == "REOPENED")
            {
                ticket.Status = "IN_PROGRESS";
            }
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            await _dbContext.SaveChangesAsync(cancellationToken);

            if (dto.AssigneeId.HasValue)
            {
                await _notificationService.CreateNotificationAsync(
                    dto.AssigneeId.Value,
                    $"Được giao yêu cầu [{ticket.TicketCode}]",
                    $"Bạn vừa được phân công xử lý yêu cầu \"{ticket.Subject}\".",
                    "INFO",
                    "/management/support/my-tickets",
                    cancellationToken);
            }

            return MapToDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> ClaimTicketAsync(
        Guid ticketId,
        Guid staffUserId,
        string staffName,
        CancellationToken cancellationToken = default)
    {
        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            if (ticket.AssigneeId.HasValue && ticket.AssigneeId.Value != staffUserId)
            {
                throw new InvalidOperationException($"Yêu cầu [{ticket.TicketCode}] đã được {ticket.AssigneeName} tiếp nhận.");
            }

            if (ticket.AssigneeId == staffUserId)
            {
                return MapToDto(ticket);
            }

            var now = DateTime.UtcNow;
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);
            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                staffName,
                "SUPPORT",
                $"{staffName} đã tiếp nhận xử lý yêu cầu.",
                now));

            var newStatus = ticket.Status is "NEW" or "REOPENED" ? "IN_PROGRESS" : ticket.Status;
            var newHistoryJson = JsonSerializer.Serialize(history, JsonOptions);

            if (_dbContext.Database.IsRelational())
            {
                var affected = await _dbContext.SupportTickets
                    .Where(t => t.Id == ticketId && t.AssigneeId == null)
                    .ExecuteUpdateAsync(s => s
                        .SetProperty(t => t.AssigneeId, staffUserId)
                        .SetProperty(t => t.AssigneeName, staffName)
                        .SetProperty(t => t.Status, newStatus)
                        .SetProperty(t => t.HistoryJson, newHistoryJson)
                        .SetProperty(t => t.UpdatedAt, now),
                        cancellationToken);

                if (affected == 0)
                {
                    var latest = await _dbContext.SupportTickets.AsNoTracking()
                        .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                        ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

                    if (latest.AssigneeId == staffUserId)
                    {
                        return MapToDto(latest);
                    }

                    throw new InvalidOperationException($"Yêu cầu [{latest.TicketCode}] đã được {latest.AssigneeName} tiếp nhận.");
                }

                var updated = await _dbContext.SupportTickets.AsNoTracking()
                    .FirstAsync(t => t.Id == ticketId, cancellationToken);
                return MapToDto(updated);
            }

            ticket.AssigneeId = staffUserId;
            ticket.AssigneeName = staffName;
            ticket.Status = newStatus;
            ticket.HistoryJson = newHistoryJson;
            ticket.UpdatedAt = now;

            await _dbContext.SaveChangesAsync(cancellationToken);
            return MapToDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> EscalateTicketAsync(
        Guid ticketId,
        Guid actorId,
        string actorName,
        EscalateTicketDto dto,
        CancellationToken cancellationToken = default)
    {
        var targetRole = (dto.TargetRole ?? string.Empty).Trim().ToUpperInvariant();
        if (!ValidEscalationRoles.Contains(targetRole))
        {
            throw new ArgumentException("Vai trò tiếp nhận chuyển cấp không hợp lệ (chỉ hỗ trợ ADMIN, CONTENT_MANAGER, TEACHER).", nameof(dto.TargetRole));
        }

        if (string.IsNullOrWhiteSpace(dto.Reason) || dto.Reason.Trim().Length > 1000)
        {
            throw new ArgumentException("Lý do chuyển cấp không hợp lệ (1-1000 ký tự).", nameof(dto.Reason));
        }

        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            var currentStatus = NormalizeStatus(ticket.Status);
            if (currentStatus is "RESOLVED" or "CLOSED")
            {
                throw new ArgumentException("Không thể chuyển cấp yêu cầu đã giải quyết hoặc đã đóng.", nameof(dto.TargetRole));
            }

            var now = DateTime.UtcNow;
            var reason = dto.Reason.Trim();
            var notes = DeserializeList<TicketNoteDto>(ticket.NotesJson);
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);

            notes.Add(new TicketNoteDto(
                $"note-{Guid.NewGuid():N}"[..12],
                actorName,
                $"[Chuyển cấp -> {targetRole}] {reason}",
                now,
                true,
                RoleConstants.Admin));

            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                RoleConstants.Admin,
                $"Chuyển cấp yêu cầu lên {targetRole}: {reason}",
                now));

            ticket.Status = "ESCALATED";
            // The previous support assignee does not own the new role's queue item.
            ticket.AssigneeId = null;
            ticket.AssigneeName = "Chưa phân công";
            ticket.EscalatedToRole = targetRole;
            ticket.EscalatedById = actorId;
            ticket.EscalatedByName = actorName;
            ticket.EscalationReason = reason;
            ticket.EscalatedAt = now;
            if (!string.IsNullOrWhiteSpace(dto.ContentIssueId))
            {
                ticket.ContentIssueId = dto.ContentIssueId.Trim();
            }
            ticket.NotesJson = JsonSerializer.Serialize(notes, JsonOptions);
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            _dbContext.SupportAuditLogs.Add(new SupportAuditLog
            {
                Id = Guid.NewGuid(),
                ActorId = actorId,
                ActorName = actorName,
                ActionType = "ESCALATION",
                TargetEntityId = ticket.Id,
                TargetUserId = ticket.StudentId,
                Details = $"[{ticket.TicketCode}] -> {targetRole}: {reason}",
                CreatedAt = now
            });

            await _dbContext.SaveChangesAsync(cancellationToken);

            var escalationLink = targetRole switch
            {
                RoleConstants.Admin => "/management/admin/support-requests",
                RoleConstants.Teacher => "/management/teacher/support",
                RoleConstants.ContentManager => "/management/content-manager/issues",
                _ => "/management/support/escalations"
            };

            await _notificationService.CreateNotificationsForRoleAsync(
                targetRole,
                $"Yêu cầu chuyển cấp [{ticket.TicketCode}]",
                $"{actorName} chuyển cấp yêu cầu \"{ticket.Subject}\": {reason}",
                "WARNING",
                escalationLink,
                cancellationToken);

            return MapToDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> RespondToResolutionAsync(
        Guid ticketId,
        Guid ownerUserId,
        string actorName,
        string actorRole,
        CustomerResolutionResponseDto dto,
        CancellationToken cancellationToken = default)
    {
        var action = (dto.Action ?? string.Empty).Trim().ToUpperInvariant();
        if (action is not ("CONFIRM" or "REOPEN"))
        {
            throw new ArgumentException("Hành động không hợp lệ (chỉ hỗ trợ CONFIRM hoặc REOPEN).", nameof(dto.Action));
        }

        if (dto.Rating.HasValue && (dto.Rating.Value < 1 || dto.Rating.Value > 5))
        {
            throw new ArgumentException("Đánh giá phải từ 1 đến 5 sao.", nameof(dto.Rating));
        }

        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            if (ticket.StudentId != ownerUserId)
            {
                throw new UnauthorizedAccessException("Bạn không có quyền thao tác trên yêu cầu này.");
            }

            var now = DateTime.UtcNow;
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);
            var notes = DeserializeList<TicketNoteDto>(ticket.NotesJson);

            if (action == "CONFIRM")
            {
                if (ticket.Status is not ("RESOLVED" or "CLOSED"))
                {
                    throw new ArgumentException("Chỉ có thể xác nhận khi yêu cầu đã ở trạng thái RESOLVED.");
                }

                ticket.Status = "CLOSED";
                ticket.ClosedAt = now;
                ticket.CustomerRating = dto.Rating;
                ticket.CustomerFeedback = string.IsNullOrWhiteSpace(dto.Feedback) ? null : dto.Feedback.Trim();
                history.Add(new TicketActivityDto(
                    $"hist-{Guid.NewGuid():N}"[..12],
                    actorName,
                    actorRole,
                    $"Người gửi xác nhận đã giải quyết{(dto.Rating.HasValue ? $" ({dto.Rating}/5 sao)" : string.Empty)}.",
                    now));
            }
            else
            {
                if (ticket.Status is not ("RESOLVED" or "CLOSED"))
                {
                    throw new ArgumentException("Chỉ có thể mở lại yêu cầu đang RESOLVED hoặc CLOSED.");
                }

                var reopenReason = string.IsNullOrWhiteSpace(dto.ReopenReason)
                    ? "Người gửi yêu cầu kiểm tra và mở lại."
                    : dto.ReopenReason.Trim();

                ticket.Status = "REOPENED";
                ticket.ReopenedAt = now;
                ticket.ReopenCount += 1;
                ticket.LastCustomerMessageAt = now;
                notes.Add(new TicketNoteDto(
                    $"note-{Guid.NewGuid():N}"[..12],
                    actorName,
                    $"[Mở lại yêu cầu] {reopenReason}",
                    now,
                    false,
                    actorRole));
                history.Add(new TicketActivityDto(
                    $"hist-{Guid.NewGuid():N}"[..12],
                    actorName,
                    actorRole,
                    $"Người gửi mở lại yêu cầu: {reopenReason}",
                    now));
            }

            ticket.NotesJson = JsonSerializer.Serialize(notes, JsonOptions);
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            await _dbContext.SaveChangesAsync(cancellationToken);

            if (action == "REOPEN")
            {
                if (ticket.AssigneeId.HasValue)
                {
                    await _notificationService.CreateNotificationAsync(
                        ticket.AssigneeId.Value,
                        $"Yêu cầu [{ticket.TicketCode}] được mở lại",
                        $"{actorName} đã mở lại yêu cầu \"{ticket.Subject}\".",
                        "WARNING",
                        "/management/support/my-tickets",
                        cancellationToken);
                }
                else
                {
                    await _notificationService.CreateNotificationsForRoleAsync(
                        RoleConstants.Admin,
                        $"Yêu cầu [{ticket.TicketCode}] được mở lại",
                        $"{actorName} đã mở lại yêu cầu \"{ticket.Subject}\".",
                        "WARNING",
                        "/management/support/tickets",
                        cancellationToken);
                }
            }

            return MapOwnerVisibleDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> AddAttachmentAsync(
        Guid ticketId,
        Guid actorUserId,
        bool isSupportStaff,
        string actorName,
        string actorRole,
        string fileName,
        string contentType,
        byte[] content,
        CancellationToken cancellationToken = default)
    {
        if (content == null || content.Length == 0)
        {
            throw new ArgumentException("Tệp đính kèm không được rỗng.");
        }
        if (content.Length > MaxAttachmentBytes)
        {
            throw new ArgumentException("Kích thước tệp đính kèm tối đa là 5 MB.");
        }

        var safeName = Path.GetFileName(fileName ?? string.Empty).Trim();
        var ext = Path.GetExtension(safeName);
        if (string.IsNullOrWhiteSpace(safeName) || !AllowedAttachmentExtensions.TryGetValue(ext, out var canonicalMime))
        {
            throw new ArgumentException("Định dạng tệp không được hỗ trợ (chỉ chấp nhận PNG, JPG, WEBP, PDF, TXT).");
        }

        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            if (!isSupportStaff && ticket.StudentId != actorUserId)
            {
                throw new UnauthorizedAccessException("Bạn không có quyền tải tệp lên yêu cầu này.");
            }

            var attId = $"att-{Guid.NewGuid():N}"[..16];
            var dir = Path.Combine(AppContext.BaseDirectory, "App_Data", "support-attachments", ticketId.ToString("N"));
            Directory.CreateDirectory(dir);
            var diskPath = Path.Combine(dir, $"{attId}{ext.ToLowerInvariant()}");
            await File.WriteAllBytesAsync(diskPath, content, cancellationToken);

            var now = DateTime.UtcNow;
            var attachments = DeserializeList<TicketAttachmentDto>(ticket.AttachmentsJson);
            attachments.Add(new TicketAttachmentDto(
                Id: attId,
                FileName: safeName,
                ContentType: string.IsNullOrWhiteSpace(contentType) ? canonicalMime : contentType,
                SizeBytes: content.Length,
                UploadedByName: actorName,
                UploadedByRole: actorRole,
                UploadedAt: now));

            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);
            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                actorRole,
                $"Đính kèm tệp: {safeName}.",
                now));

            ticket.AttachmentsJson = JsonSerializer.Serialize(attachments, JsonOptions);
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            await _dbContext.SaveChangesAsync(cancellationToken);
            return isSupportStaff ? MapToDto(ticket) : MapOwnerVisibleDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportAttachmentFileResult> GetAttachmentAsync(
        Guid ticketId,
        string attachmentId,
        Guid actorUserId,
        string actorName,
        bool isSupportStaff,
        CancellationToken cancellationToken = default,
        string? actorRole = null)
    {
        var ticket = await _dbContext.SupportTickets
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

        var isAssignedContentManager =
            string.Equals(actorRole, RoleConstants.ContentManager, StringComparison.OrdinalIgnoreCase) &&
            string.Equals(ticket.EscalatedToRole, RoleConstants.ContentManager, StringComparison.OrdinalIgnoreCase) &&
            ticket.AssigneeId == actorUserId;

        if (!isSupportStaff && ticket.StudentId != actorUserId && !isAssignedContentManager)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền tải tệp đính kèm của yêu cầu này.");
        }

        var attachments = DeserializeList<TicketAttachmentDto>(ticket.AttachmentsJson);
        var target = attachments.FirstOrDefault(a => string.Equals(a.Id, attachmentId, StringComparison.Ordinal))
            ?? throw new KeyNotFoundException("Không tìm thấy tệp đính kèm.");

        var ext = Path.GetExtension(target.FileName).ToLowerInvariant();
        var dir = Path.Combine(AppContext.BaseDirectory, "App_Data", "support-attachments", ticketId.ToString("N"));
        var diskPath = Path.Combine(dir, $"{target.Id}{ext}");
        if (!File.Exists(diskPath))
        {
            throw new KeyNotFoundException("Tệp đính kèm không tồn tại trên hệ thống lưu trữ.");
        }

        var bytes = await File.ReadAllBytesAsync(diskPath, cancellationToken);

        _dbContext.SupportAuditLogs.Add(new SupportAuditLog
        {
            Id = Guid.NewGuid(),
            ActorId = actorUserId,
            ActorName = actorName,
            ActionType = "ATTACHMENT_DOWNLOAD",
            TargetEntityId = ticketId,
            TargetUserId = ticket.StudentId,
            Details = $"[{ticket.TicketCode}] {target.FileName}",
            CreatedAt = DateTime.UtcNow
        });
        await _dbContext.SaveChangesAsync(cancellationToken);

        return new SupportAttachmentFileResult(bytes, target.FileName, target.ContentType);
    }

    public async Task<SupportMetricsDto> GetMetricsAsync(CancellationToken cancellationToken = default)
    {
        var analytics = await GetAnalyticsAsync(Guid.Empty, isAdmin: true, null, null, "all", cancellationToken);
        return new SupportMetricsDto(
            Total: analytics.TotalTickets,
            NewCount: analytics.NewCount,
            InProgress: analytics.InProgressCount + analytics.WaitingCustomerCount,
            Resolved: analytics.ResolvedCount + analytics.ClosedCount,
            Urgent: analytics.ByPriority.FirstOrDefault(p => p.Key == "URGENT")?.Count ?? 0,
            SlaOverdue: analytics.OverdueCount,
            UnassignedCount: analytics.UnassignedCount,
            EscalatedCount: analytics.EscalatedCount,
            DueSoonCount: analytics.DueSoonCount,
            AvgFirstResponseHours: analytics.AvgFirstResponseHours,
            AvgResolutionHours: analytics.AvgResolutionHours,
            ReopenRatePercent: analytics.ReopenRatePercent,
            SatisfactionRatePercent: analytics.SatisfactionRatePercent);
    }

    public async Task<IReadOnlyList<SupportInboxThreadDto>> GetInboxThreadsAsync(
        Guid currentUserId,
        string? filter = null,
        string? search = null,
        CancellationToken cancellationToken = default)
    {
        var query = _dbContext.SupportTickets.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim();
            query = query.Where(t =>
                t.TicketCode.Contains(q) ||
                t.Subject.Contains(q) ||
                t.StudentName.Contains(q));
        }

        var normalizedFilter = (filter ?? "ALL").Trim().ToUpperInvariant();
        query = normalizedFilter switch
        {
            "UNREAD" or "NEEDS_REPLY" => query.Where(t =>
                t.Status != "RESOLVED" && t.Status != "CLOSED" &&
                (t.Status == "NEW" || t.Status == "REOPENED" ||
                 (t.LastCustomerMessageAt.HasValue &&
                  (!t.LastStaffReplyAt.HasValue || t.LastCustomerMessageAt.Value > t.LastStaffReplyAt.Value)))),
            "MINE" => query.Where(t => t.AssigneeId == currentUserId),
            "NEW" => query.Where(t => t.Status == "NEW" || t.Status == "REOPENED"),
            _ => query
        };

        var tickets = await query
            .OrderByDescending(t => t.LastCustomerMessageAt ?? t.UpdatedAt ?? t.CreatedAt)
            .Take(150)
            .ToListAsync(cancellationToken);

        var now = DateTime.UtcNow;
        var threads = tickets.Select(t =>
        {
            var notes = DeserializeList<TicketNoteDto>(t.NotesJson).Where(n => !n.IsInternal).ToList();
            var lastNote = notes.OrderByDescending(n => n.CreatedAt).FirstOrDefault();
            var needsReply = NeedsStaffReply(t);
            var isOverdue = t.SlaDeadline < now && t.Status is not ("RESOLVED" or "CLOSED");
            return new SupportInboxThreadDto(
                TicketId: t.Id,
                TicketCode: t.TicketCode,
                Subject: t.Subject,
                StudentName: t.StudentName,
                RequesterRole: t.RequesterRole,
                Category: t.Category,
                Priority: t.Priority,
                Status: t.Status,
                AssigneeId: t.AssigneeId,
                AssigneeName: t.AssigneeName,
                NeedsStaffReply: needsReply,
                IsOverdue: isOverdue,
                PublicMessageCount: notes.Count,
                LastMessagePreview: lastNote?.Content ?? t.Description,
                LastMessageAuthor: lastNote?.Author ?? t.StudentName,
                LastActivityAt: lastNote?.CreatedAt ?? t.UpdatedAt ?? t.CreatedAt);
        });

        return threads.ToList();
    }

    public async Task<SupportAnalyticsDto> GetAnalyticsAsync(
        Guid currentUserId,
        bool isAdmin,
        DateTime? fromDate = null,
        DateTime? toDate = null,
        string scope = "all",
        CancellationToken cancellationToken = default)
    {
        var normalizedScope = string.Equals(scope, "me", StringComparison.OrdinalIgnoreCase) && currentUserId != Guid.Empty
            ? "me"
            : "all";

        var query = _dbContext.SupportTickets.AsNoTracking().AsQueryable();
        if (normalizedScope == "me")
        {
            query = query.Where(t => t.AssigneeId == currentUserId);
        }
        if (fromDate.HasValue)
        {
            query = query.Where(t => t.CreatedAt >= fromDate.Value);
        }
        if (toDate.HasValue)
        {
            query = query.Where(t => t.CreatedAt <= toDate.Value);
        }

        var tickets = await query
            .Select(t => new
            {
                t.Status,
                t.Priority,
                t.Category,
                t.AssigneeId,
                t.SlaDeadline,
                t.CreatedAt,
                t.FirstRespondedAt,
                t.ResolvedAt,
                t.ReopenCount,
                t.CustomerRating
            })
            .ToListAsync(cancellationToken);

        var now = DateTime.UtcNow;
        var dueSoonCutoff = now.AddHours(2);

        var firstResponseHours = tickets
            .Where(t => t.FirstRespondedAt.HasValue && t.FirstRespondedAt.Value >= t.CreatedAt)
            .Select(t => (t.FirstRespondedAt!.Value - t.CreatedAt).TotalHours)
            .ToList();

        var resolutionHours = tickets
            .Where(t => t.ResolvedAt.HasValue && t.ResolvedAt.Value >= t.CreatedAt)
            .Select(t => (t.ResolvedAt!.Value - t.CreatedAt).TotalHours)
            .ToList();

        var rated = tickets.Where(t => t.CustomerRating.HasValue).Select(t => t.CustomerRating!.Value).ToList();
        var reopenedTotal = tickets.Count(t => t.ReopenCount > 0 || t.Status == "REOPENED");
        var total = tickets.Count;

        var startDay = (fromDate ?? now.AddDays(-6)).Date;
        var endDay = (toDate ?? now).Date;
        var trend = new List<SupportDailyTrendItemDto>();
        for (var d = startDay; d <= endDay && trend.Count < 31; d = d.AddDays(1))
        {
            var nextDay = d.AddDays(1);
            trend.Add(new SupportDailyTrendItemDto(
                Date: d.ToString("yyyy-MM-dd"),
                CreatedCount: tickets.Count(t => t.CreatedAt >= d && t.CreatedAt < nextDay),
                ResolvedCount: tickets.Count(t => t.ResolvedAt.HasValue && t.ResolvedAt.Value >= d && t.ResolvedAt.Value < nextDay)));
        }

        return new SupportAnalyticsDto(
            Scope: normalizedScope,
            TotalTickets: total,
            NewCount: tickets.Count(t => t.Status == "NEW"),
            UnassignedCount: tickets.Count(t => t.AssigneeId == null && t.Status is not ("RESOLVED" or "CLOSED")),
            InProgressCount: tickets.Count(t => t.Status == "IN_PROGRESS"),
            WaitingCustomerCount: tickets.Count(t => t.Status == "WAITING_STUDENT"),
            EscalatedCount: tickets.Count(t => t.Status == "ESCALATED"),
            ResolvedCount: tickets.Count(t => t.Status == "RESOLVED"),
            ClosedCount: tickets.Count(t => t.Status == "CLOSED"),
            ReopenedCount: reopenedTotal,
            OverdueCount: tickets.Count(t => t.SlaDeadline < now && t.Status is not ("RESOLVED" or "CLOSED")),
            DueSoonCount: tickets.Count(t => t.SlaDeadline >= now && t.SlaDeadline <= dueSoonCutoff && t.Status is not ("RESOLVED" or "CLOSED")),
            AvgFirstResponseHours: firstResponseHours.Count > 0 ? Math.Round(firstResponseHours.Average(), 1) : 0,
            AvgResolutionHours: resolutionHours.Count > 0 ? Math.Round(resolutionHours.Average(), 1) : 0,
            ReopenRatePercent: total > 0 ? Math.Round(reopenedTotal * 100.0 / total, 1) : 0,
            SatisfactionRatePercent: rated.Count > 0 ? Math.Round(rated.Average() * 20.0, 1) : 0,
            RatedCount: rated.Count,
            ByCategory: tickets.GroupBy(t => t.Category).Select(g => new SupportBreakdownItemDto(g.Key, g.Count())).OrderByDescending(x => x.Count).ToList(),
            ByStatus: tickets.GroupBy(t => t.Status).Select(g => new SupportBreakdownItemDto(g.Key, g.Count())).OrderByDescending(x => x.Count).ToList(),
            ByPriority: tickets.GroupBy(t => t.Priority).Select(g => new SupportBreakdownItemDto(g.Key, g.Count())).OrderByDescending(x => x.Count).ToList(),
            DailyTrend: trend);
    }

    private static bool NeedsStaffReply(SupportTicket t)
    {
        if (t.Status is "RESOLVED" or "CLOSED") return false;
        if (t.Status is "NEW" or "REOPENED") return true;
        if (!t.LastCustomerMessageAt.HasValue) return false;
        return !t.LastStaffReplyAt.HasValue || t.LastCustomerMessageAt.Value > t.LastStaffReplyAt.Value;
    }

    private static List<T> DeserializeList<T>(string json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            return JsonSerializer.Deserialize<List<T>>(json, JsonOptions) ?? [];
        }
        catch
        {
            return [];
        }
    }

    private static SupportTicketDto MapOwnerVisibleDto(SupportTicket t)
    {
        var dto = MapToDto(t);
        return dto with { Notes = dto.Notes.Where(n => !n.IsInternal).ToList() };
    }

    private static SupportTicketDto MapToDto(SupportTicket t)
    {
        var now = DateTime.UtcNow;
        var isOpen = t.Status is not ("RESOLVED" or "CLOSED");
        var isOverdue = t.SlaDeadline < now && isOpen;
        var isDueSoon = !isOverdue && t.SlaDeadline <= now.AddHours(2) && isOpen;
        return new SupportTicketDto(
            Id: t.Id,
            TicketCode: t.TicketCode,
            StudentId: t.StudentId,
            StudentName: t.StudentName,
            StudentEmail: t.StudentEmail,
            Subject: t.Subject,
            Description: t.Description,
            Category: t.Category,
            Priority: t.Priority,
            Status: t.Status,
            AssigneeId: t.AssigneeId,
            AssigneeName: t.AssigneeName,
            CreatedAt: t.CreatedAt,
            UpdatedAt: t.UpdatedAt,
            SlaDeadline: t.SlaDeadline,
            IsOverdue: isOverdue,
            ContentIssueId: t.ContentIssueId,
            Notes: DeserializeList<TicketNoteDto>(t.NotesJson),
            History: DeserializeList<TicketActivityDto>(t.HistoryJson),
            RequesterRole: t.RequesterRole,
            FirstResponseDeadline: t.FirstResponseDeadline,
            FirstRespondedAt: t.FirstRespondedAt,
            ResolvedAt: t.ResolvedAt,
            ClosedAt: t.ClosedAt,
            ReopenedAt: t.ReopenedAt,
            ReopenCount: t.ReopenCount,
            EscalatedToRole: t.EscalatedToRole,
            EscalatedByName: t.EscalatedByName,
            EscalationReason: t.EscalationReason,
            EscalatedAt: t.EscalatedAt,
            CustomerRating: t.CustomerRating,
            CustomerFeedback: t.CustomerFeedback,
            Attachments: DeserializeList<TicketAttachmentDto>(t.AttachmentsJson),
            IsDueSoon: isDueSoon,
            NeedsStaffReply: NeedsStaffReply(t));
    }

    public async Task<IReadOnlyList<SupportTicketDto>> GetEscalatedTicketsForRoleAsync(
        string targetRole,
        string? status = null,
        string? priority = null,
        string? search = null,
        CancellationToken cancellationToken = default)
    {
        var normalizedRole = (targetRole ?? string.Empty).Trim().ToUpperInvariant();
        var query = _dbContext.SupportTickets
            .AsNoTracking()
            .Where(t => t.EscalatedToRole == normalizedRole);

        if (!string.IsNullOrWhiteSpace(status))
        {
            var s = status.Trim().ToUpperInvariant();
            query = query.Where(t => t.Status == s);
        }

        if (!string.IsNullOrWhiteSpace(priority))
        {
            var p = priority.Trim().ToUpperInvariant();
            query = query.Where(t => t.Priority == p);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var q = search.Trim();
            query = query.Where(t =>
                t.TicketCode.Contains(q) ||
                t.Subject.Contains(q) ||
                t.Description.Contains(q) ||
                t.StudentName.Contains(q));
        }

        var items = await query
            .OrderByDescending(t => t.EscalatedAt ?? t.UpdatedAt ?? t.CreatedAt)
            .Take(200)
            .ToListAsync(cancellationToken);

        return items.Select(MapToDto).ToList();
    }

    public async Task<SupportTicketDto> ClaimEscalatedTicketAsync(
        Guid ticketId,
        string targetRole,
        Guid actorId,
        string actorName,
        CancellationToken cancellationToken = default)
    {
        var normalizedRole = (targetRole ?? string.Empty).Trim().ToUpperInvariant();
        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            if (!string.Equals(ticket.EscalatedToRole, normalizedRole, StringComparison.OrdinalIgnoreCase))
                throw new UnauthorizedAccessException("Ticket này không thuộc hàng đợi chuyển cấp của bạn.");

            if (ticket.Status is "RESOLVED" or "CLOSED")
                throw new InvalidOperationException("Yêu cầu đã kết thúc.");
            if (ticket.AssigneeId == actorId)
                return MapToDto(ticket);
            if (ticket.AssigneeId.HasValue)
                throw new InvalidOperationException("Yêu cầu đã được người khác tiếp nhận.");

            var now = DateTime.UtcNow;
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);
            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                normalizedRole,
                $"Tiếp nhận xử lý báo cáo lỗi chuyển cấp ({actorName}).",
                now));

            var status = ticket.Status is "NEW" or "ESCALATED" or "REOPENED" ? "IN_PROGRESS" : ticket.Status;
            var historyJson = JsonSerializer.Serialize(history, JsonOptions);
            if (_dbContext.Database.IsRelational())
            {
                var affected = await _dbContext.SupportTickets
                    .Where(t => t.Id == ticketId && t.EscalatedToRole == normalizedRole &&
                        t.AssigneeId == null && t.Status != "RESOLVED" && t.Status != "CLOSED")
                    .ExecuteUpdateAsync(s => s
                        .SetProperty(t => t.AssigneeId, actorId)
                        .SetProperty(t => t.AssigneeName, actorName)
                        .SetProperty(t => t.Status, status)
                        .SetProperty(t => t.HistoryJson, historyJson)
                        .SetProperty(t => t.UpdatedAt, now), cancellationToken);
                var latest = await _dbContext.SupportTickets.AsNoTracking()
                    .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                    ?? throw new KeyNotFoundException("Không tìm thấy yêu cầu.");
                if (affected == 0 && (latest.AssigneeId != actorId || latest.EscalatedToRole != normalizedRole ||
                    latest.Status is "RESOLVED" or "CLOSED"))
                    throw new InvalidOperationException("Yêu cầu đã được tiếp nhận hoặc kết thúc.");
                return MapToDto(latest);
            }

            ticket.AssigneeId = actorId;
            ticket.AssigneeName = actorName;
            ticket.Status = status;
            ticket.HistoryJson = historyJson;
            ticket.UpdatedAt = now;

            await _dbContext.SaveChangesAsync(cancellationToken);
            return MapToDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> ResolveEscalatedTicketAsync(
        Guid ticketId,
        string targetRole,
        Guid actorId,
        string actorName,
        string resolutionNotes,
        string feedbackToSupport,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(resolutionNotes))
            throw new ArgumentException("Bắt buộc nhập ghi chú xử lý kỹ thuật.", nameof(resolutionNotes));
        if (string.IsNullOrWhiteSpace(feedbackToSupport))
            throw new ArgumentException("Bắt buộc nhập phản hồi gửi lại bộ phận Support.", nameof(feedbackToSupport));

        var normalizedRole = (targetRole ?? string.Empty).Trim().ToUpperInvariant();
        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            if (!string.Equals(ticket.EscalatedToRole, normalizedRole, StringComparison.OrdinalIgnoreCase))
                throw new UnauthorizedAccessException("Ticket này không thuộc hàng đợi chuyển cấp của bạn.");

            if (ticket.AssigneeId.HasValue && ticket.AssigneeId != actorId)
                throw new InvalidOperationException("Yêu cầu đã được người khác tiếp nhận.");
            if (ticket.Status == "RESOLVED") return MapToDto(ticket);
            if (ticket.Status == "CLOSED") throw new InvalidOperationException("Yêu cầu đã đóng.");

            var originalStatus = ticket.Status;
            var originalAssignee = ticket.AssigneeId;
            var originalUpdatedAt = ticket.UpdatedAt;
            var now = DateTime.UtcNow;
            var notes = DeserializeList<TicketNoteDto>(ticket.NotesJson);
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);

            notes.Add(new TicketNoteDto(
                $"note-{Guid.NewGuid():N}"[..12],
                actorName,
                $"[Xử lý học liệu] {resolutionNotes.Trim()} | Phản hồi Support: {feedbackToSupport.Trim()}",
                now,
                true,
                normalizedRole));

            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                normalizedRole,
                $"Đã khắc phục lỗi học liệu và phản hồi Support: {feedbackToSupport.Trim()}",
                now));

            ticket.Status = "RESOLVED";
            ticket.ResolvedAt = now;
            ticket.AssigneeId ??= actorId;
            ticket.AssigneeName = actorName;
            ticket.NotesJson = JsonSerializer.Serialize(notes, JsonOptions);
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            var audit = new SupportAuditLog
            {
                Id = Guid.NewGuid(),
                ActorId = actorId,
                ActorName = actorName,
                ActionType = "ESCALATION_RESOLVED",
                TargetEntityId = ticket.Id,
                TargetUserId = ticket.StudentId,
                Details = $"[{ticket.TicketCode}] {normalizedRole} resolved: {feedbackToSupport.Trim()}",
                CreatedAt = now
            };

            if (_dbContext.Database.IsRelational())
            {
                // A different API instance may claim or modify the ticket after the read.
                // Compare the original state in the update and write the audit atomically.
                _dbContext.Entry(ticket).State = EntityState.Detached;
                var strategy = _dbContext.Database.CreateExecutionStrategy();
                await strategy.ExecuteAsync(async () =>
                {
                    await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
                    var affected = await _dbContext.SupportTickets
                        .Where(t => t.Id == ticketId && t.EscalatedToRole == normalizedRole &&
                            t.Status == originalStatus && t.AssigneeId == originalAssignee &&
                            t.UpdatedAt == originalUpdatedAt)
                        .ExecuteUpdateAsync(s => s
                            .SetProperty(t => t.Status, ticket.Status)
                            .SetProperty(t => t.ResolvedAt, ticket.ResolvedAt)
                            .SetProperty(t => t.AssigneeId, ticket.AssigneeId)
                            .SetProperty(t => t.AssigneeName, ticket.AssigneeName)
                            .SetProperty(t => t.NotesJson, ticket.NotesJson)
                            .SetProperty(t => t.HistoryJson, ticket.HistoryJson)
                            .SetProperty(t => t.UpdatedAt, ticket.UpdatedAt), cancellationToken);
                    if (affected == 0)
                        throw new InvalidOperationException("Yêu cầu đã thay đổi. Vui lòng tải lại.");
                    _dbContext.SupportAuditLogs.Add(audit);
                    await _dbContext.SaveChangesAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                });
            }
            else
            {
                _dbContext.SupportAuditLogs.Add(audit);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }

            await _notificationService.CreateNotificationsForRoleAsync(
                RoleConstants.Admin,
                $"Đã xử lý chuyển cấp [{ticket.TicketCode}]",
                $"{actorName} đã xử lý \"{ticket.Subject}\": {feedbackToSupport.Trim()}",
                "SUCCESS",
                "/management/support/tickets",
                cancellationToken);

            return MapToDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }

    public async Task<SupportTicketDto> UpdateEscalatedTicketStatusAsync(
        Guid ticketId,
        string targetRole,
        Guid actorId,
        string actorName,
        string newStatus,
        string? reason = null,
        CancellationToken cancellationToken = default)
    {
        var normalizedRole = (targetRole ?? string.Empty).Trim().ToUpperInvariant();
        var normalizedStatus = NormalizeStatus(newStatus);
        var ticketLock = TicketLocks.GetOrAdd(ticketId, _ => new SemaphoreSlim(1, 1));
        await ticketLock.WaitAsync(cancellationToken);
        try
        {
            var ticket = await _dbContext.SupportTickets
                .FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy ticket '{ticketId}'.");

            if (!string.Equals(ticket.EscalatedToRole, normalizedRole, StringComparison.OrdinalIgnoreCase))
                throw new UnauthorizedAccessException("Ticket này không thuộc hàng đợi chuyển cấp của bạn.");

            if (ticket.AssigneeId.HasValue && ticket.AssigneeId != actorId)
                throw new InvalidOperationException("Yêu cầu đã được người khác tiếp nhận.");
            if (ticket.Status == normalizedStatus) return MapToDto(ticket);
            if (normalizedStatus == "CLOSED" && ticket.Status != "RESOLVED")
                throw new InvalidOperationException("Chỉ có thể đóng yêu cầu đã được giải quyết.");
            if (!AllowedTransitions.TryGetValue(ticket.Status, out var transitions) || !transitions.Contains(normalizedStatus))
                throw new InvalidOperationException("Không thể chuyển trạng thái yêu cầu.");

            var originalStatus = ticket.Status;
            var originalAssignee = ticket.AssigneeId;
            var originalUpdatedAt = ticket.UpdatedAt;
            var now = DateTime.UtcNow;
            var history = DeserializeList<TicketActivityDto>(ticket.HistoryJson);
            history.Add(new TicketActivityDto(
                $"hist-{Guid.NewGuid():N}"[..12],
                actorName,
                normalizedRole,
                $"Cập nhật trạng thái sang {normalizedStatus}" + (string.IsNullOrWhiteSpace(reason) ? string.Empty : $": {reason.Trim()}"),
                now));

            ticket.Status = normalizedStatus;
            if (normalizedStatus == "REOPENED")
            {
                ticket.ReopenedAt = now;
                ticket.ReopenCount += 1;
            }
            else if (normalizedStatus == "CLOSED")
            {
                ticket.ClosedAt = now;
            }
            ticket.HistoryJson = JsonSerializer.Serialize(history, JsonOptions);
            ticket.UpdatedAt = now;

            if (_dbContext.Database.IsRelational())
            {
                _dbContext.Entry(ticket).State = EntityState.Detached;
                var affected = await _dbContext.SupportTickets
                    .Where(t => t.Id == ticketId && t.EscalatedToRole == normalizedRole &&
                        t.Status == originalStatus && t.AssigneeId == originalAssignee && t.UpdatedAt == originalUpdatedAt)
                    .ExecuteUpdateAsync(s => s
                        .SetProperty(t => t.Status, ticket.Status)
                        .SetProperty(t => t.ReopenedAt, ticket.ReopenedAt)
                        .SetProperty(t => t.ReopenCount, ticket.ReopenCount)
                        .SetProperty(t => t.ClosedAt, ticket.ClosedAt)
                        .SetProperty(t => t.HistoryJson, ticket.HistoryJson)
                        .SetProperty(t => t.UpdatedAt, ticket.UpdatedAt), cancellationToken);
                if (affected == 0) throw new InvalidOperationException("Yêu cầu đã thay đổi. Vui lòng tải lại.");
            }
            else await _dbContext.SaveChangesAsync(cancellationToken);
            return MapToDto(ticket);
        }
        finally
        {
            ticketLock.Release();
        }
    }
}
