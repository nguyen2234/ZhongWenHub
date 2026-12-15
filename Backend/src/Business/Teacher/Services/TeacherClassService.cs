using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Exceptions;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class TeacherClassService : ITeacherClassService
{
    private readonly ApplicationDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;
    private readonly ILogger<TeacherClassService> _logger;
    private readonly INotificationService? _notifications;
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<Guid, SemaphoreSlim> _classEnrollmentLocks = new();

    public TeacherClassService(
        ApplicationDbContext dbContext,
        ICurrentUserService currentUserService,
        ILogger<TeacherClassService> logger,
        INotificationService? notifications = null)
    {
        _dbContext = dbContext;
        _currentUserService = currentUserService;
        _logger = logger;
        _notifications = notifications;
    }

    private (Guid UserId, bool IsAdmin) GetCurrentUserInfo()
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);
        return (_currentUserService.UserId.Value, isAdmin);
    }

    public async Task<PagedResponse<ClassSummaryDto>> GetClassesAsync(ClassFilterDto filter, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        IQueryable<TeachingClass> query = _dbContext.TeachingClasses
            .AsNoTracking()
            .Include(c => c.Course)
            .Include(c => c.Schedules);

        if (!isAdmin)
        {
            query = query.Where(c => c.TeacherId == userId);
        }

        // Status filter
        if (!string.IsNullOrWhiteSpace(filter.Status) && !string.Equals(filter.Status, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var statusUpper = filter.Status.Trim().ToUpperInvariant();
            query = query.Where(c => c.Status == statusUpper);
        }
        else
        {
            // Default exclude archived unless explicitly requested
            query = query.Where(c => !c.IsArchived);
        }

        // HSK filter
        if (!string.IsNullOrWhiteSpace(filter.HskLevelId) && !string.Equals(filter.HskLevelId, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(c => c.HskLevelId == filter.HskLevelId.Trim());
        }

        // LocationType filter
        if (!string.IsNullOrWhiteSpace(filter.LocationType) && !string.Equals(filter.LocationType, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var locUpper = filter.LocationType.Trim().ToUpperInvariant();
            query = query.Where(c => c.LocationType == locUpper);
        }

        // Search
        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var s = filter.Search.Trim().ToLower();
            query = query.Where(c => c.Name.ToLower().Contains(s) || c.Code.ToLower().Contains(s) || c.Description.ToLower().Contains(s));
        }

        var totalItems = await query.CountAsync(cancellationToken);

        // Sorting
        var isAsc = string.Equals(filter.SortDirection, "asc", StringComparison.OrdinalIgnoreCase);
        query = (filter.SortField?.ToLowerInvariant()) switch
        {
            "name" => isAsc ? query.OrderBy(c => c.Name) : query.OrderByDescending(c => c.Name),
            "code" => isAsc ? query.OrderBy(c => c.Code) : query.OrderByDescending(c => c.Code),
            "status" => isAsc ? query.OrderBy(c => c.Status) : query.OrderByDescending(c => c.Status),
            "capacity" => isAsc ? query.OrderBy(c => c.Capacity) : query.OrderByDescending(c => c.Capacity),
            _ => isAsc ? query.OrderBy(c => c.StartDate) : query.OrderByDescending(c => c.StartDate),
        };

        var page = filter.Page < 1 ? 1 : filter.Page;
        var pageSize = filter.PageSize < 1 ? 10 : (filter.PageSize > 100 ? 100 : filter.PageSize);

        var pagedClasses = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var classIds = pagedClasses.Select(c => c.Id).ToList();

        // Count active members per class dynamically
        var memberCounts = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Where(m => classIds.Contains(m.ClassId) && m.Status == "ACTIVE")
            .GroupBy(m => m.ClassId)
            .Select(g => new { ClassId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ClassId, x => x.Count, cancellationToken);

        var dtos = pagedClasses.Select(c =>
        {
            var activeCount = memberCounts.GetValueOrDefault(c.Id, 0);
            return MapToSummaryDto(c, activeCount);
        }).ToList();

        return new PagedResponse<ClassSummaryDto>(dtos, totalItems, page, pageSize);
    }

    public async Task<ClassDetailDto> GetClassByIdAsync(Guid classId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var classEntity = await _dbContext.TeachingClasses
            .AsNoTracking()
            .Include(c => c.Teacher)
            .Include(c => c.Course)
            .Include(c => c.Schedules)
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (classEntity == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
        }

        if (!isAdmin && classEntity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền truy cập thông tin lớp học này.");
        }

        var members = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Where(m => m.ClassId == classId)
            .ToListAsync(cancellationToken);

        var totalMembers = members.Count;
        var activeMembers = members.Count(m => m.Status == "ACTIVE");
        var pausedMembers = members.Count(m => m.Status == "PAUSED");
        var droppedMembers = members.Count(m => m.Status == "DROPPED");

        var avgAttendance = activeMembers > 0
            ? members.Where(m => m.Status == "ACTIVE").Average(m => m.AttendanceRate)
            : 100.0;

        var (hskName, hskColor) = ResolveHskInfo(classEntity.HskLevelId);

        return new ClassDetailDto
        {
            ClassInfo = MapToTeachingClassDto(classEntity),
            HskLevelName = hskName,
            HskLevelColor = hskColor,
            CourseName = classEntity.Course?.Title,
            DerivedEnrollmentCount = activeMembers,
            DerivedAttendanceAverage = Math.Round(avgAttendance, 1),
            Schedules = classEntity.Schedules.Where(s => !s.SessionDate.HasValue).Select(MapToScheduleDto).ToList(),
            MembersSummary = new ClassMembersSummaryDto
            {
                Total = totalMembers,
                Active = activeMembers,
                Paused = pausedMembers,
                Dropped = droppedMembers
            }
        };
    }

    public async Task<TeachingClassDto> CreateClassAsync(CreateTeachingClassDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, _) = GetCurrentUserInfo();

        var normalizedCode = dto.Code?.Trim();
        if (string.IsNullOrWhiteSpace(normalizedCode))
        {
            var hskNumber = new string(dto.HskLevelId.Where(char.IsDigit).ToArray());
            var hskSegment = string.IsNullOrEmpty(hskNumber) ? "X" : hskNumber;
            do
            {
                normalizedCode = $"CLS-HSK{hskSegment}-{Guid.NewGuid():N}"[..17].ToUpperInvariant();
            }
            while (await _dbContext.TeachingClasses.AnyAsync(
                c => c.Code.ToLower() == normalizedCode.ToLower(), cancellationToken));
        }
        else if (await _dbContext.TeachingClasses.AnyAsync(
            c => c.Code.ToLower() == normalizedCode.ToLower(), cancellationToken))
        {
            throw new InvalidOperationException($"Mã lớp học '{normalizedCode}' đã tồn tại trong hệ thống.");
        }

        ValidateCourseDuration(dto.StartDate, dto.EndDate);
        ValidateSchedules(dto.Schedules);

        var classEntity = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = userId,
            Name = dto.Name.Trim(),
            Code = normalizedCode,
            Description = dto.Description?.Trim() ?? string.Empty,
            HskLevelId = dto.HskLevelId.Trim(),
            CourseId = dto.CourseId,
            Status = "UPCOMING",
            Capacity = dto.Capacity,
            StartDate = dto.StartDate,
            EndDate = dto.EndDate,
            LocationType = dto.LocationType.Trim().ToUpperInvariant(),
            MeetingUrl = string.IsNullOrWhiteSpace(dto.MeetingUrl) ? null : dto.MeetingUrl.Trim(),
            RoomLocation = string.IsNullOrWhiteSpace(dto.RoomLocation) ? null : dto.RoomLocation.Trim(),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        if (dto.Schedules != null && dto.Schedules.Count > 0)
        {
            foreach (var s in dto.Schedules)
            {
                classEntity.Schedules.Add(new TeachingClassSchedule
                {
                    Id = Guid.NewGuid(),
                    ClassId = classEntity.Id,
                    DayOfWeek = s.DayOfWeek.Trim().ToUpperInvariant(),
                    StartTime = s.StartTime.Trim(),
                    EndTime = s.EndTime.Trim(),
                    Timezone = string.IsNullOrWhiteSpace(s.Timezone) ? "Asia/Ho_Chi_Minh" : s.Timezone.Trim(),
                    LocationType = string.IsNullOrWhiteSpace(s.LocationType) ? classEntity.LocationType : s.LocationType.Trim().ToUpperInvariant(),
                    MeetingUrl = string.IsNullOrWhiteSpace(s.MeetingUrl) ? classEntity.MeetingUrl : s.MeetingUrl.Trim(),
                    RoomLocation = string.IsNullOrWhiteSpace(s.RoomLocation) ? classEntity.RoomLocation : s.RoomLocation.Trim(),
                    CreatedAt = DateTime.UtcNow
                });
            }
        }

        _dbContext.TeachingClasses.Add(classEntity);
        await _dbContext.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("Giáo viên {TeacherId} đã tạo thành công lớp học {ClassId} ({ClassCode})", userId, classEntity.Id, classEntity.Code);

        // Load teacher name for DTO without mutating entity tracking graph
        var teacherUser = await _dbContext.Users.AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.DisplayName, u.UserName })
            .FirstOrDefaultAsync(cancellationToken);
        var teacherName = string.IsNullOrWhiteSpace(teacherUser?.DisplayName)
            ? (teacherUser?.UserName ?? "Giáo viên")
            : teacherUser.DisplayName;

        return MapToTeachingClassDto(classEntity, teacherName);
    }

    public async Task<TeachingClassDto> UpdateClassAsync(Guid classId, UpdateTeachingClassDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var classEntity = await _dbContext.TeachingClasses
            .Include(c => c.Teacher)
            .Include(c => c.Course)
            .Include(c => c.Schedules)
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (classEntity == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
        }

        if (!isAdmin && classEntity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chỉnh sửa thông tin lớp học này.");
        }

        var isLinked = await _dbContext.TeachingPackages.AnyAsync(p => p.LinkedClassId == classId, cancellationToken);
        if (isLinked && (dto.Name.Trim() != classEntity.Name ||
            (dto.Description?.Trim() ?? string.Empty) != classEntity.Description ||
            dto.HskLevelId.Trim() != classEntity.HskLevelId || dto.CourseId != classEntity.CourseId ||
            dto.Capacity != classEntity.Capacity || dto.StartDate.Date != classEntity.StartDate.Date ||
            dto.EndDate?.Date != classEntity.EndDate?.Date))
        {
            throw new InvalidOperationException("Thông tin lớp liên kết được chỉnh sửa tại mục Lớp học và gửi duyệt lại.");
        }
        if (isLinked && string.Equals(dto.Status, "ARCHIVED", StringComparison.OrdinalIgnoreCase) && classEntity.Status != "ARCHIVED")
            throw new InvalidOperationException("Vui lòng lưu trữ lớp tại mục Lớp học.");

        ValidateCourseDuration(dto.StartDate, dto.EndDate);

        var activeEnrollmentCount = await _dbContext.TeachingClassMembers
            .CountAsync(m => m.ClassId == classId && m.Status == "ACTIVE", cancellationToken);
        if (dto.Capacity < activeEnrollmentCount)
        {
            throw new InvalidOperationException("Sĩ số tối đa không được nhỏ hơn số học viên đang theo học.");
        }
        var hasAnyMembers = await _dbContext.TeachingClassMembers
            .AnyAsync(m => m.ClassId == classId, cancellationToken);
        var canConfigureLinkedSchedule = isLinked && !classEntity.Schedules.Any(s => s.SessionDate.HasValue) &&
            (!classEntity.IsScheduleConfirmed || classEntity.Schedules.Count == 0);
        var isScheduleLocked = !canConfigureLinkedSchedule && (classEntity.IsScheduleConfirmed || hasAnyMembers);

        classEntity.Name = dto.Name.Trim();
        classEntity.Description = dto.Description?.Trim() ?? string.Empty;
        classEntity.HskLevelId = dto.HskLevelId.Trim();
        if (isScheduleLocked &&
            (dto.StartDate.Date != classEntity.StartDate.Date || dto.EndDate?.Date != classEntity.EndDate?.Date))
        {
            throw new ScheduleConflictException("Lịch giảng dạy chính thức đã được xác lập hoặc lớp đã có học viên tham gia, không thể thay đổi thời hạn lớp học.", "OFFICIAL_SCHEDULE_IMMUTABLE");
        }

        classEntity.CourseId = dto.CourseId;
        classEntity.Capacity = dto.Capacity;
        classEntity.StartDate = dto.StartDate;
        classEntity.EndDate = dto.EndDate;
        classEntity.LocationType = dto.LocationType.Trim().ToUpperInvariant();
        classEntity.MeetingUrl = string.IsNullOrWhiteSpace(dto.MeetingUrl) ? null : dto.MeetingUrl.Trim();
        classEntity.RoomLocation = string.IsNullOrWhiteSpace(dto.RoomLocation) ? null : dto.RoomLocation.Trim();
        classEntity.UpdatedAt = DateTime.UtcNow;

        if (!string.IsNullOrWhiteSpace(dto.Status))
        {
            classEntity.Status = dto.Status.Trim().ToUpperInvariant();
        }

        if (dto.Schedules != null)
        {
            if (isScheduleLocked)
            {
                throw new ScheduleConflictException("Lịch giảng dạy chính thức đã được xác lập hoặc lớp đã có học viên tham gia, không thể thay đổi.", "OFFICIAL_SCHEDULE_IMMUTABLE");
            }

            ValidateSchedules(dto.Schedules);
            if (canConfigureLinkedSchedule && dto.Schedules.Count > 0)
            {
                classEntity.IsScheduleConfirmed = false;
                classEntity.ScheduleConfirmedAt = null;
            }

            // Preserve dated calendar sessions & their attendance links; only replace null-date weekly templates
            var legacyTemplates = classEntity.Schedules.Where(s => !s.SessionDate.HasValue).ToList();
            await DetachScheduleAttendancesAsync(legacyTemplates, cancellationToken);
            _dbContext.TeachingClassSchedules.RemoveRange(legacyTemplates);
            foreach (var tpl in legacyTemplates)
            {
                classEntity.Schedules.Remove(tpl);
            }

            foreach (var s in dto.Schedules)
            {
                var newSchedule = new TeachingClassSchedule
                {
                    Id = Guid.NewGuid(),
                    ClassId = classEntity.Id,
                    DayOfWeek = s.DayOfWeek.Trim().ToUpperInvariant(),
                    StartTime = s.StartTime.Trim(),
                    EndTime = s.EndTime.Trim(),
                    Timezone = string.IsNullOrWhiteSpace(s.Timezone) ? "Asia/Ho_Chi_Minh" : s.Timezone.Trim(),
                    LocationType = string.IsNullOrWhiteSpace(s.LocationType) ? classEntity.LocationType : s.LocationType.Trim().ToUpperInvariant(),
                    MeetingUrl = string.IsNullOrWhiteSpace(s.MeetingUrl) ? classEntity.MeetingUrl : s.MeetingUrl.Trim(),
                    RoomLocation = string.IsNullOrWhiteSpace(s.RoomLocation) ? classEntity.RoomLocation : s.RoomLocation.Trim(),
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.TeachingClassSchedules.Add(newSchedule);
            }
        }

        await SaveClassMutationWithConcurrencyGuardAsync(cancellationToken);
        _logger.LogInformation("Lớp học {ClassId} ({ClassCode}) đã được cập nhật thành công.", classEntity.Id, classEntity.Code);

        return MapToTeachingClassDto(classEntity);
    }

    public async Task<bool> ArchiveClassAsync(Guid classId, CancellationToken cancellationToken = default)
    {
        var classLock = _classEnrollmentLocks.GetOrAdd(classId, _ => new SemaphoreSlim(1, 1));
        await classLock.WaitAsync(cancellationToken);
        try
        {
            await ArchiveClassCoreAsync(classId, cancellationToken);
            return true;
        }
        finally
        {
            classLock.Release();
        }
    }

    private async Task ArchiveClassCoreAsync(Guid classId, CancellationToken cancellationToken)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var isRelational = false;
        try { isRelational = _dbContext.Database.IsRelational(); } catch { }

        async Task ExecuteArchiveAsync()
        {
            await using var transaction = isRelational && _dbContext.Database.CurrentTransaction == null
                ? await _dbContext.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken)
                : null;

            var classEntity = await _dbContext.TeachingClasses.FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);
            if (classEntity == null)
            {
                throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
            }

            if (!isAdmin && classEntity.TeacherId != userId)
            {
                throw new UnauthorizedAccessException("Bạn không có quyền lưu trữ lớp học này.");
            }

            if (await _dbContext.TeachingPackages.AnyAsync(p => p.LinkedClassId == classId, cancellationToken))
                throw new InvalidOperationException("Vui lòng lưu trữ lớp tại mục Lớp học.");

            // PAUSED/SUSPENDED members remain enrolled; only terminal statuses end membership.
            var hasCurrentMembers = await _dbContext.TeachingClassMembers
                .AnyAsync(m => m.ClassId == classId && m.Status != "DROPPED" && m.Status != "COMPLETED" && m.Status != "REMOVED", cancellationToken);
            var isExpired = classEntity.EndDate.HasValue && classEntity.EndDate.Value.Date < DateTime.UtcNow.Date;
            if (!isExpired && hasCurrentMembers)
            {
                throw new InvalidOperationException("Chỉ có thể xóa lớp khi khóa học đã hết hạn hoặc không còn học viên đang theo học.");
            }

            // Archive is a soft delete. Learning history, attendance, submissions, and enrollment records remain intact.
            classEntity.Status = "ARCHIVED";
            classEntity.IsArchived = true;
            classEntity.ArchivedAt = DateTime.UtcNow;
            classEntity.UpdatedAt = DateTime.UtcNow;

            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction != null)
            {
                await transaction.CommitAsync(cancellationToken);
            }

            _logger.LogInformation("Lớp học {ClassId} ({ClassCode}) đã được chuyển sang trạng thái lưu trữ (ARCHIVED).", classEntity.Id, classEntity.Code);
        }

        if (isRelational && _dbContext.Database.CurrentTransaction == null)
        {
            var strategy = _dbContext.Database.CreateExecutionStrategy();
            await strategy.ExecuteAsync(ExecuteArchiveAsync);
            return;
        }

        await ExecuteArchiveAsync();
    }

    public async Task<IReadOnlyList<ClassMemberViewDto>> GetClassMembersAsync(Guid classId, string? search = null, string? statusFilter = null, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var classEntity = await _dbContext.TeachingClasses
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (classEntity == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
        }

        if (!isAdmin && classEntity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem danh sách thành viên lớp học này.");
        }

        IQueryable<TeachingClassMember> query = _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.Student)
            .Where(m => m.ClassId == classId);

        if (!string.IsNullOrWhiteSpace(statusFilter) && !string.Equals(statusFilter, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var sUpper = statusFilter.Trim().ToUpperInvariant();
            query = query.Where(m => m.Status == sUpper);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(m =>
                (m.Student.DisplayName != null && m.Student.DisplayName.ToLower().Contains(s)) ||
                (m.Student.Email != null && m.Student.Email.ToLower().Contains(s)) ||
                (m.Student.UserName != null && m.Student.UserName.ToLower().Contains(s)));
        }

        var members = await query
            .OrderByDescending(m => m.EnrolledAt)
            .ToListAsync(cancellationToken);

        return members.Select(m => new ClassMemberViewDto
        {
            Id = m.Id,
            ClassId = m.ClassId,
            StudentId = m.StudentId,
            StudentName = string.IsNullOrWhiteSpace(m.Student.DisplayName) ? (m.Student.UserName ?? "Học viên") : m.Student.DisplayName,
            StudentEmail = m.Student.Email ?? string.Empty,
            StudentAvatarUrl = m.Student.AvatarUrl,
            EnrolledAt = m.EnrolledAt,
            Status = m.Status,
            AttendanceRate = m.AttendanceRate,
            CompletedAssignmentsCount = m.CompletedAssignmentsCount,
            Notes = m.Notes
        }).ToList();
    }

    public async Task<ClassMemberViewDto> AddMemberAsync(Guid classId, AddClassMemberDto dto, CancellationToken cancellationToken = default)
    {
        var classLock = _classEnrollmentLocks.GetOrAdd(classId, _ => new SemaphoreSlim(1, 1));
        await classLock.WaitAsync(cancellationToken);
        try
        {
            var isRelational = false;
            try { isRelational = _dbContext.Database.IsRelational(); } catch { }

            async Task<ClassMemberViewDto> ExecuteAddMemberAsync()
            {
                await using var transaction = isRelational && _dbContext.Database.CurrentTransaction == null
                    ? await _dbContext.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken)
                    : null;

                try
            {
                var (userId, isAdmin) = GetCurrentUserInfo();

                var classEntity = await _dbContext.TeachingClasses.FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);
                if (classEntity == null)
                {
                    throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
                }

                if (!isAdmin && classEntity.TeacherId != userId)
                {
                    throw new UnauthorizedAccessException("Bạn không có quyền quản lý thành viên lớp học này.");
                }

                // Check class status: do not allow enrollment into ARCHIVED or COMPLETED classes
                if (classEntity.IsArchived || string.Equals(classEntity.Status, "ARCHIVED", StringComparison.OrdinalIgnoreCase) || string.Equals(classEntity.Status, "COMPLETED", StringComparison.OrdinalIgnoreCase))
                {
                    throw new InvalidOperationException("Không thể ghi danh vào lớp học đã kết thúc hoặc đã lưu trữ.");
                }

                await EnsureStandaloneClassMembershipAsync(classId, cancellationToken);

                // Capacity check inside serialized critical section
                var activeCount = await _dbContext.TeachingClassMembers
                    .CountAsync(m => m.ClassId == classId && m.Status == "ACTIVE", cancellationToken);

                if (activeCount >= classEntity.Capacity)
                {
                    throw new InvalidOperationException($"Lớp học đã đạt sĩ số tối đa ({classEntity.Capacity} học viên).");
                }

                // Find student account
                var identifier = dto.StudentIdentifier.Trim();
                Guid? parsedGuid = Guid.TryParse(identifier, out var g) ? g : null;

                var student = await _dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u =>
                    (parsedGuid.HasValue && u.Id == parsedGuid.Value) ||
                    (u.Email != null && u.Email.ToLower() == identifier.ToLower()) ||
                    (u.UserName != null && u.UserName.ToLower() == identifier.ToLower()), cancellationToken);

                if (student == null)
                {
                    throw new KeyNotFoundException($"Không tìm thấy tài khoản học viên với thông tin '{dto.StudentIdentifier}'.");
                }

                // Role verification: Only accounts with STUDENT role can be enrolled
                var isStudent = await (from ur in _dbContext.UserRoles
                                       join r in _dbContext.Roles on ur.RoleId equals r.Id
                                       where ur.UserId == student.Id && (r.NormalizedName == "STUDENT" || r.Name == "STUDENT")
                                       select ur).AnyAsync(cancellationToken);

                if (!isStudent)
                {
                    throw new InvalidOperationException($"Tài khoản '{student.UserName}' không phải là học viên (yêu cầu vai trò STUDENT).");
                }

                // Check duplicate enrollment
                var existingMember = await _dbContext.TeachingClassMembers
                    .FirstOrDefaultAsync(m => m.ClassId == classId && m.StudentId == student.Id, cancellationToken);

                if (existingMember != null)
                {
                    if (existingMember.Status == "ACTIVE")
                    {
                        throw new InvalidOperationException($"Học viên '{student.DisplayName ?? student.UserName}' đã là thành viên chính thức của lớp học.");
                    }

                    // Reactivate dropped or paused member
                    existingMember.Status = "ACTIVE";
                    existingMember.EnrolledAt = DateTime.UtcNow;
                    if (!string.IsNullOrWhiteSpace(dto.Notes))
                    {
                        existingMember.Notes = dto.Notes.Trim();
                    }

                    await _dbContext.SaveChangesAsync(cancellationToken);
                    if (transaction != null) await transaction.CommitAsync(cancellationToken);
                    _logger.LogInformation("Kích hoạt lại học viên {StudentId} vào lớp {ClassId}", student.Id, classId);

                    return new ClassMemberViewDto
                    {
                        Id = existingMember.Id,
                        ClassId = existingMember.ClassId,
                        StudentId = existingMember.StudentId,
                        StudentName = string.IsNullOrWhiteSpace(student.DisplayName) ? (student.UserName ?? "Học viên") : student.DisplayName,
                        StudentEmail = student.Email ?? string.Empty,
                        StudentAvatarUrl = student.AvatarUrl,
                        EnrolledAt = existingMember.EnrolledAt,
                        Status = existingMember.Status,
                        AttendanceRate = existingMember.AttendanceRate,
                        CompletedAssignmentsCount = existingMember.CompletedAssignmentsCount,
                        Notes = existingMember.Notes
                    };
                }

                var newMember = new TeachingClassMember
                {
                    Id = Guid.NewGuid(),
                    ClassId = classId,
                    StudentId = student.Id,
                    EnrolledAt = DateTime.UtcNow,
                    Status = "ACTIVE",
                    AttendanceRate = 100.0,
                    CompletedAssignmentsCount = 0,
                    Notes = dto.Notes?.Trim()
                };

                _dbContext.TeachingClassMembers.Add(newMember);
                await _dbContext.SaveChangesAsync(cancellationToken);
                if (transaction != null) await transaction.CommitAsync(cancellationToken);

                _logger.LogInformation("Thêm thành công học viên {StudentId} vào lớp {ClassId}", student.Id, classId);

                return new ClassMemberViewDto
                {
                    Id = newMember.Id,
                    ClassId = newMember.ClassId,
                    StudentId = newMember.StudentId,
                    StudentName = string.IsNullOrWhiteSpace(student.DisplayName) ? (student.UserName ?? "Học viên") : student.DisplayName,
                    StudentEmail = student.Email ?? string.Empty,
                    StudentAvatarUrl = student.AvatarUrl,
                    EnrolledAt = newMember.EnrolledAt,
                    Status = newMember.Status,
                    AttendanceRate = newMember.AttendanceRate,
                    CompletedAssignmentsCount = newMember.CompletedAssignmentsCount,
                    Notes = newMember.Notes
                };
            }
            catch
            {
                if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                _dbContext.ChangeTracker.Clear();
                throw;
            }
            }

            if (isRelational && _dbContext.Database.CurrentTransaction == null)
            {
                var strategy = _dbContext.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(ExecuteAddMemberAsync);
            }

            return await ExecuteAddMemberAsync();
        }
        finally
        {
            classLock.Release();
        }
    }

    public async Task<bool> RemoveMemberAsync(Guid classId, Guid studentId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var classEntity = await _dbContext.TeachingClasses.FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);
        if (classEntity == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
        }

        if (!isAdmin && classEntity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền quản lý thành viên lớp học này.");
        }

        await EnsureStandaloneClassMembershipAsync(classId, cancellationToken);

        var member = await _dbContext.TeachingClassMembers
            .FirstOrDefaultAsync(m => m.ClassId == classId && m.StudentId == studentId, cancellationToken);

        if (member == null)
        {
            throw new KeyNotFoundException("Không tìm thấy học viên tương ứng trong lớp học này.");
        }

        _dbContext.TeachingClassMembers.Remove(member);
        await _dbContext.SaveChangesAsync(cancellationToken);

        _logger.LogInformation("Đã xóa học viên {StudentId} khỏi lớp {ClassId}", studentId, classId);
        return true;
    }

    // Linked cohorts are populated by the canonical course enrollment/payment flow.
    private async Task EnsureStandaloneClassMembershipAsync(Guid classId, CancellationToken cancellationToken)
    {
        if (await _dbContext.TeachingPackages.AnyAsync(p => p.LinkedClassId == classId, cancellationToken))
            throw new InvalidOperationException("Lớp thuộc khóa học. Vui lòng quản lý ghi danh qua khóa học.");
    }

    public async Task<IReadOnlyList<ClassScheduleDto>> GetClassSchedulesAsync(Guid classId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var classEntity = await _dbContext.TeachingClasses
            .AsNoTracking()
            .Include(c => c.Schedules)
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (classEntity == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
        }

        if (!isAdmin && classEntity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem thời khóa biểu lớp học này.");
        }

        return classEntity.Schedules.Where(s => !s.SessionDate.HasValue).Select(MapToScheduleDto).ToList();
    }

    public async Task<IReadOnlyList<ClassScheduleDto>> UpdateClassSchedulesAsync(Guid classId, List<ClassScheduleDto> schedules, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var classEntity = await _dbContext.TeachingClasses
            .Include(c => c.Schedules)
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (classEntity == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
        }

        if (!isAdmin && classEntity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền cập nhật lịch học lớp này.");
        }

        var isLinked = await _dbContext.TeachingPackages.AnyAsync(p => p.LinkedClassId == classId, cancellationToken);
        var canConfigureLinkedSchedule = isLinked && !classEntity.Schedules.Any(s => s.SessionDate.HasValue) &&
            (!classEntity.IsScheduleConfirmed || classEntity.Schedules.Count == 0);
        if (classEntity.IsScheduleConfirmed && !canConfigureLinkedSchedule)
        {
            throw new ScheduleConflictException("Lịch giảng dạy chính thức đã được xác lập và không thể thay đổi.", "OFFICIAL_SCHEDULE_IMMUTABLE");
        }

        var hasAnyMembers = await _dbContext.TeachingClassMembers
            .AnyAsync(m => m.ClassId == classId, cancellationToken);
        if (hasAnyMembers && !canConfigureLinkedSchedule)
        {
            throw new ScheduleConflictException("Lớp đã có học viên chính thức tham gia, không thể chỉnh sửa cấu hình lịch.", "OFFICIAL_SCHEDULE_IMMUTABLE");
        }

        ValidateSchedules(schedules);
        if (canConfigureLinkedSchedule && schedules.Count > 0)
        {
            classEntity.IsScheduleConfirmed = false;
            classEntity.ScheduleConfirmedAt = null;
        }

        // Preserve dated calendar sessions & their attendance links; only replace null-date weekly templates
        var legacyTemplates = classEntity.Schedules.Where(s => !s.SessionDate.HasValue).ToList();
        await DetachScheduleAttendancesAsync(legacyTemplates, cancellationToken);
        _dbContext.TeachingClassSchedules.RemoveRange(legacyTemplates);
        foreach (var tpl in legacyTemplates)
        {
            classEntity.Schedules.Remove(tpl);
        }

        if (schedules != null)
        {
            foreach (var s in schedules)
            {
                var newSchedule = new TeachingClassSchedule
                {
                    Id = Guid.NewGuid(),
                    ClassId = classEntity.Id,
                    DayOfWeek = s.DayOfWeek.Trim().ToUpperInvariant(),
                    StartTime = s.StartTime.Trim(),
                    EndTime = s.EndTime.Trim(),
                    Timezone = string.IsNullOrWhiteSpace(s.Timezone) ? "Asia/Ho_Chi_Minh" : s.Timezone.Trim(),
                    LocationType = string.IsNullOrWhiteSpace(s.LocationType) ? classEntity.LocationType : s.LocationType.Trim().ToUpperInvariant(),
                    MeetingUrl = string.IsNullOrWhiteSpace(s.MeetingUrl) ? classEntity.MeetingUrl : s.MeetingUrl.Trim(),
                    RoomLocation = string.IsNullOrWhiteSpace(s.RoomLocation) ? classEntity.RoomLocation : s.RoomLocation.Trim(),
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.TeachingClassSchedules.Add(newSchedule);
            }
        }

        classEntity.UpdatedAt = DateTime.UtcNow;
        await SaveClassMutationWithConcurrencyGuardAsync(cancellationToken);

        _logger.LogInformation("Đã cập nhật {Count} buổi học cho lớp {ClassId}", classEntity.Schedules.Count, classId);
        return classEntity.Schedules.Where(s => !s.SessionDate.HasValue).Select(MapToScheduleDto).ToList();
    }

    public async Task<IReadOnlyList<ClassScheduleDto>> GenerateOfficialScheduleAsync(Guid classId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var classEntity = await _dbContext.TeachingClasses
            .Include(c => c.Schedules)
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (classEntity == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã định danh '{classId}'.");
        }

        if (!isAdmin && classEntity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xác lập lịch học lớp này.");
        }

        if (!classEntity.EndDate.HasValue || classEntity.EndDate.Value.Date < classEntity.StartDate.Date)
        {
            throw new ArgumentException("Lớp học phải có ngày kết thúc hợp lệ (>= ngày bắt đầu) để sinh lịch giảng dạy chính thức.");
        }

        if (classEntity.IsScheduleConfirmed)
        {
            await NotifyScheduleConfirmedAsync(classEntity, cancellationToken);
            return classEntity.Schedules
                .Where(s => s.SessionDate.HasValue)
                .OrderBy(s => s.SessionDate)
                .ThenBy(s => s.StartTime)
                .Select(MapToScheduleDto)
                .ToList();
        }

        var templates = classEntity.Schedules.Where(s => !s.SessionDate.HasValue).ToList();
        if (templates.Count == 0)
        {
            throw new ArgumentException("Lớp học chưa có cấu hình lịch đăng ký ban đầu.");
        }

        var existingKeys = new HashSet<string>(
            classEntity.Schedules
                .Where(s => s.SessionDate.HasValue)
                .Select(s => $"{s.SessionDate!.Value:yyyy-MM-dd}:{s.StartTime}"));

        var startDate = classEntity.StartDate.Date;
        var endDate = classEntity.EndDate.Value.Date;

        for (var date = startDate; date <= endDate; date = date.AddDays(1))
        {
            var dayKey = date.DayOfWeek.ToString().ToUpperInvariant();
            foreach (var tpl in templates.Where(t => t.DayOfWeek == dayKey))
            {
                var key = $"{date:yyyy-MM-dd}:{tpl.StartTime}";
                if (existingKeys.Contains(key))
                {
                    continue;
                }

                var session = new TeachingClassSchedule
                {
                    Id = Guid.NewGuid(),
                    ClassId = classEntity.Id,
                    SessionDate = date,
                    DayOfWeek = tpl.DayOfWeek,
                    StartTime = tpl.StartTime,
                    EndTime = tpl.EndTime,
                    Timezone = tpl.Timezone,
                    LocationType = tpl.LocationType,
                    MeetingUrl = tpl.MeetingUrl,
                    RoomLocation = tpl.RoomLocation,
                    Status = "SCHEDULED",
                    CreatedAt = DateTime.UtcNow
                };
                _dbContext.TeachingClassSchedules.Add(session);
                existingKeys.Add(key);
            }
        }

        classEntity.IsScheduleConfirmed = true;
        classEntity.ScheduleConfirmedAt = DateTime.UtcNow;
        classEntity.UpdatedAt = DateTime.UtcNow;

        if (_dbContext.Database.IsRelational())
        {
            async Task<List<ClassScheduleDto>> ExecuteConfirmAsync()
            {
                await using var transaction = _dbContext.Database.CurrentTransaction == null
                    ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
                    : null;
                try
                {
                    await _dbContext.SaveChangesAsync(cancellationToken);
                    if (transaction != null) await transaction.CommitAsync(cancellationToken);
                    return new List<ClassScheduleDto>();
                }
                catch (Exception ex) when (IsScheduleConfirmConcurrencyException(ex))
                {
                    if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                    _dbContext.ChangeTracker.Clear();

                    var confirmedInDb = await _dbContext.TeachingClasses
                        .AsNoTracking()
                        .Include(c => c.Schedules)
                        .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

                    if (confirmedInDb?.IsScheduleConfirmed == true)
                    {
                        return confirmedInDb.Schedules
                            .Where(s => s.SessionDate.HasValue)
                            .OrderBy(s => s.SessionDate)
                            .ThenBy(s => s.StartTime)
                            .Select(MapToScheduleDto)
                            .ToList();
                    }

                    throw new ScheduleConflictException("Xung đột đồng thời khi xác lập lịch giảng dạy chính thức.", ex, "CONCURRENT_SCHEDULE_CONFIRMATION");
                }
            }

            List<ClassScheduleDto> concurrentResult;
            if (_dbContext.Database.CurrentTransaction != null)
            {
                concurrentResult = await ExecuteConfirmAsync();
            }
            else
            {
                var strategy = _dbContext.Database.CreateExecutionStrategy();
                concurrentResult = await strategy.ExecuteAsync(ExecuteConfirmAsync);
            }

            if (concurrentResult.Count > 0)
            {
                await NotifyScheduleConfirmedAsync(classEntity, cancellationToken);
                return concurrentResult;
            }
        }
        else
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        await NotifyScheduleConfirmedAsync(classEntity, cancellationToken);
        _logger.LogInformation("Đã xác lập lịch giảng dạy chính thức cho lớp {ClassId}", classId);
        return classEntity.Schedules
            .Where(s => s.SessionDate.HasValue)
            .OrderBy(s => s.SessionDate)
            .ThenBy(s => s.StartTime)
            .Select(MapToScheduleDto)
            .ToList();
    }

    private async Task NotifyScheduleConfirmedAsync(TeachingClass cls, CancellationToken cancellationToken)
    {
        if (_notifications == null) return;
        var studentIds = await _dbContext.TeachingClassMembers.AsNoTracking()
            .Where(m => m.ClassId == cls.Id && m.Status == "ACTIVE")
            .Select(m => m.StudentId).Distinct().ToListAsync(cancellationToken);
        foreach (var studentId in studentIds)
        {
            await _notifications.CreateIdempotentNotificationAsync(
                studentId, $"class-schedule-confirmed:{cls.Id}", "Lịch học đã được xác nhận",
                $"Lịch học chính thức của lớp {cls.Name} đã được xác nhận.",
                "INFO", "/classes", cancellationToken);
        }
    }

    public async Task<TeacherDashboardDto> GetDashboardAsync(TeacherDashboardFilterDto? filter = null, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        filter ??= new TeacherDashboardFilterDto();

        var vnZone = ResolveVietnamTimeZone();
        var nowUtc = DateTime.UtcNow;
        var nowVn = TimeZoneInfo.ConvertTimeFromUtc(nowUtc, vnZone);
        var todayVn = nowVn.Date;

        var (rangeStartVn, rangeEndVn) = ResolveDashboardDateRange(filter, todayVn);
        var rangeStartUtc = TimeZoneInfo.ConvertTimeToUtc(rangeStartVn, vnZone);
        var rangeEndUtc = TimeZoneInfo.ConvertTimeToUtc(rangeEndVn, vnZone);

        var teacherUser = await _dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);
        var teacherName = string.IsNullOrWhiteSpace(teacherUser?.DisplayName) ? (teacherUser?.UserName ?? "Giáo viên") : teacherUser.DisplayName;
        var teacherEmail = teacherUser?.Email ?? string.Empty;

        // Query teacher classes (apply optional Status & ClassId filter)
        IQueryable<TeachingClass> classQuery = _dbContext.TeachingClasses
            .AsNoTracking()
            .Include(c => c.Course)
            .Include(c => c.Schedules)
            .Where(c => !c.IsArchived);

        if (!isAdmin)
        {
            classQuery = classQuery.Where(c => c.TeacherId == userId);
        }

        if (filter.ClassId.HasValue)
        {
            classQuery = classQuery.Where(c => c.Id == filter.ClassId.Value);
        }

        if (!string.IsNullOrWhiteSpace(filter.Status) && !string.Equals(filter.Status, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var statusUpper = filter.Status.Trim().ToUpperInvariant();
            classQuery = classQuery.Where(c => c.Status == statusUpper);
        }
        else
        {
            classQuery = classQuery.Where(c => c.Status == "ACTIVE" || c.Status == "UPCOMING");
        }

        var classes = await classQuery.ToListAsync(cancellationToken);
        var activeClasses = classes.Where(c => c.Status == "ACTIVE").ToList();
        var classIds = classes.Select(c => c.Id).ToList();

        // Count enrolled students across filtered classes
        var memberCounts = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Where(m => classIds.Contains(m.ClassId) && m.Status == "ACTIVE")
            .GroupBy(m => m.ClassId)
            .Select(g => new { ClassId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ClassId, x => x.Count, cancellationToken);

        var totalEnrolledStudents = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Where(m => classIds.Contains(m.ClassId) && m.Status == "ACTIVE")
            .Select(m => m.StudentId)
            .Distinct()
            .CountAsync(cancellationToken);

        // Calculate weekly teaching hours from current Vietnam week's active occurrences
        var diffFromMonday = ((int)todayVn.DayOfWeek + 6) % 7;
        var weekStartVn = todayVn.AddDays(-diffFromMonday);
        var weekEndVn = weekStartVn.AddDays(6);
        double weeklyHours = 0;
        foreach (var cls in activeClasses)
        {
            var datedInWeek = cls.Schedules.Where(s => s.SessionDate.HasValue && s.SessionDate.Value.Date >= weekStartVn && s.SessionDate.Value.Date <= weekEndVn).ToList();
            var suppressedSet = new HashSet<string>(datedInWeek.Where(s => s.RescheduledFromId.HasValue).Select(s => $"{s.RescheduledFromId!.Value}:{s.SessionDate!.Value:yyyy-MM-dd}"));
            var exactSet = new HashSet<string>(datedInWeek.Select(s => $"{s.SessionDate!.Value:yyyy-MM-dd}:{s.StartTime}"));

            foreach (var sch in datedInWeek.Where(s => s.Status != "CANCELLED"))
            {
                if (TimeSpan.TryParse(sch.StartTime, out var startTs) && TimeSpan.TryParse(sch.EndTime, out var endTs) && endTs > startTs)
                {
                    weeklyHours += (endTs - startTs).TotalHours;
                }
            }

            foreach (var tpl in cls.Schedules.Where(s => !s.SessionDate.HasValue))
            {
                if (!TimeSpan.TryParse(tpl.StartTime, out var startTs) || !TimeSpan.TryParse(tpl.EndTime, out var endTs) || endTs <= startTs) continue;
                var targetDow = ParseDayOfWeek(tpl.DayOfWeek);
                for (var d = weekStartVn; d <= weekEndVn; d = d.AddDays(1))
                {
                    if (d.DayOfWeek != targetDow) continue;
                    if (d < cls.StartDate.Date || (cls.EndDate.HasValue && d > cls.EndDate.Value.Date)) continue;
                    if (suppressedSet.Contains($"{tpl.Id}:{d:yyyy-MM-dd}") || exactSet.Contains($"{d:yyyy-MM-dd}:{tpl.StartTime}")) continue;
                    weeklyHours += (endTs - startTs).TotalHours;
                }
            }
        }

        var upcomingSessions = BuildUpcomingSessions(activeClasses, memberCounts);
        var activeSummaries = activeClasses.Select(c => MapToSummaryDto(c, memberCounts.GetValueOrDefault(c.Id, 0))).ToList();

        // Assignments scoped to teacher (and optional ClassId)
        IQueryable<TeachingAssignment> assignmentQuery = _dbContext.TeachingAssignments
            .AsNoTracking()
            .Include(a => a.Targets)
            .Where(a => a.Status != "ARCHIVED");

        if (!isAdmin)
        {
            assignmentQuery = assignmentQuery.Where(a => a.TeacherId == userId);
        }

        if (filter.ClassId.HasValue)
        {
            var cid = filter.ClassId.Value;
            assignmentQuery = assignmentQuery.Where(a => a.Targets.Any(t => t.ClassId == cid));
        }

        var assignments = await assignmentQuery.ToListAsync(cancellationToken);
        var assignmentIds = assignments.Select(a => a.Id).ToList();
        var activeAssignmentsCount = assignments.Count(a => a.Status == "PUBLISHED");

        // Submissions scoped to filtered assignments & date range
        IQueryable<StudentAssignmentSubmission> subBaseQuery = _dbContext.StudentAssignmentSubmissions
            .AsNoTracking()
            .Include(s => s.Student)
            .Include(s => s.Assignment)
            .Include(s => s.TeachingClass)
            .Where(s => assignmentIds.Contains(s.AssignmentId));

        if (filter.ClassId.HasValue)
        {
            subBaseQuery = subBaseQuery.Where(s => s.ClassId == filter.ClassId.Value);
        }

        var allSubmissions = await subBaseQuery.ToListAsync(cancellationToken);
        var rangedSubmissions = allSubmissions
            .Where(s =>
            {
                var ts = s.SubmittedAt ?? s.CreatedAt;
                return ts >= rangeStartUtc && ts <= rangeEndUtc;
            })
            .ToList();

        var pendingList = allSubmissions
            .Where(s => s.Status == "SUBMITTED" || s.Status == "GRADING")
            .OrderByDescending(s => s.SubmittedAt ?? s.CreatedAt)
            .ToList();

        var completedCount = rangedSubmissions.Count(s => s.Status == "SUBMITTED" || s.Status == "GRADING" || s.Status == "GRADED" || s.Status == "LATE");
        var inProgressCount = rangedSubmissions.Count(s => s.Status == "IN_PROGRESS");

        // Expected total submissions across published assignments' class targets (same cohort for numerator & denominator)
        var publishedAssignments = assignments.Where(a => a.Status == "PUBLISHED").ToList();
        var publishedAssignmentIds = new HashSet<Guid>(publishedAssignments.Select(a => a.Id));
        var expectedTargets = 0;
        foreach (var a in publishedAssignments)
        {
            var targetClassIds = a.Targets.Select(t => t.ClassId).Distinct().ToList();
            if (filter.ClassId.HasValue)
            {
                targetClassIds = targetClassIds.Where(id => id == filter.ClassId.Value).ToList();
            }
            var classStudents = targetClassIds.Sum(cid => memberCounts.GetValueOrDefault(cid, 0));
            expectedTargets += classStudents;
        }

        var cohortCompletedPairs = rangedSubmissions
            .Where(s => publishedAssignmentIds.Contains(s.AssignmentId) && (s.Status == "SUBMITTED" || s.Status == "GRADING" || s.Status == "GRADED" || s.Status == "LATE"))
            .Select(s => new { s.AssignmentId, s.ClassId, s.StudentId })
            .Distinct()
            .Count();

        var completionRate = expectedTargets > 0
            ? Math.Min(100.0, Math.Round((double)cohortCompletedPairs / expectedTargets * 100.0, 1))
            : (rangedSubmissions.Count > 0 ? Math.Round((double)completedCount / rangedSubmissions.Count * 100.0, 1) : 0.0);

        // Pending Package Enrollments
        IQueryable<TeachingPackageEnrollment> enrollQuery = _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .Include(e => e.Package)
            .Include(e => e.Student);

        if (!isAdmin)
        {
            enrollQuery = enrollQuery.Where(e => e.Package != null && e.Package.TeacherId == userId);
        }

        var allEnrollments = await enrollQuery.ToListAsync(cancellationToken);
        var pendingEnrollments = allEnrollments
            .Where(e => e.Status == "PENDING")
            .OrderByDescending(e => e.CreatedAt)
            .Take(8)
            .Select(e => new PendingPackageEnrollmentItemDto
            {
                EnrollmentId = e.Id,
                PackageId = e.PackageId,
                PackageTitle = e.Package?.Title ?? "Gói dạy học",
                StudentId = e.StudentId,
                StudentName = string.IsNullOrWhiteSpace(e.Student?.DisplayName) ? (e.Student?.UserName ?? "Học viên") : e.Student.DisplayName,
                AgreedPriceVnd = e.Package?.FeeVnd ?? 0m,
                CreatedAt = e.CreatedAt
            })
            .ToList();
        var pendingEnrollmentCount = allEnrollments.Count(e => e.Status == "PENDING");

        // Open support tickets created by this teacher
        var supportTickets = await _dbContext.SupportTickets
            .AsNoTracking()
            .Where(t => t.StudentId == userId && t.Status != "CLOSED" && t.Status != "RESOLVED")
            .OrderByDescending(t => t.UpdatedAt ?? t.CreatedAt)
            .Take(6)
            .ToListAsync(cancellationToken);

        var openSupportItems = supportTickets.Select(t => new TeacherSupportSummaryItemDto
        {
            TicketId = t.Id,
            TicketCode = t.TicketCode,
            Subject = t.Subject,
            Status = t.Status,
            UpdatedAt = t.UpdatedAt ?? t.CreatedAt
        }).ToList();

        // At-risk students (avg score < 60% on graded submissions, or attendance rate < 70%)
        var atRiskStudents = await BuildAtRiskStudentsAsync(classIds, classes, allSubmissions, cancellationToken);

        // Upcoming due assignments (next 14 days, scoped to filtered ClassId)
        var upcomingDueAssignments = publishedAssignments
            .SelectMany(a => a.Targets
                .Where(t => (!filter.ClassId.HasValue || t.ClassId == filter.ClassId.Value)
                    && t.DueDate.HasValue && t.DueDate.Value >= nowUtc.AddDays(-1) && t.DueDate.Value <= nowUtc.AddDays(14))
                .Select(t => new { Assignment = a, Target = t }))
            .OrderBy(x => x.Target.DueDate)
            .Take(6)
            .Select(x =>
            {
                var cid = x.Target.ClassId;
                var clsName = classes.FirstOrDefault(c => c.Id == cid)?.Name ?? "Lớp học";
                var targetCount = memberCounts.GetValueOrDefault(cid, 0);
                var subCount = allSubmissions.Count(s => s.AssignmentId == x.Assignment.Id && s.ClassId == cid && s.Status != "IN_PROGRESS");
                return new UpcomingDueAssignmentDto
                {
                    Id = x.Assignment.Id,
                    Title = x.Assignment.Title,
                    ClassId = cid,
                    ClassName = clsName,
                    DueDate = x.Target.DueDate,
                    SubmittedCount = subCount,
                    TargetCount = targetCount
                };
            })
            .ToList();

        // Charts: Time series + Class performance
        var timeSeries = BuildDashboardTimeSeries(rangeStartVn, rangeEndVn, vnZone, assignments, rangedSubmissions, allEnrollments);
        var classPerformance = classes.Select(c =>
        {
            var clsSubs = rangedSubmissions.Where(s => s.ClassId == c.Id).ToList();
            var graded = clsSubs.Where(s => s.Status == "GRADED" && s.IsResultPublished && s.MaxScore > 0).ToList();
            double? avgPct = graded.Count > 0
                ? Math.Round(graded.Average(s => (s.Score / s.MaxScore) * 100.0), 1)
                : null;
            var stuCount = memberCounts.GetValueOrDefault(c.Id, 0);
            var clsPublishedCount = publishedAssignments.Count(a => a.Targets.Any(t => t.ClassId == c.Id));
            var expectedClassSubs = stuCount * clsPublishedCount;
            var clsSubmittedPairs = allSubmissions
                .Where(s => s.ClassId == c.Id && s.Status != "IN_PROGRESS")
                .Select(s => new { s.AssignmentId, s.StudentId })
                .Distinct()
                .Count();
            var clsCompRate = expectedClassSubs > 0
                ? Math.Min(100.0, Math.Round((double)clsSubmittedPairs / expectedClassSubs * 100.0, 1))
                : 0.0;
            return new TeacherClassPerformanceBarDto
            {
                ClassId = c.Id,
                ClassName = c.Name,
                ClassCode = c.Code,
                StudentCount = stuCount,
                AverageScore = avgPct,
                CompletionRate = clsCompRate
            };
        }).ToList();

        var quickActions = new List<TeacherQuickActionDto>
        {
            new() { Id = "qa-calendar", Label = "Lịch giảng dạy", Description = "Xem lịch dạy và buổi học sắp tới", Path = "/management/teacher/calendar", IconName = "calendar" },
            new() { Id = "qa-lessons", Label = "Soạn bài giảng", Description = "Soạn bài thủ công hoặc với AI", Path = "/management/teacher/lessons", IconName = "lessons" },
            new() { Id = "qa-assignments", Label = "Giao bài tập", Description = "Tạo đề từ bài giảng hoặc ngân hàng", Path = "/management/teacher/assignments", IconName = "assignments" },
            new() { Id = "qa-grading", Label = "Chấm điểm & nhận xét", Description = "Chấm bài nộp và trả kết quả", Path = "/management/teacher/grading", IconName = "submissions", Badge = pendingList.Count > 0 ? pendingList.Count.ToString() : null }
        };

        var pendingSubmissions = pendingList.Take(8).Select(s =>
        {
            var studentName = string.IsNullOrWhiteSpace(s.Student?.DisplayName)
                ? (s.Student?.UserName ?? "Học viên")
                : s.Student.DisplayName;

            return new DemoSubmissionItemDto
            {
                Id = s.Id.ToString(),
                AssignmentId = s.AssignmentId.ToString(),
                AssignmentTitle = s.Assignment.Title,
                ClassId = s.ClassId.ToString(),
                ClassName = s.TeachingClass?.Name ?? "Lớp học",
                StudentId = s.StudentId.ToString(),
                StudentName = studentName,
                StudentAvatarUrl = s.Student?.AvatarUrl,
                SubmittedAt = (s.SubmittedAt ?? s.CreatedAt).ToString("yyyy-MM-dd HH:mm"),
                SubmittedTimeAgo = FormatTimeAgo(s.SubmittedAt ?? s.CreatedAt),
                Status = s.Status,
                Score = s.Score
            };
        }).ToList();

        var recentActivities = pendingList.Take(6).Select(s => new RecentClassActivityDto
        {
            Id = $"act-sub-{s.Id}",
            Timestamp = (s.SubmittedAt ?? s.CreatedAt).ToString("yyyy-MM-dd HH:mm"),
            TimeAgo = FormatTimeAgo(s.SubmittedAt ?? s.CreatedAt),
            Type = "SUBMISSION",
            Title = "Bài nộp mới",
            Description = $"{(string.IsNullOrWhiteSpace(s.Student?.DisplayName) ? (s.Student?.UserName ?? "Học viên") : s.Student.DisplayName)} đã nộp bài '{s.Assignment.Title}'",
            ClassId = s.ClassId.ToString()
        }).ToList();

        var totalClassesCount = await _dbContext.TeachingClasses
            .AsNoTracking()
            .CountAsync(c => (isAdmin || c.TeacherId == userId), cancellationToken);

        var pendingPackageApprovalsCount = await _dbContext.TeachingPackages
            .AsNoTracking()
            .CountAsync(p => (isAdmin || p.TeacherId == userId) && p.Status == "PENDING_APPROVAL", cancellationToken);

        var unreadNotificationsCount = await _dbContext.UserNotifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead, cancellationToken);

        var publishedResultsCount = allSubmissions.Count(s => s.Status == "GRADED" && s.IsResultPublished);

        var dashAttendances = classIds.Count > 0
            ? await _dbContext.TeachingClassAttendances
                .AsNoTracking()
                .Where(a => classIds.Contains(a.ClassId))
                .Select(a => a.Status)
                .ToListAsync(cancellationToken)
            : new List<string>();
        double? avgAttendanceRate = dashAttendances.Count > 0
            ? Math.Round((double)dashAttendances.Count(st => st == "PRESENT" || st == "LATE" || st == "EXCUSED") / dashAttendances.Count * 100.0, 1)
            : null;

        return new TeacherDashboardDto
        {
            TeacherId = userId,
            TeacherName = teacherName,
            TeacherEmail = teacherEmail,
            FilterStartUtc = rangeStartUtc,
            FilterEndUtc = rangeEndUtc,
            Metrics = new TeacherKpiMetricsDto
            {
                TotalClassesCount = totalClassesCount,
                ActiveClassesCount = activeClasses.Count,
                TotalEnrolledStudents = totalEnrolledStudents,
                UpcomingSessionsCount = upcomingSessions.Count,
                ActiveAssignmentsCount = activeAssignmentsCount,
                PendingSubmissionsCount = pendingList.Count,
                PublishedResultsCount = publishedResultsCount,
                AssignmentCompletionRate = completionRate,
                AverageAttendanceRate = avgAttendanceRate,
                PendingPackageEnrollmentsCount = pendingEnrollmentCount,
                PendingPackageApprovalsCount = pendingPackageApprovalsCount,
                AtRiskStudentsCount = atRiskStudents.Count,
                UnreadSupportCount = openSupportItems.Count,
                UnreadNotificationsCount = unreadNotificationsCount,
                WeeklyTeachingHours = Math.Round(weeklyHours, 1)
            },
            Charts = new TeacherDashboardChartsDto
            {
                TimeSeries = timeSeries,
                ClassPerformance = classPerformance,
                CompletedSubmissions = completedCount,
                InProgressSubmissions = inProgressCount,
                PendingGradingSubmissions = pendingList.Count
            },
            UpcomingSessions = upcomingSessions,
            ActiveClasses = activeSummaries,
            UpcomingDueAssignments = upcomingDueAssignments,
            PendingSubmissions = pendingSubmissions,
            PendingEnrollments = pendingEnrollments,
            AtRiskStudents = atRiskStudents,
            OpenSupportTickets = openSupportItems,
            RecentActivities = recentActivities,
            QuickActions = quickActions
        };
    }

    private static TimeZoneInfo ResolveVietnamTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");
        }
        catch
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById("SE Asia Standard Time");
            }
            catch
            {
                return TimeZoneInfo.CreateCustomTimeZone("ICT", TimeSpan.FromHours(7), "Indochina Time", "Indochina Time");
            }
        }
    }

    private static (DateTime StartVn, DateTime EndVn) ResolveDashboardDateRange(TeacherDashboardFilterDto filter, DateTime todayVn)
    {
        var endVn = todayVn.AddDays(1).AddTicks(-1);
        return (filter.Range?.ToLowerInvariant()) switch
        {
            "today" => (todayVn, endVn),
            "7d" => (todayVn.AddDays(-6), endVn),
            "90d" => (todayVn.AddDays(-89), endVn),
            "custom" when filter.StartDate.HasValue && filter.EndDate.HasValue =>
                (filter.StartDate.Value.Date, filter.EndDate.Value.Date.AddDays(1).AddTicks(-1)),
            _ => (todayVn.AddDays(-29), endVn),
        };
    }

    private static List<TeacherDashboardTimePointDto> BuildDashboardTimeSeries(
        DateTime rangeStartVn,
        DateTime rangeEndVn,
        TimeZoneInfo vnZone,
        List<TeachingAssignment> assignments,
        List<StudentAssignmentSubmission> submissions,
        List<TeachingPackageEnrollment> enrollments)
    {
        var totalDays = Math.Max(1, (int)(rangeEndVn.Date - rangeStartVn.Date).TotalDays + 1);
        var stepDays = totalDays > 35 ? Math.Max(1, totalDays / 12) : 1;
        var points = new List<TeacherDashboardTimePointDto>();

        for (var cursor = rangeStartVn.Date; cursor <= rangeEndVn.Date; cursor = cursor.AddDays(stepDays))
        {
            var bucketEnd = cursor.AddDays(stepDays).AddTicks(-1);
            if (bucketEnd > rangeEndVn) bucketEnd = rangeEndVn;

            var bucketSubs = submissions.Where(s =>
            {
                var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(s.SubmittedAt ?? s.CreatedAt, DateTimeKind.Utc), vnZone);
                return local >= cursor && local <= bucketEnd;
            }).ToList();

            var bucketAssignments = assignments.Count(a =>
            {
                var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(a.CreatedAt, DateTimeKind.Utc), vnZone);
                return local >= cursor && local <= bucketEnd;
            });

            var bucketEnrollments = enrollments.Count(e =>
            {
                var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(e.CreatedAt, DateTimeKind.Utc), vnZone);
                return local >= cursor && local <= bucketEnd;
            });

            var graded = bucketSubs.Where(s => s.Status == "GRADED" && s.IsResultPublished && s.MaxScore > 0).ToList();
            double? avgScore = graded.Count > 0
                ? Math.Round(graded.Average(s => (s.Score / s.MaxScore) * 100.0), 1)
                : null;

            points.Add(new TeacherDashboardTimePointDto
            {
                DateKey = cursor.ToString("yyyy-MM-dd"),
                DateLabel = stepDays > 1 ? $"{cursor:dd/MM}" : cursor.ToString("dd/MM"),
                AssignmentsAssigned = bucketAssignments,
                SubmissionsCount = bucketSubs.Count,
                AverageScore = avgScore,
                PackageEnrollments = bucketEnrollments,
                LearningActivities = bucketSubs.Count + bucketEnrollments
            });
        }

        return points;
    }

    private async Task<List<AtRiskStudentItemDto>> BuildAtRiskStudentsAsync(
        List<Guid> classIds,
        List<TeachingClass> classes,
        List<StudentAssignmentSubmission> allSubmissions,
        CancellationToken cancellationToken)
    {
        if (classIds.Count == 0) return new List<AtRiskStudentItemDto>();

        var members = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.Student)
            .Where(m => classIds.Contains(m.ClassId) && m.Status == "ACTIVE")
            .ToListAsync(cancellationToken);

        var attendances = await _dbContext.TeachingClassAttendances
            .AsNoTracking()
            .Where(a => classIds.Contains(a.ClassId))
            .ToListAsync(cancellationToken);

        var atRisk = new List<AtRiskStudentItemDto>();
        foreach (var m in members)
        {
            var stuSubs = allSubmissions
                .Where(s => s.StudentId == m.StudentId && s.ClassId == m.ClassId && s.Status == "GRADED" && s.IsResultPublished && s.MaxScore > 0)
                .ToList();
            double? avgPct = stuSubs.Count >= 1
                ? Math.Round(stuSubs.Average(s => (s.Score / s.MaxScore) * 100.0), 1)
                : null;

            var stuAtt = attendances.Where(a => a.StudentId == m.StudentId && a.ClassId == m.ClassId).ToList();
            double? attRate = stuAtt.Count >= 2
                ? Math.Round((double)stuAtt.Count(a => a.Status == "PRESENT" || a.Status == "LATE") / stuAtt.Count * 100.0, 1)
                : null;

            var lowScore = avgPct.HasValue && avgPct.Value < 60.0;
            var lowAtt = attRate.HasValue && attRate.Value < 70.0;
            if (!lowScore && !lowAtt) continue;

            var reasons = new List<string>();
            if (lowScore) reasons.Add($"Điểm TB {avgPct}% (< 60%)");
            if (lowAtt) reasons.Add($"Chuyên cần {attRate}% (< 70%)");

            var clsName = classes.FirstOrDefault(c => c.Id == m.ClassId)?.Name ?? "Lớp học";
            var stuName = string.IsNullOrWhiteSpace(m.Student?.DisplayName) ? (m.Student?.UserName ?? "Học viên") : m.Student.DisplayName;

            atRisk.Add(new AtRiskStudentItemDto
            {
                StudentId = m.StudentId,
                StudentName = stuName,
                ClassId = m.ClassId,
                ClassName = clsName,
                AverageScore = avgPct,
                AttendanceRate = attRate,
                Reason = string.Join(" · ", reasons)
            });
        }

        return atRisk.OrderBy(a => a.AverageScore ?? 100).Take(8).ToList();
    }

    public async Task<TeacherClassStatsDto> GetClassStatsAsync(CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        IQueryable<TeachingClass> baseQuery = _dbContext.TeachingClasses.AsNoTracking();
        if (!isAdmin)
        {
            baseQuery = baseQuery.Where(c => c.TeacherId == userId);
        }

        var totalClasses = await baseQuery.CountAsync(cancellationToken);
        var activeCount = await baseQuery.CountAsync(c => c.Status == "ACTIVE" && !c.IsArchived, cancellationToken);
        var upcomingCount = await baseQuery.CountAsync(c => c.Status == "UPCOMING" && !c.IsArchived, cancellationToken);
        var archivedCount = await baseQuery.CountAsync(c => c.IsArchived || c.Status == "ARCHIVED", cancellationToken);

        var classIds = baseQuery.Select(c => c.Id);
        var totalStudents = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Where(m => classIds.Contains(m.ClassId) && m.Status == "ACTIVE")
            .CountAsync(cancellationToken);

        return new TeacherClassStatsDto
        {
            TotalClasses = totalClasses,
            ActiveCount = activeCount,
            UpcomingCount = upcomingCount,
            ArchivedCount = archivedCount,
            TotalStudents = totalStudents
        };
    }

    public async Task<IReadOnlyList<StudentEnrolledClassDto>> GetMyEnrolledClassesAsync(CancellationToken cancellationToken = default)
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        var studentId = _currentUserService.UserId.Value;

        var enrolled = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.TeachingClass)
                .ThenInclude(c => c.Teacher)
            .Where(m => m.StudentId == studentId && m.Status == "ACTIVE" && !m.TeachingClass.IsArchived)
            .OrderByDescending(m => m.EnrolledAt)
            .Select(m => new StudentEnrolledClassDto
            {
                Id = m.TeachingClass.Id,
                Name = m.TeachingClass.Name,
                Code = m.TeachingClass.Code,
                HskLevelId = m.TeachingClass.HskLevelId,
                TeacherName = m.TeachingClass.Teacher != null
                    ? (string.IsNullOrWhiteSpace(m.TeachingClass.Teacher.DisplayName) ? (m.TeachingClass.Teacher.UserName ?? "Giáo viên") : m.TeachingClass.Teacher.DisplayName)
                    : "Giáo viên",
                StartDate = m.TeachingClass.StartDate,
                LocationType = m.TeachingClass.LocationType,
                Status = m.TeachingClass.Status,
                EnrolledAt = m.EnrolledAt
            })
            .ToListAsync(cancellationToken);

        return enrolled;
    }

    public async Task<ClassCurriculumDto> GetClassCurriculumAsync(Guid classId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var cls = await _dbContext.TeachingClasses
            .AsNoTracking()
            .Include(c => c.Course)
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (cls == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã '{classId}'.");
        }

        if (!isAdmin && cls.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem giáo trình của lớp học này.");
        }

        return await BuildClassCurriculumDtoAsync(cls, cancellationToken);
    }

    public async Task<ClassCurriculumDto> GetStudentClassCurriculumAsync(Guid classId, CancellationToken cancellationToken = default)
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        var studentId = _currentUserService.UserId.Value;
        var isMember = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .AnyAsync(m => m.ClassId == classId && m.StudentId == studentId && m.Status == "ACTIVE", cancellationToken);

        if (!isMember)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem giáo trình của lớp học này.");
        }

        var cls = await _dbContext.TeachingClasses
            .AsNoTracking()
            .Include(c => c.Course)
            .FirstOrDefaultAsync(c => c.Id == classId && !c.IsArchived, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy lớp học với mã '{classId}'.");

        return await BuildClassCurriculumDtoAsync(cls, cancellationToken);
    }

    private async Task<ClassCurriculumDto> BuildClassCurriculumDtoAsync(TeachingClass cls, CancellationToken cancellationToken)
    {
        var result = new ClassCurriculumDto
        {
            ClassId = cls.Id,
            ClassName = cls.Name,
            CourseId = cls.CourseId,
            TeacherCurriculumId = cls.TeacherCurriculumId,
            CurriculumSourceType = cls.CurriculumSourceType ?? (cls.CourseId.HasValue ? "SYSTEM" : null),
            CurriculumVersion = cls.CurriculumVersion,
            CourseTitle = cls.Course?.Title,
            HskLevelId = cls.HskLevelId,
            Units = new List<ClassCurriculumUnitDto>()
        };

        if (!string.IsNullOrWhiteSpace(cls.CurriculumSnapshotJson))
        {
            try
            {
                var snapshotUnits = System.Text.Json.JsonSerializer.Deserialize<List<ClassCurriculumUnitDto>>(cls.CurriculumSnapshotJson);
                if (snapshotUnits != null)
                {
                    result.Units = snapshotUnits;
                    if (cls.TeacherCurriculumId.HasValue && string.IsNullOrWhiteSpace(result.CourseTitle))
                    {
                        var tc = await _dbContext.TeacherCurricula.AsNoTracking()
                            .FirstOrDefaultAsync(c => c.Id == cls.TeacherCurriculumId.Value, cancellationToken);
                        result.CourseTitle = tc?.Title;
                    }
                    return result;
                }
            }
            catch
            {
                // Fallback to live query if snapshot JSON is malformed
            }
        }

        if (cls.CourseId.HasValue)
        {
            result.Units = await LoadSystemCourseUnitsAsync(cls.CourseId.Value, cancellationToken);
        }

        return result;
    }

    private async Task<List<ClassCurriculumUnitDto>> LoadSystemCourseUnitsAsync(Guid courseId, CancellationToken cancellationToken)
    {
        var units = await _dbContext.Units
            .AsNoTracking()
            .Include(u => u.Lessons.OrderBy(l => l.LessonNumber))
            .Where(u => u.CourseId == courseId)
            .OrderBy(u => u.UnitNumber)
            .ToListAsync(cancellationToken);

        return units.Select(u => new ClassCurriculumUnitDto
        {
            Id = u.Id,
            UnitNumber = u.UnitNumber,
            Title = string.IsNullOrWhiteSpace(u.TitleVi) ? u.TitleZh : $"{u.TitleZh} - {u.TitleVi}",
            Lessons = u.Lessons.Select(l => new ClassCurriculumLessonDto
            {
                Id = l.Id,
                LessonNumber = l.LessonNumber,
                Title = l.TitleZh,
                PinyinTitle = l.Pinyin ?? string.Empty,
                VietnameseTitle = l.TitleVi,
                IsPublished = l.Status == "PUBLISHED"
            }).ToList()
        }).ToList();
    }

    public async Task<bool> SetClassCurriculumAsync(Guid classId, SetClassCurriculumDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var cls = await _dbContext.TeachingClasses
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (cls == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã '{classId}'.");
        }

        if (!isAdmin && cls.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền cập nhật giáo trình của lớp học này.");
        }

        if (dto.TeacherCurriculumId.HasValue)
        {
            var personal = await _dbContext.TeacherCurricula
                .AsNoTracking()
                .Include(c => c.Lessons)
                .FirstOrDefaultAsync(c => c.Id == dto.TeacherCurriculumId.Value, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình cá nhân '{dto.TeacherCurriculumId.Value}'.");

            if (!isAdmin && personal.TeacherId != userId)
            {
                throw new UnauthorizedAccessException("Bạn không có quyền sử dụng giáo trình cá nhân của giảng viên khác.");
            }

            var snapshotUnits = personal.Lessons
                .OrderBy(l => l.UnitNumber)
                .ThenBy(l => l.LessonNumber)
                .GroupBy(l => l.UnitNumber)
                .Select(g => new ClassCurriculumUnitDto
                {
                    Id = Guid.NewGuid(),
                    UnitNumber = g.Key,
                    Title = g.First().UnitTitle,
                    Lessons = g.Select(l => new ClassCurriculumLessonDto
                    {
                        Id = l.Id,
                        LessonNumber = l.LessonNumber,
                        Title = l.Title,
                        PinyinTitle = l.PinyinTitle,
                        VietnameseTitle = l.VietnameseTitle,
                        IsPublished = true
                    }).ToList()
                })
                .ToList();

            cls.TeacherCurriculumId = personal.Id;
            cls.CourseId = personal.SourceSystemCourseId;
            cls.CurriculumSourceType = "PERSONAL";
            cls.CurriculumVersion = personal.Version;
            cls.CurriculumSnapshotJson = System.Text.Json.JsonSerializer.Serialize(snapshotUnits);
            cls.UpdatedAt = DateTime.UtcNow;

            await _dbContext.SaveChangesAsync(cancellationToken);
            return true;
        }

        if (!dto.CourseId.HasValue || dto.CourseId.Value == Guid.Empty)
        {
            throw new ArgumentException("Vui lòng chọn giáo trình hệ thống (CourseId) hoặc giáo trình cá nhân (TeacherCurriculumId).");
        }

        var courseExists = await _dbContext.Courses
            .AnyAsync(c => c.Id == dto.CourseId.Value, cancellationToken);

        if (!courseExists)
        {
            throw new KeyNotFoundException($"Không tìm thấy khóa học với mã '{dto.CourseId.Value}'.");
        }

        var systemUnits = await LoadSystemCourseUnitsAsync(dto.CourseId.Value, cancellationToken);
        cls.CourseId = dto.CourseId.Value;
        cls.TeacherCurriculumId = null;
        cls.CurriculumSourceType = "SYSTEM";
        cls.CurriculumVersion = 1;
        cls.CurriculumSnapshotJson = System.Text.Json.JsonSerializer.Serialize(systemUnits);
        cls.UpdatedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<ClassPerformanceDto> GetClassPerformanceAsync(Guid classId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var cls = await _dbContext.TeachingClasses
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken);

        if (cls == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã '{classId}'.");
        }

        if (!isAdmin && cls.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem thống kê của lớp học này.");
        }

        var members = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.Student)
            .Where(m => m.ClassId == classId && m.Status == "ACTIVE")
            .ToListAsync(cancellationToken);

        var totalStudents = members.Count;
        var avgAttendance = totalStudents > 0 ? members.Average(m => m.AttendanceRate) : 0.0;

        var targetAssignmentIds = await _dbContext.AssignmentTargets
            .AsNoTracking()
            .Where(t => t.ClassId == classId)
            .Select(t => t.AssignmentId)
            .Distinct()
            .ToListAsync(cancellationToken);

        var totalAssignmentsAssigned = targetAssignmentIds.Count;

        var studentIds = members.Select(m => m.StudentId).ToList();
        var submissions = await _dbContext.StudentAssignmentSubmissions
            .AsNoTracking()
            .Where(s => targetAssignmentIds.Contains(s.AssignmentId) && studentIds.Contains(s.StudentId))
            .ToListAsync(cancellationToken);

        var studentSubmissions = submissions
            .GroupBy(s => s.StudentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var studentSummaries = new List<StudentPerformanceSummaryDto>();
        var allScores = new List<double>();
        var gradeDist = new GradeDistributionDto();

        foreach (var member in members)
        {
            studentSubmissions.TryGetValue(member.StudentId, out var subList);
            subList ??= new List<StudentAssignmentSubmission>();

            var completedCount = subList
                .Where(s => s.Status == "SUBMITTED" || s.Status == "GRADED")
                .Select(s => s.AssignmentId)
                .Distinct()
                .Count();

            var validScores = subList
                .Where(s => s.Status == "SUBMITTED" || s.Status == "GRADED")
                .GroupBy(s => s.AssignmentId)
                .Select(g => g.OrderByDescending(s => s.AttemptNumber).First().Score)
                .ToList();

            var avgScore = validScores.Count > 0 ? Math.Round(validScores.Average(), 1) : 0.0;
            if (validScores.Count > 0)
            {
                allScores.Add(avgScore);
                if (avgScore >= 85) gradeDist.ExcellentCount++;
                else if (avgScore >= 70) gradeDist.GoodCount++;
                else if (avgScore >= 50) gradeDist.AverageCount++;
                else gradeDist.PoorCount++;
            }

            var studentName = string.IsNullOrWhiteSpace(member.Student?.DisplayName)
                ? (member.Student?.UserName ?? "Học viên")
                : member.Student.DisplayName;

            studentSummaries.Add(new StudentPerformanceSummaryDto
            {
                StudentId = member.StudentId,
                StudentName = studentName,
                StudentEmail = member.Student?.Email ?? string.Empty,
                StudentAvatarUrl = member.Student?.AvatarUrl,
                AttendanceRate = Math.Round(member.AttendanceRate, 1),
                AssignmentsCompleted = completedCount,
                TotalAssignments = totalAssignmentsAssigned,
                AverageScore = avgScore,
                Status = member.Status
            });
        }

        var avgAssignmentScore = allScores.Count > 0 ? Math.Round(allScores.Average(), 1) : 0.0;
        var totalPossibleSubmissions = totalStudents * totalAssignmentsAssigned;
        var totalActualCompleted = studentSummaries.Sum(s => s.AssignmentsCompleted);
        var submissionRate = totalPossibleSubmissions > 0
            ? Math.Round((double)totalActualCompleted / totalPossibleSubmissions * 100.0, 1)
            : 0.0;

        return new ClassPerformanceDto
        {
            ClassId = cls.Id,
            ClassName = cls.Name,
            ClassCode = cls.Code,
            TotalStudents = totalStudents,
            AverageAttendanceRate = Math.Round(avgAttendance, 1),
            TotalAssignmentsAssigned = totalAssignmentsAssigned,
            AverageAssignmentScore = avgAssignmentScore,
            SubmissionRate = submissionRate,
            GradeDistribution = gradeDist,
            StudentSummaries = studentSummaries.OrderByDescending(s => s.AverageScore).ToList()
        };
    }

    private static string FormatTimeAgo(DateTime dt)
    {
        var diff = DateTime.UtcNow - dt;
        if (diff.TotalMinutes < 1) return "Vừa xong";
        if (diff.TotalMinutes < 60) return $"{(int)diff.TotalMinutes} phút trước";
        if (diff.TotalHours < 24) return $"{(int)diff.TotalHours} giờ trước";
        return $"{(int)diff.TotalDays} ngày trước";
    }

    public async Task<StudentEnrolledClassDto?> GetMyEnrolledClassByIdAsync(Guid classId, CancellationToken cancellationToken = default)
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        var studentId = _currentUserService.UserId.Value;

        var member = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.TeachingClass)
                .ThenInclude(c => c.Teacher)
            .Include(m => m.TeachingClass.Schedules)
            .FirstOrDefaultAsync(m => m.ClassId == classId && m.StudentId == studentId && m.Status == "ACTIVE" && !m.TeachingClass.IsArchived, cancellationToken);

        if (member == null || member.TeachingClass == null)
        {
            return null;
        }

        var c = member.TeachingClass;
        var schedulesSummary = "Chưa xếp lịch";
        if (c.Schedules != null && c.Schedules.Count > 0)
        {
            var orderedSchedules = c.Schedules.OrderBy(s => s.DayOfWeek).ToList();
            var days = string.Join(", ", orderedSchedules.Select(s => FormatDayShort(s.DayOfWeek)));
            var first = orderedSchedules[0];
            schedulesSummary = $"{days} ({first.StartTime} - {first.EndTime})";
        }

        return new StudentEnrolledClassDto
        {
            Id = c.Id,
            Name = c.Name,
            Code = c.Code,
            HskLevelId = c.HskLevelId,
            TeacherName = c.Teacher != null
                ? (string.IsNullOrWhiteSpace(c.Teacher.DisplayName) ? (c.Teacher.UserName ?? "Giáo viên") : c.Teacher.DisplayName)
                : "Giáo viên",
            StartDate = c.StartDate,
            LocationType = c.LocationType,
            Status = c.Status,
            SchedulesSummary = schedulesSummary,
            EnrolledAt = member.EnrolledAt
        };
    }

    private static DayOfWeek ParseDayOfWeek(string day)
    {
        return day.ToUpperInvariant() switch
        {
            "MONDAY" => DayOfWeek.Monday,
            "TUESDAY" => DayOfWeek.Tuesday,
            "WEDNESDAY" => DayOfWeek.Wednesday,
            "THURSDAY" => DayOfWeek.Thursday,
            "FRIDAY" => DayOfWeek.Friday,
            "SATURDAY" => DayOfWeek.Saturday,
            "SUNDAY" => DayOfWeek.Sunday,
            _ => DayOfWeek.Monday
        };
    }

    private List<UpcomingTeachingSessionDto> BuildUpcomingSessions(List<TeachingClass> activeClasses, Dictionary<Guid, int> memberCounts)
    {
        var list = new List<(DateTime StartDateTime, UpcomingTeachingSessionDto Dto)>();

        TimeZoneInfo tz;
        try
        {
            tz = TimeZoneInfo.FindSystemTimeZoneById("SE Asia Standard Time");
        }
        catch
        {
            try
            {
                tz = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");
            }
            catch
            {
                tz = TimeZoneInfo.Local;
            }
        }
        var localNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz);

        foreach (var cls in activeClasses)
        {
            var (hskName, hskColor) = ResolveHskInfo(cls.HskLevelId);
            var studentCount = memberCounts.GetValueOrDefault(cls.Id, 0);

            var datedInClass = cls.Schedules.Where(s => s.SessionDate.HasValue).ToList();
            var overriddenTemplateKeys = new HashSet<string>(
                datedInClass.Where(s => s.RescheduledFromId.HasValue)
                    .Select(s => $"{s.RescheduledFromId!.Value}:{s.SessionDate!.Value:yyyy-MM-dd}"));
            var exactDatedKeys = new HashSet<string>(
                datedInClass.Select(s => $"{s.SessionDate!.Value:yyyy-MM-dd}:{s.StartTime}"));

            foreach (var sch in cls.Schedules)
            {
                if (!TimeSpan.TryParse(sch.StartTime, out var startTs) || !TimeSpan.TryParse(sch.EndTime, out var endTs))
                {
                    continue;
                }

                DateTime sessionDate;
                if (sch.SessionDate.HasValue)
                {
                    if (sch.Status != "SCHEDULED") continue;
                    sessionDate = sch.SessionDate.Value.Date;
                    if (sessionDate < localNow.Date || (sessionDate == localNow.Date && localNow.TimeOfDay > endTs)) continue;
                    if (sessionDate > localNow.Date.AddDays(14)) continue;
                }
                else
                {
                    var targetDay = ParseDayOfWeek(sch.DayOfWeek);
                    int daysAhead = ((int)targetDay - (int)localNow.DayOfWeek + 7) % 7;
                    if (daysAhead == 0 && localNow.TimeOfDay > endTs)
                    {
                        daysAhead = 7;
                    }
                    sessionDate = localNow.Date.AddDays(daysAhead);
                    if (sessionDate < cls.StartDate.Date || (cls.EndDate.HasValue && sessionDate > cls.EndDate.Value.Date)) continue;
                    if (overriddenTemplateKeys.Contains($"{sch.Id}:{sessionDate:yyyy-MM-dd}") ||
                        exactDatedKeys.Contains($"{sessionDate:yyyy-MM-dd}:{sch.StartTime}"))
                    {
                        continue;
                    }
                }

                var sessionStartDateTime = sessionDate.Add(startTs);
                bool isToday = (sessionDate == localNow.Date);
                bool isTomorrow = (sessionDate == localNow.Date.AddDays(1));

                string dayText = isToday ? "Hôm nay" : (isTomorrow ? "Ngày mai" : FormatDayOfWeek(sch.DayOfWeek, false));

                var dto = new UpcomingTeachingSessionDto
                {
                    Id = $"session-{sch.Id}",
                    ClassId = cls.Id,
                    ClassName = cls.Name,
                    ClassCode = cls.Code,
                    HskLevelName = hskName,
                    HskLevelColor = hskColor,
                    DayOfWeekText = dayText,
                    DateFormatted = sessionDate.ToString("dd/MM/yyyy"),
                    TimeRange = $"{sch.StartTime} – {sch.EndTime}",
                    LocationType = sch.LocationType,
                    MeetingUrl = sch.MeetingUrl ?? cls.MeetingUrl,
                    RoomLocation = sch.RoomLocation ?? cls.RoomLocation,
                    EnrolledStudentsCount = studentCount,
                    LessonTopicPreview = $"Lớp {cls.Code}: Giảng dạy chuẩn {hskName}",
                    IsToday = isToday
                };

                list.Add((sessionStartDateTime, dto));
            }
        }

        return list.OrderBy(x => x.StartDateTime).Take(5).Select(x => x.Dto).ToList();
    }

    private static readonly Regex TimeFormatRegex = new(@"^([01][0-9]|2[0-3]):[0-5][0-9]$", RegexOptions.Compiled);
    private static readonly HashSet<string> ValidDaysOfWeek = new(StringComparer.OrdinalIgnoreCase)
    {
        "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"
    };

    private static void ValidateCourseDuration(DateTime startDate, DateTime? endDate)
    {
        if (startDate == default)
        {
            throw new ArgumentException("Ngày khai giảng là bắt buộc.");
        }

        if (endDate.HasValue && endDate.Value.Date < startDate.Date)
        {
            throw new ArgumentException("Ngày kết thúc khóa học phải cùng ngày hoặc sau ngày khai giảng.");
        }
    }

    private static void ValidateSchedules(IEnumerable<ClassScheduleDto>? schedules)
    {
        if (schedules == null) return;
        var scheduleList = schedules.ToList();
        if (scheduleList.Count == 0) return;

        foreach (var s in scheduleList)
        {
            if (string.IsNullOrWhiteSpace(s.DayOfWeek) || !ValidDaysOfWeek.Contains(s.DayOfWeek.Trim()))
            {
                throw new ArgumentException($"Ngày trong tuần '{s.DayOfWeek}' không hợp lệ (yêu cầu từ MONDAY đến SUNDAY).");
            }

            if (string.IsNullOrWhiteSpace(s.StartTime) || !TimeFormatRegex.IsMatch(s.StartTime.Trim()))
            {
                throw new ArgumentException($"Định dạng giờ bắt đầu '{s.StartTime}' không hợp lệ (yêu cầu định dạng HH:mm, ví dụ 19:00).");
            }

            if (string.IsNullOrWhiteSpace(s.EndTime) || !TimeFormatRegex.IsMatch(s.EndTime.Trim()))
            {
                throw new ArgumentException($"Định dạng giờ kết thúc '{s.EndTime}' không hợp lệ (yêu cầu định dạng HH:mm, ví dụ 20:30).");
            }

            var startTs = TimeSpan.Parse(s.StartTime.Trim());
            var endTs = TimeSpan.Parse(s.EndTime.Trim());

            if (startTs >= endTs)
            {
                throw new ArgumentException($"Khung giờ không hợp lệ ({s.StartTime} - {s.EndTime}): Giờ bắt đầu phải nhỏ hơn giờ kết thúc.");
            }
        }

        // Overlap detection on same day
        var dayGroups = scheduleList.GroupBy(s => s.DayOfWeek.Trim().ToUpperInvariant());
        foreach (var group in dayGroups)
        {
            var sorted = group.OrderBy(s => TimeSpan.Parse(s.StartTime.Trim())).ToList();
            for (int i = 0; i < sorted.Count - 1; i++)
            {
                var curEnd = TimeSpan.Parse(sorted[i].EndTime.Trim());
                var nextStart = TimeSpan.Parse(sorted[i + 1].StartTime.Trim());

                // Overlap occurs strictly when curEnd > nextStart
                if (curEnd > nextStart)
                {
                    throw new ArgumentException($"Khung giờ học trên cùng ngày {group.Key} bị trùng lặp: Buổi học {sorted[i].StartTime}–{sorted[i].EndTime} đè lên buổi học {sorted[i + 1].StartTime}–{sorted[i + 1].EndTime}.");
                }
            }
        }
    }

    private static (string Name, string Color) ResolveHskInfo(string hskLevelId)
    {
        return hskLevelId switch
        {
            "level-hsk-1" => ("HSK 1", "#059669"),
            "level-hsk-2" => ("HSK 2", "#0284c7"),
            "level-hsk-3" => ("HSK 3", "#4338ca"),
            "level-hsk-4" => ("HSK 4", "#7c3aed"),
            "level-hsk-5" => ("HSK 5", "#db2777"),
            "level-hsk-6" => ("HSK 6", "#dc2626"),
            "level-hsk-79" => ("HSK 7-9", "#b45309"),
            _ => (hskLevelId, "#4338ca")
        };
    }

    private static string FormatDayOfWeek(string dayOfWeek, bool isToday)
    {
        if (isToday) return "Hôm nay";
        return dayOfWeek.ToUpperInvariant() switch
        {
            "MONDAY" => "Thứ Hai",
            "TUESDAY" => "Thứ Ba",
            "WEDNESDAY" => "Thứ Tư",
            "THURSDAY" => "Thứ Năm",
            "FRIDAY" => "Thứ Sáu",
            "SATURDAY" => "Thứ Bảy",
            "SUNDAY" => "Chủ Nhật",
            _ => dayOfWeek
        };
    }

    private static string FormatDayShort(string dayOfWeek)
    {
        return dayOfWeek.ToUpperInvariant() switch
        {
            "MONDAY" => "T2",
            "TUESDAY" => "T3",
            "WEDNESDAY" => "T4",
            "THURSDAY" => "T5",
            "FRIDAY" => "T6",
            "SATURDAY" => "T7",
            "SUNDAY" => "CN",
            _ => dayOfWeek
        };
    }

    private static ClassSummaryDto MapToSummaryDto(TeachingClass c, int activeEnrollment)
    {
        var (hskName, hskColor) = ResolveHskInfo(c.HskLevelId);

        var schedulesSummary = "Chưa xếp lịch";
        string? nextSession = null;

        if (c.Schedules != null && c.Schedules.Count > 0)
        {
            var orderedSchedules = c.Schedules.OrderBy(s => s.DayOfWeek).ToList();
            var days = string.Join(", ", orderedSchedules.Select(s => FormatDayShort(s.DayOfWeek)));
            var first = orderedSchedules[0];
            schedulesSummary = $"{days} ({first.StartTime} - {first.EndTime})";
            nextSession = $"{FormatDayOfWeek(first.DayOfWeek, false)}, {first.StartTime}";
        }

        return new ClassSummaryDto
        {
            Id = c.Id,
            Name = c.Name,
            Code = c.Code,
            Description = c.Description,
            HskLevelId = c.HskLevelId,
            HskLevelName = hskName,
            HskLevelColor = hskColor,
            CourseId = c.CourseId,
            CourseName = c.Course?.Title,
            Status = c.Status,
            Capacity = c.Capacity,
            DerivedEnrollmentCount = activeEnrollment,
            StartDate = c.StartDate,
            EndDate = c.EndDate,
            LocationType = c.LocationType,
            MeetingUrl = c.MeetingUrl,
            RoomLocation = c.RoomLocation,
            SchedulesSummary = schedulesSummary,
            NextSessionText = nextSession
        };
    }

    private static TeachingClassDto MapToTeachingClassDto(TeachingClass c, string? overrideTeacherName = null)
    {
        var teacherName = overrideTeacherName ?? (string.IsNullOrWhiteSpace(c.Teacher?.DisplayName)
            ? (c.Teacher?.UserName ?? "Giáo viên")
            : c.Teacher.DisplayName);

        return new TeachingClassDto
        {
            Id = c.Id,
            TeacherId = c.TeacherId,
            TeacherName = teacherName,
            Name = c.Name,
            Code = c.Code,
            Description = c.Description,
            HskLevelId = c.HskLevelId,
            CourseId = c.CourseId,
            CourseName = c.Course?.Title,
            Status = c.Status,
            IsScheduleConfirmed = c.IsScheduleConfirmed,
            Capacity = c.Capacity,
            StartDate = c.StartDate,
            EndDate = c.EndDate,
            LocationType = c.LocationType,
            MeetingUrl = c.MeetingUrl,
            RoomLocation = c.RoomLocation,
            CreatedAt = c.CreatedAt,
            UpdatedAt = c.UpdatedAt
        };
    }

    private static ClassScheduleDto MapToScheduleDto(TeachingClassSchedule s)
    {
        return new ClassScheduleDto
        {
            Id = s.Id,
            DayOfWeek = s.DayOfWeek,
            StartTime = s.StartTime,
            EndTime = s.EndTime,
            Timezone = s.Timezone,
            LocationType = s.LocationType,
            MeetingUrl = s.MeetingUrl,
            RoomLocation = s.RoomLocation
        };
    }

    private async Task DetachScheduleAttendancesAsync(
        IEnumerable<TeachingClassSchedule> schedules,
        CancellationToken cancellationToken)
    {
        var scheduleIds = schedules.Select(s => s.Id).ToList();
        if (scheduleIds.Count == 0) return;

        var linkedAttendances = await _dbContext.TeachingClassAttendances
            .Where(a => a.ScheduleId.HasValue && scheduleIds.Contains(a.ScheduleId.Value))
            .ToListAsync(cancellationToken);

        foreach (var attendance in linkedAttendances)
        {
            attendance.ScheduleId = null;
        }
    }

    private async Task SaveClassMutationWithConcurrencyGuardAsync(CancellationToken cancellationToken)
    {
        if (!_dbContext.Database.IsRelational() || _dbContext.Database.CurrentTransaction != null)
        {
            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
            catch (Exception ex) when (ex is DbUpdateConcurrencyException || (ex is DbUpdateException dbEx && IsUniqueConstraintViolation(dbEx)))
            {
                throw new ScheduleConflictException("Lịch giảng dạy hoặc thông tin lớp đã bị thay đổi đồng thời. Vui lòng thử lại.", ex, "CONCURRENT_SCHEDULE_MODIFICATION");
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
            catch (Exception ex) when (ex is DbUpdateConcurrencyException || (ex is DbUpdateException dbEx && IsUniqueConstraintViolation(dbEx)))
            {
                await tx.RollbackAsync(cancellationToken);
                throw new ScheduleConflictException("Lịch giảng dạy hoặc thông tin lớp đã bị thay đổi đồng thời. Vui lòng thử lại.", ex, "CONCURRENT_SCHEDULE_MODIFICATION");
            }
        });
    }

    private static bool IsScheduleConfirmConcurrencyException(Exception ex)
    {
        if (ex is DbUpdateConcurrencyException)
        {
            return true;
        }

        if (ex is DbUpdateException dbEx)
        {
            return IsUniqueConstraintViolation(dbEx) || IsSqlDeadlock(dbEx);
        }

        if (ex is InvalidOperationException invEx && invEx.InnerException is DbUpdateException innerDbEx)
        {
            return IsUniqueConstraintViolation(innerDbEx) || IsSqlDeadlock(innerDbEx);
        }

        return false;
    }

    private static bool IsSqlDeadlock(DbUpdateException ex)
    {
        var message = ex.InnerException?.Message ?? ex.Message;
        return message.Contains("deadlocked", StringComparison.OrdinalIgnoreCase)
            || message.Contains("1205", StringComparison.Ordinal);
    }

    private static bool IsUniqueConstraintViolation(DbUpdateException ex)
    {
        var message = ex.InnerException?.Message ?? ex.Message;
        return message.Contains("idx_teaching_class_schedules_class_date_start_unique", StringComparison.OrdinalIgnoreCase)
            || message.Contains("IX_TeachingClassSchedules_ClassId_SessionDate_StartTime_EndTime", StringComparison.OrdinalIgnoreCase)
            || message.Contains("UNIQUE constraint failed: teaching_class_schedules", StringComparison.OrdinalIgnoreCase)
            || message.Contains("23505", StringComparison.Ordinal);
    }
}
