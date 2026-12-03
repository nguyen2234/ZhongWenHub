using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Exceptions;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class TeacherCalendarService : ITeacherCalendarService
{
    private readonly ApplicationDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;
    private readonly INotificationService _notificationService;

    public TeacherCalendarService(
        ApplicationDbContext dbContext,
        ICurrentUserService currentUserService,
        INotificationService notificationService)
    {
        _dbContext = dbContext;
        _currentUserService = currentUserService;
        _notificationService = notificationService;
    }

    private (Guid UserId, bool IsAdmin) GetCurrentUserInfo()
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        return (_currentUserService.UserId.Value, _currentUserService.Roles.Contains(RoleConstants.Admin));
    }

    public async Task<IReadOnlyList<CalendarSessionItemDto>> GetTeacherCalendarAsync(
        DateTime? from,
        DateTime? to,
        Guid? classId = null,
        string? status = null,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var (rangeStart, rangeEnd) = ResolveRange(from, to);

        IQueryable<TeachingClass> classQuery = _dbContext.TeachingClasses
            .AsNoTracking()
            .Where(c => !c.IsArchived);

        if (!isAdmin)
        {
            classQuery = classQuery.Where(c => c.TeacherId == userId);
        }

        if (classId.HasValue)
        {
            classQuery = classQuery.Where(c => c.Id == classId.Value);
        }

        var classes = await classQuery.ToListAsync(cancellationToken);
        var classIds = classes.Select(c => c.Id).ToList();
        if (classIds.Count == 0)
        {
            return Array.Empty<CalendarSessionItemDto>();
        }

        return await BuildCalendarItemsForClassesAsync(classes, rangeStart, rangeEnd, status, cancellationToken);
    }

    public async Task<IReadOnlyList<CalendarSessionItemDto>> GetStudentCalendarAsync(
        DateTime? from,
        DateTime? to,
        CancellationToken cancellationToken = default)
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        var studentId = _currentUserService.UserId.Value;
        var (rangeStart, rangeEnd) = ResolveRange(from, to);

        var classes = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.TeachingClass)
            .Where(m => m.StudentId == studentId && m.Status == "ACTIVE" && !m.TeachingClass.IsArchived)
            .Select(m => m.TeachingClass)
            .Distinct()
            .ToListAsync(cancellationToken);

        if (classes.Count == 0)
        {
            return Array.Empty<CalendarSessionItemDto>();
        }

        return await BuildCalendarItemsForClassesAsync(classes, rangeStart, rangeEnd, null, cancellationToken);
    }

    public async Task<IReadOnlyList<CalendarSessionItemDto>> CreateSessionAsync(
        CreateCalendarSessionDto dto,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var cls = await _dbContext.TeachingClasses
            .FirstOrDefaultAsync(c => c.Id == dto.ClassId && !c.IsArchived, cancellationToken);

        if (cls == null)
        {
            throw new KeyNotFoundException("Không tìm thấy lớp học.");
        }

        if (!isAdmin && cls.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền tạo lịch cho lớp học này.");
        }

        if (cls.IsScheduleConfirmed)
        {
            throw new ScheduleConflictException("Lịch giảng dạy chính thức đã được xác lập, không thể bổ sung buổi học.", "OFFICIAL_SCHEDULE_IMMUTABLE");
        }

        ValidateTimeRange(dto.StartTime, dto.EndTime);

        if (dto.LessonPlanId.HasValue)
        {
            var lessonExists = await _dbContext.TeacherLessonPlans
                .AsNoTracking()
                .AnyAsync(l => l.Id == dto.LessonPlanId.Value && !l.IsDeleted && (isAdmin || l.TeacherId == cls.TeacherId), cancellationToken);
            if (!lessonExists)
            {
                throw new KeyNotFoundException("Không tìm thấy bài giảng thuộc quyền sở hữu của bạn.");
            }
        }

        var targetDates = BuildTargetDates(dto.SessionDate.Date, dto.RepeatDaysOfWeek, dto.RepeatUntilDate?.Date);
        var recurrenceGroupId = targetDates.Count > 1 ? Guid.NewGuid() : (Guid?)null;

        var teacherClasses = await _dbContext.TeachingClasses
            .AsNoTracking()
            .Where(c => c.TeacherId == cls.TeacherId && !c.IsArchived)
            .ToListAsync(cancellationToken);
        var teacherClassIds = teacherClasses.Select(c => c.Id).ToList();

        var existingSessions = await _dbContext.TeachingClassSchedules
            .Where(s => teacherClassIds.Contains(s.ClassId) && s.SessionDate.HasValue && s.Status != "CANCELLED")
            .ToListAsync(cancellationToken);

        var weeklyTemplates = await _dbContext.TeachingClassSchedules
            .AsNoTracking()
            .Where(s => teacherClassIds.Contains(s.ClassId) && !s.SessionDate.HasValue)
            .ToListAsync(cancellationToken);

        var suppressedTemplateKeys = await _dbContext.TeachingClassSchedules
            .AsNoTracking()
            .Where(s => teacherClassIds.Contains(s.ClassId) && s.SessionDate.HasValue && s.RescheduledFromId.HasValue)
            .Select(s => new { s.RescheduledFromId, Date = s.SessionDate!.Value.Date })
            .ToListAsync(cancellationToken);

        var suppressedSet = new HashSet<string>(suppressedTemplateKeys.Select(x => $"{x.RescheduledFromId}:{x.Date:yyyy-MM-dd}"));
        if (dto.SourceTemplateId.HasValue && dto.OriginalSessionDate.HasValue)
        {
            suppressedSet.Add($"{dto.SourceTemplateId.Value}:{dto.OriginalSessionDate.Value.Date:yyyy-MM-dd}");
        }

        var createdEntities = new List<TeachingClassSchedule>();
        foreach (var date in targetDates)
        {
            // Idempotent retry check: exact same class, date, start, end -> return existing without duplicating
            var duplicateExact = existingSessions.FirstOrDefault(s =>
                s.ClassId == cls.Id &&
                s.SessionDate!.Value.Date == date &&
                s.StartTime == dto.StartTime.Trim() &&
                s.EndTime == dto.EndTime.Trim());

            if (duplicateExact != null)
            {
                createdEntities.Add(duplicateExact);
                continue;
            }

            EnsureNoOverlapWithTemplates(existingSessions, weeklyTemplates, teacherClasses, suppressedSet, date, dto.StartTime, dto.EndTime, null);

            if (dto.SourceTemplateId.HasValue && dto.OriginalSessionDate.HasValue && dto.OriginalSessionDate.Value.Date != date)
            {
                var origDate = dto.OriginalSessionDate.Value.Date;
                var hasMarker = await _dbContext.TeachingClassSchedules.AnyAsync(
                    s => s.ClassId == cls.Id && s.SessionDate == origDate && s.RescheduledFromId == dto.SourceTemplateId.Value,
                    cancellationToken);
                if (!hasMarker)
                {
                    _dbContext.TeachingClassSchedules.Add(new TeachingClassSchedule
                    {
                        Id = Guid.NewGuid(),
                        ClassId = cls.Id,
                        SessionDate = origDate,
                        DayOfWeek = ToDayOfWeekKey(origDate.DayOfWeek),
                        StartTime = dto.StartTime.Trim(),
                        EndTime = dto.EndTime.Trim(),
                        Timezone = "Asia/Ho_Chi_Minh",
                        Status = "CANCELLED",
                        LocationType = cls.LocationType,
                        Topic = "Đã chuyển lịch",
                        RescheduledFromId = dto.SourceTemplateId.Value,
                        CancelledReason = "Chuyển sang ngày khác",
                        CreatedAt = DateTime.UtcNow
                    });
                }
            }

            var entity = new TeachingClassSchedule
            {
                Id = Guid.NewGuid(),
                ClassId = cls.Id,
                SessionDate = date,
                DayOfWeek = ToDayOfWeekKey(date.DayOfWeek),
                StartTime = dto.StartTime.Trim(),
                EndTime = dto.EndTime.Trim(),
                Timezone = "Asia/Ho_Chi_Minh",
                Status = "SCHEDULED",
                LocationType = string.IsNullOrWhiteSpace(dto.LocationType) ? cls.LocationType : dto.LocationType.Trim().ToUpperInvariant(),
                MeetingUrl = string.IsNullOrWhiteSpace(dto.MeetingUrl) ? cls.MeetingUrl : dto.MeetingUrl.Trim(),
                RoomLocation = string.IsNullOrWhiteSpace(dto.RoomLocation) ? cls.RoomLocation : dto.RoomLocation.Trim(),
                Topic = dto.Topic?.Trim(),
                Notes = dto.Notes?.Trim(),
                LessonPlanId = dto.LessonPlanId,
                RecurrenceGroupId = recurrenceGroupId,
                RescheduledFromId = dto.SourceTemplateId,
                CreatedAt = DateTime.UtcNow
            };

            _dbContext.TeachingClassSchedules.Add(entity);
            existingSessions.Add(entity);
            createdEntities.Add(entity);
        }

        await SaveCalendarMutationWithConcurrencyGuardAsync(cls, cancellationToken);

        // Notify active students in the class
        await NotifyClassStudentsAsync(
            cls,
            "Lịch học mới",
            $"Lớp {cls.Name} có {createdEntities.Count} tiết học mới (bắt đầu {targetDates.First():dd/MM/yyyy} lúc {dto.StartTime}).",
            "INFO",
            "/classes",
            cancellationToken);

        return await MapSessionsAsync(createdEntities, new[] { cls }, cancellationToken);
    }

    public async Task<CalendarSessionItemDto> UpdateSessionAsync(
        Guid sessionId,
        UpdateCalendarSessionDto dto,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var session = await _dbContext.TeachingClassSchedules
            .Include(s => s.TeachingClass)
            .FirstOrDefaultAsync(s => s.Id == sessionId, cancellationToken);

        if (session == null)
        {
            throw new KeyNotFoundException("Không tìm thấy tiết học.");
        }

        if (!isAdmin && session.TeachingClass.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chỉnh sửa tiết học này.");
        }

        if (session.TeachingClass.IsScheduleConfirmed &&
            (dto.SessionDate.Date != session.SessionDate?.Date ||
             !string.Equals(dto.StartTime.Trim(), session.StartTime, StringComparison.Ordinal) ||
             !string.Equals(dto.EndTime.Trim(), session.EndTime, StringComparison.Ordinal)))
        {
            throw new ScheduleConflictException("Lịch giảng dạy chính thức đã được xác lập, không thể thay đổi ngày hoặc giờ học.", "OFFICIAL_SCHEDULE_IMMUTABLE");
        }

        ValidateTimeRange(dto.StartTime, dto.EndTime);

        if (dto.LessonPlanId.HasValue)
        {
            var lessonExists = await _dbContext.TeacherLessonPlans
                .AsNoTracking()
                .AnyAsync(l => l.Id == dto.LessonPlanId.Value && !l.IsDeleted && (isAdmin || l.TeacherId == session.TeachingClass.TeacherId), cancellationToken);
            if (!lessonExists)
            {
                throw new KeyNotFoundException("Không tìm thấy bài giảng thuộc quyền sở hữu của bạn.");
            }
        }

        var teacherClasses = await _dbContext.TeachingClasses
            .AsNoTracking()
            .Where(c => c.TeacherId == session.TeachingClass.TeacherId && !c.IsArchived)
            .ToListAsync(cancellationToken);
        var teacherClassIds = teacherClasses.Select(c => c.Id).ToList();

        var allSessions = await _dbContext.TeachingClassSchedules
            .Where(s => teacherClassIds.Contains(s.ClassId) && s.SessionDate.HasValue && s.Status != "CANCELLED")
            .ToListAsync(cancellationToken);

        var weeklyTemplates = await _dbContext.TeachingClassSchedules
            .AsNoTracking()
            .Where(s => teacherClassIds.Contains(s.ClassId) && !s.SessionDate.HasValue)
            .ToListAsync(cancellationToken);

        var suppressedTemplateKeys = await _dbContext.TeachingClassSchedules
            .AsNoTracking()
            .Where(s => teacherClassIds.Contains(s.ClassId) && s.SessionDate.HasValue && s.RescheduledFromId.HasValue)
            .Select(s => new { s.RescheduledFromId, Date = s.SessionDate!.Value.Date })
            .ToListAsync(cancellationToken);
        var suppressedSet = new HashSet<string>(suppressedTemplateKeys.Select(x => $"{x.RescheduledFromId}:{x.Date:yyyy-MM-dd}"));

        var targetDate = dto.SessionDate.Date;
        EnsureNoOverlapWithTemplates(allSessions, weeklyTemplates, teacherClasses, suppressedSet, targetDate, dto.StartTime, dto.EndTime, session.Id);

        var oldDate = session.SessionDate;
        var oldTime = $"{session.StartTime}-{session.EndTime}";

        session.SessionDate = targetDate;
        session.DayOfWeek = ToDayOfWeekKey(targetDate.DayOfWeek);
        session.StartTime = dto.StartTime.Trim();
        session.EndTime = dto.EndTime.Trim();
        session.LocationType = string.IsNullOrWhiteSpace(dto.LocationType) ? session.LocationType : dto.LocationType.Trim().ToUpperInvariant();
        session.MeetingUrl = dto.MeetingUrl?.Trim();
        session.RoomLocation = dto.RoomLocation?.Trim();
        session.Topic = dto.Topic?.Trim();
        session.Notes = dto.Notes?.Trim();
        session.LessonPlanId = dto.LessonPlanId;
        session.UpdatedAt = DateTime.UtcNow;

        if (dto.ApplyToFutureInSeries && session.RecurrenceGroupId.HasValue && oldDate.HasValue)
        {
            var futureSessions = await _dbContext.TeachingClassSchedules
                .Where(s => s.RecurrenceGroupId == session.RecurrenceGroupId.Value
                    && s.Id != session.Id
                    && s.SessionDate.HasValue
                    && s.SessionDate.Value > oldDate.Value
                    && s.Status == "SCHEDULED")
                .ToListAsync(cancellationToken);

            foreach (var fs in futureSessions)
            {
                EnsureNoOverlapWithTemplates(allSessions, weeklyTemplates, teacherClasses, suppressedSet, fs.SessionDate!.Value.Date, dto.StartTime, dto.EndTime, fs.Id);
                fs.StartTime = dto.StartTime.Trim();
                fs.EndTime = dto.EndTime.Trim();
                fs.LocationType = session.LocationType;
                fs.MeetingUrl = session.MeetingUrl;
                fs.RoomLocation = session.RoomLocation;
                fs.Topic = session.Topic;
                fs.Notes = session.Notes;
                fs.LessonPlanId = session.LessonPlanId;
                fs.UpdatedAt = DateTime.UtcNow;
            }
        }

        await SaveCalendarMutationWithConcurrencyGuardAsync(session.TeachingClass, cancellationToken);

        if (oldDate != targetDate || oldTime != $"{session.StartTime}-{session.EndTime}")
        {
            await NotifyClassStudentsAsync(
                session.TeachingClass,
                "Cập nhật lịch học",
                $"Tiết học lớp {session.TeachingClass.Name} đã được đổi sang {targetDate:dd/MM/yyyy} ({session.StartTime} - {session.EndTime}).",
                "WARNING",
                "/classes",
                cancellationToken);
        }

        var mapped = await MapSessionsAsync(new[] { session }, new[] { session.TeachingClass }, cancellationToken);
        return mapped[0];
    }

    public async Task<CalendarSessionItemDto> UpdateSessionStatusAsync(
        Guid sessionId,
        UpdateCalendarSessionStatusDto dto,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var session = await _dbContext.TeachingClassSchedules
            .Include(s => s.TeachingClass)
            .FirstOrDefaultAsync(s => s.Id == sessionId, cancellationToken);

        if (session == null)
        {
            throw new KeyNotFoundException("Không tìm thấy tiết học.");
        }

        if (!isAdmin && session.TeachingClass.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền cập nhật trạng thái tiết học này.");
        }

        var statusUpper = dto.Status.Trim().ToUpperInvariant();
        if (statusUpper != "SCHEDULED" && statusUpper != "COMPLETED" && statusUpper != "CANCELLED")
        {
            throw new ArgumentException("Trạng thái tiết học không hợp lệ (SCHEDULED, COMPLETED, CANCELLED).");
        }

        if (session.TeachingClass.IsScheduleConfirmed && statusUpper == "CANCELLED")
        {
            throw new ScheduleConflictException("Lịch giảng dạy chính thức đã được xác lập, không thể hủy buổi học.", "OFFICIAL_SCHEDULE_IMMUTABLE");
        }

        if (statusUpper == "SCHEDULED" && session.Status == "CANCELLED" && session.SessionDate.HasValue)
        {
            var teacherClasses = await _dbContext.TeachingClasses
                .AsNoTracking()
                .Where(c => c.TeacherId == session.TeachingClass.TeacherId && !c.IsArchived)
                .ToListAsync(cancellationToken);
            var teacherClassIds = teacherClasses.Select(c => c.Id).ToList();

            var allSessions = await _dbContext.TeachingClassSchedules
                .AsNoTracking()
                .Where(s => teacherClassIds.Contains(s.ClassId) && s.SessionDate.HasValue && s.Status != "CANCELLED")
                .ToListAsync(cancellationToken);
            var weeklyTemplates = await _dbContext.TeachingClassSchedules
                .AsNoTracking()
                .Where(s => teacherClassIds.Contains(s.ClassId) && !s.SessionDate.HasValue)
                .ToListAsync(cancellationToken);
            var suppressedKeys = await _dbContext.TeachingClassSchedules
                .AsNoTracking()
                .Where(s => teacherClassIds.Contains(s.ClassId) && s.SessionDate.HasValue && s.RescheduledFromId.HasValue)
                .Select(s => new { s.RescheduledFromId, Date = s.SessionDate!.Value.Date })
                .ToListAsync(cancellationToken);
            var suppressedSet = new HashSet<string>(suppressedKeys.Select(x => $"{x.RescheduledFromId}:{x.Date:yyyy-MM-dd}"));

            EnsureNoOverlapWithTemplates(allSessions, weeklyTemplates, teacherClasses, suppressedSet, session.SessionDate.Value.Date, session.StartTime, session.EndTime, session.Id);
        }

        session.Status = statusUpper;
        session.CancelledReason = statusUpper == "CANCELLED" ? dto.CancelledReason?.Trim() : null;
        session.UpdatedAt = DateTime.UtcNow;

        await SaveCalendarMutationWithConcurrencyGuardAsync(session.TeachingClass, cancellationToken);

        if (statusUpper == "CANCELLED")
        {
            var dateStr = session.SessionDate?.ToString("dd/MM/yyyy") ?? session.DayOfWeek;
            await NotifyClassStudentsAsync(
                session.TeachingClass,
                "Thông báo hủy tiết học",
                $"Tiết học lớp {session.TeachingClass.Name} ngày {dateStr} ({session.StartTime}) đã bị hủy.{(string.IsNullOrWhiteSpace(session.CancelledReason) ? "" : " Lý do: " + session.CancelledReason)}",
                "WARNING",
                "/classes",
                cancellationToken);
        }

        var mapped = await MapSessionsAsync(new[] { session }, new[] { session.TeachingClass }, cancellationToken);
        return mapped[0];
    }

    private async Task<IReadOnlyList<CalendarSessionItemDto>> BuildCalendarItemsForClassesAsync(
        List<TeachingClass> classes,
        DateTime rangeStart,
        DateTime rangeEnd,
        string? status,
        CancellationToken cancellationToken)
    {
        var classIds = classes.Select(c => c.Id).ToList();

        var datedQuery = _dbContext.TeachingClassSchedules
            .AsNoTracking()
            .Where(s => classIds.Contains(s.ClassId) && s.SessionDate.HasValue && s.SessionDate.Value >= rangeStart && s.SessionDate.Value <= rangeEnd);

        if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var st = status.Trim().ToUpperInvariant();
            datedQuery = datedQuery.Where(s => s.Status == st);
        }

        var datedSessions = await datedQuery.OrderBy(s => s.SessionDate).ThenBy(s => s.StartTime).ToListAsync(cancellationToken);
        var items = (await MapSessionsAsync(datedSessions, classes, cancellationToken)).ToList();

        // Also expand legacy recurring weekly templates (SessionDate == null) if no dated session exists on that class+date+startTime
        if (string.IsNullOrWhiteSpace(status) || string.Equals(status, "ALL", StringComparison.OrdinalIgnoreCase) || string.Equals(status, "SCHEDULED", StringComparison.OrdinalIgnoreCase))
        {
            var templates = await _dbContext.TeachingClassSchedules
                .AsNoTracking()
                .Where(s => classIds.Contains(s.ClassId) && !s.SessionDate.HasValue)
                .ToListAsync(cancellationToken);

            if (templates.Count > 0)
            {
                var allDatedInRange = await _dbContext.TeachingClassSchedules
                    .AsNoTracking()
                    .Where(s => classIds.Contains(s.ClassId) && s.SessionDate.HasValue && s.SessionDate.Value >= rangeStart && s.SessionDate.Value <= rangeEnd)
                    .ToListAsync(cancellationToken);

                var existingKeys = new HashSet<string>(allDatedInRange.Select(i => $"{i.ClassId}:{i.SessionDate!.Value:yyyy-MM-dd}:{i.StartTime}"));
                var overriddenTemplateKeys = new HashSet<string>(
                    allDatedInRange
                        .Where(i => i.RescheduledFromId.HasValue)
                        .Select(i => $"{i.RescheduledFromId!.Value}:{i.SessionDate!.Value:yyyy-MM-dd}"));
                var memberCounts = await _dbContext.TeachingClassMembers
                    .AsNoTracking()
                    .Where(m => classIds.Contains(m.ClassId) && m.Status == "ACTIVE")
                    .GroupBy(m => m.ClassId)
                    .Select(g => new { g.Key, Count = g.Count() })
                    .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

                for (var d = rangeStart.Date; d <= rangeEnd.Date; d = d.AddDays(1))
                {
                    var dayKey = ToDayOfWeekKey(d.DayOfWeek);
                    var dateStr = d.ToString("yyyy-MM-dd");
                    foreach (var tpl in templates.Where(t => t.DayOfWeek == dayKey))
                    {
                        var cls = classes.First(c => c.Id == tpl.ClassId);
                        if (d < cls.StartDate.Date || (cls.EndDate.HasValue && d > cls.EndDate.Value.Date))
                        {
                            continue;
                        }
                        if (existingKeys.Contains($"{tpl.ClassId}:{dateStr}:{tpl.StartTime}") ||
                            overriddenTemplateKeys.Contains($"{tpl.Id}:{dateStr}"))
                        {
                            continue;
                        }

                        items.Add(new CalendarSessionItemDto
                        {
                            Id = tpl.Id,
                            ClassId = tpl.ClassId,
                            ClassName = cls.Name,
                            ClassCode = cls.Code,
                            HskLevelId = cls.HskLevelId,
                            SessionDate = dateStr,
                            DayOfWeek = tpl.DayOfWeek,
                            StartTime = tpl.StartTime,
                            EndTime = tpl.EndTime,
                            Timezone = tpl.Timezone,
                            Status = "SCHEDULED",
                            LocationType = tpl.LocationType,
                            MeetingUrl = tpl.MeetingUrl,
                            RoomLocation = tpl.RoomLocation,
                            Topic = tpl.Topic,
                            Notes = tpl.Notes,
                            EnrolledStudentsCount = memberCounts.GetValueOrDefault(cls.Id, 0),
                            IsRecurringTemplate = true
                        });
                    }
                }
            }
        }

        return items.OrderBy(i => i.SessionDate).ThenBy(i => i.StartTime).ToList();
    }

    private async Task<IReadOnlyList<CalendarSessionItemDto>> MapSessionsAsync(
        IEnumerable<TeachingClassSchedule> sessions,
        IEnumerable<TeachingClass> classes,
        CancellationToken cancellationToken)
    {
        var sessionList = sessions.ToList();
        if (sessionList.Count == 0) return Array.Empty<CalendarSessionItemDto>();

        var classMap = classes.ToDictionary(c => c.Id);
        var classIds = classMap.Keys.ToList();
        var sessionIds = sessionList.Select(s => s.Id).ToList();
        var lessonIds = sessionList.Where(s => s.LessonPlanId.HasValue).Select(s => s.LessonPlanId!.Value).Distinct().ToList();

        var lessonTitles = lessonIds.Count > 0
            ? await _dbContext.TeacherLessonPlans
                .AsNoTracking()
                .Where(l => lessonIds.Contains(l.Id))
                .ToDictionaryAsync(l => l.Id, l => l.Title, cancellationToken)
            : new Dictionary<Guid, string>();

        var memberCounts = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Where(m => classIds.Contains(m.ClassId) && m.Status == "ACTIVE")
            .GroupBy(m => m.ClassId)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

        var attendanceCounts = await _dbContext.TeachingClassAttendances
            .AsNoTracking()
            .Where(a => a.ScheduleId.HasValue && sessionIds.Contains(a.ScheduleId.Value))
            .GroupBy(a => a.ScheduleId!.Value)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

        return sessionList.Select(s =>
        {
            var cls = classMap.GetValueOrDefault(s.ClassId);
            return new CalendarSessionItemDto
            {
                Id = s.Id,
                ClassId = s.ClassId,
                ClassName = cls?.Name ?? "Lớp học",
                ClassCode = cls?.Code ?? string.Empty,
                HskLevelId = cls?.HskLevelId ?? string.Empty,
                SessionDate = (s.SessionDate ?? DateTime.UtcNow).ToString("yyyy-MM-dd"),
                DayOfWeek = s.DayOfWeek,
                StartTime = s.StartTime,
                EndTime = s.EndTime,
                Timezone = s.Timezone,
                Status = s.Status,
                LocationType = s.LocationType,
                MeetingUrl = s.MeetingUrl,
                RoomLocation = s.RoomLocation,
                Topic = s.Topic,
                Notes = s.Notes,
                LessonPlanId = s.LessonPlanId,
                LessonPlanTitle = s.LessonPlanId.HasValue ? lessonTitles.GetValueOrDefault(s.LessonPlanId.Value) : null,
                RecurrenceGroupId = s.RecurrenceGroupId,
                RescheduledFromId = s.RescheduledFromId,
                CancelledReason = s.CancelledReason,
                EnrolledStudentsCount = memberCounts.GetValueOrDefault(s.ClassId, 0),
                AttendanceRecordedCount = attendanceCounts.GetValueOrDefault(s.Id, 0),
                IsRecurringTemplate = false
            };
        }).ToList();
    }

    private async Task NotifyClassStudentsAsync(
        TeachingClass cls,
        string title,
        string message,
        string type,
        string linkUrl,
        CancellationToken cancellationToken)
    {
        var studentIds = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Where(m => m.ClassId == cls.Id && m.Status == "ACTIVE")
            .Select(m => m.StudentId)
            .Distinct()
            .ToListAsync(cancellationToken);

        foreach (var sid in studentIds)
        {
            await _notificationService.CreateNotificationAsync(sid, title, message, type, linkUrl, cancellationToken);
        }
    }

    private static (DateTime Start, DateTime End) ResolveRange(DateTime? from, DateTime? to)
    {
        var nowVn = DateTime.UtcNow.AddHours(7).Date;
        var start = from?.Date ?? new DateTime(nowVn.Year, nowVn.Month, 1);
        var end = to?.Date ?? start.AddMonths(1).AddDays(-1);
        if (end < start) end = start.AddDays(30);
        if ((end - start).TotalDays > 120) end = start.AddDays(120);
        return (start, end);
    }

    private static void ValidateTimeRange(string startTime, string endTime)
    {
        if (!TimeSpan.TryParse(startTime.Trim(), out var startTs) || !TimeSpan.TryParse(endTime.Trim(), out var endTs))
        {
            throw new ArgumentException("Định dạng giờ bắt đầu hoặc kết thúc không hợp lệ (HH:mm).");
        }
        if (startTs >= endTs)
        {
            throw new ArgumentException("Giờ bắt đầu phải nhỏ hơn giờ kết thúc.");
        }
    }

    private static void EnsureNoOverlapWithTemplates(
        List<TeachingClassSchedule> existingSessions,
        List<TeachingClassSchedule> weeklyTemplates,
        List<TeachingClass> teacherClasses,
        HashSet<string> suppressedTemplateKeys,
        DateTime date,
        string startTime,
        string endTime,
        Guid? excludeSessionId)
    {
        EnsureNoOverlap(existingSessions, date, startTime, endTime, excludeSessionId);

        var newStart = TimeSpan.Parse(startTime.Trim());
        var newEnd = TimeSpan.Parse(endTime.Trim());
        var dayKey = ToDayOfWeekKey(date.DayOfWeek);
        var dateKey = date.ToString("yyyy-MM-dd");

        foreach (var tpl in weeklyTemplates.Where(t => t.DayOfWeek == dayKey))
        {
            if (suppressedTemplateKeys.Contains($"{tpl.Id}:{dateKey}")) continue;
            var cls = teacherClasses.FirstOrDefault(c => c.Id == tpl.ClassId);
            if (cls == null) continue;
            if (date.Date < cls.StartDate.Date || (cls.EndDate.HasValue && date.Date > cls.EndDate.Value.Date)) continue;
            if (!TimeSpan.TryParse(tpl.StartTime, out var sStart) || !TimeSpan.TryParse(tpl.EndTime, out var sEnd)) continue;

            if (newStart < sEnd && newEnd > sStart)
            {
                throw new InvalidOperationException($"Lịch bị trùng giờ vào ngày {date:dd/MM/yyyy} với lịch cố định của lớp {cls.Name} ({tpl.StartTime} - {tpl.EndTime}).");
            }
        }
    }

    private static void EnsureNoOverlap(
        List<TeachingClassSchedule> existingSessions,
        DateTime date,
        string startTime,
        string endTime,
        Guid? excludeSessionId)
    {
        var newStart = TimeSpan.Parse(startTime.Trim());
        var newEnd = TimeSpan.Parse(endTime.Trim());

        foreach (var s in existingSessions)
        {
            if (excludeSessionId.HasValue && s.Id == excludeSessionId.Value) continue;
            if (!s.SessionDate.HasValue || s.SessionDate.Value.Date != date.Date) continue;
            if (!TimeSpan.TryParse(s.StartTime, out var sStart) || !TimeSpan.TryParse(s.EndTime, out var sEnd)) continue;

            if (newStart < sEnd && newEnd > sStart)
            {
                throw new InvalidOperationException($"Lịch bị trùng giờ vào ngày {date:dd/MM/yyyy} với tiết học {s.StartTime} - {s.EndTime}.");
            }
        }
    }

    private static List<DateTime> BuildTargetDates(DateTime startDate, List<string>? repeatDaysOfWeek, DateTime? repeatUntilDate)
    {
        if (repeatDaysOfWeek == null || repeatDaysOfWeek.Count == 0 || !repeatUntilDate.HasValue || repeatUntilDate.Value <= startDate)
        {
            return new List<DateTime> { startDate };
        }

        var maxEnd = repeatUntilDate.Value > startDate.AddDays(180) ? startDate.AddDays(180) : repeatUntilDate.Value;
        var daySet = new HashSet<string>(repeatDaysOfWeek.Select(d => d.Trim().ToUpperInvariant()));
        var dates = new List<DateTime>();

        for (var cursor = startDate; cursor <= maxEnd; cursor = cursor.AddDays(1))
        {
            if (daySet.Contains(ToDayOfWeekKey(cursor.DayOfWeek)))
            {
                dates.Add(cursor);
            }
        }

        return dates.Count > 0 ? dates : new List<DateTime> { startDate };
    }

    private static string ToDayOfWeekKey(DayOfWeek dow) => dow switch
    {
        DayOfWeek.Monday => "MONDAY",
        DayOfWeek.Tuesday => "TUESDAY",
        DayOfWeek.Wednesday => "WEDNESDAY",
        DayOfWeek.Thursday => "THURSDAY",
        DayOfWeek.Friday => "FRIDAY",
        DayOfWeek.Saturday => "SATURDAY",
        DayOfWeek.Sunday => "SUNDAY",
        _ => "MONDAY"
    };

    private async Task SaveCalendarMutationWithConcurrencyGuardAsync(
        TeachingClass teachingClass,
        CancellationToken cancellationToken)
    {
        teachingClass.UpdatedAt = DateTime.UtcNow;

        if (!_dbContext.Database.IsRelational() || _dbContext.Database.CurrentTransaction != null)
        {
            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is DbUpdateConcurrencyException or DbUpdateException)
            {
                throw new ScheduleConflictException("Lịch giảng dạy đã bị thay đổi đồng thời. Vui lòng thử lại.", ex, "CONCURRENT_SCHEDULE_MODIFICATION");
            }
            return;
        }

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
                await tx.CommitAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is DbUpdateConcurrencyException or DbUpdateException)
            {
                await tx.RollbackAsync(cancellationToken);
                throw new ScheduleConflictException("Lịch giảng dạy đã bị thay đổi đồng thời. Vui lòng thử lại.", ex, "CONCURRENT_SCHEDULE_MODIFICATION");
            }
        });
    }
}
