using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class TeacherAttendanceService : ITeacherAttendanceService
{
    private readonly ApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly ILogger<TeacherAttendanceService> _logger;

    public TeacherAttendanceService(
        ApplicationDbContext context,
        ICurrentUserService currentUserService,
        ILogger<TeacherAttendanceService> logger)
    {
        _context = context;
        _currentUserService = currentUserService;
        _logger = logger;
    }

    private async Task<TeachingClass> GetAuthorizedClassAsync(Guid classId, CancellationToken cancellationToken)
    {
        var currentUserId = _currentUserService.UserId;
        if (!currentUserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        var cls = await _context.TeachingClasses
            .FirstOrDefaultAsync(c => c.Id == classId && !c.IsArchived, cancellationToken);

        if (cls == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy lớp học với mã {classId}");
        }

        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);
        if (!isAdmin && cls.TeacherId != currentUserId.Value)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền quản lý điểm danh của lớp học này.");
        }

        return cls;
    }

    public async Task<IReadOnlyList<ClassAttendanceRecordDto>> GetClassAttendanceAsync(
        Guid classId,
        DateTime? date,
        CancellationToken cancellationToken = default)
    {
        await GetAuthorizedClassAsync(classId, cancellationToken);

        var query = _context.TeachingClassAttendances
            .Include(a => a.Student)
            .Where(a => a.ClassId == classId);

        if (date.HasValue)
        {
            var targetDate = date.Value.Date;
            query = query.Where(a => a.AttendanceDate.Date == targetDate);
        }

        var list = await query
            .OrderBy(a => a.AttendanceDate)
            .ThenBy(a => a.Student.DisplayName)
            .Select(a => new ClassAttendanceRecordDto
            {
                Id = a.Id,
                ClassId = a.ClassId,
                ScheduleId = a.ScheduleId,
                StudentId = a.StudentId,
                StudentName = a.Student.DisplayName,
                StudentEmail = a.Student.Email ?? string.Empty,
                StudentAvatarUrl = a.Student.AvatarUrl,
                AttendanceDate = a.AttendanceDate,
                Status = a.Status,
                Notes = a.Notes,
                RecordedByTeacherId = a.RecordedByTeacherId,
                CreatedAt = a.CreatedAt,
            })
            .ToListAsync(cancellationToken);

        return list;
    }

    public async Task<IReadOnlyList<ClassAttendanceRecordDto>> RecordClassAttendanceAsync(
        Guid classId,
        RecordClassAttendanceDto dto,
        CancellationToken cancellationToken = default)
    {
        var cls = await GetAuthorizedClassAsync(classId, cancellationToken);
        var currentUserId = _currentUserService.UserId!.Value;
        var attendanceDate = dto.AttendanceDate.Date;

        Guid? resolvedScheduleId = null;
        if (dto.ScheduleId.HasValue)
        {
            var schedule = await _context.TeachingClassSchedules
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == dto.ScheduleId.Value, cancellationToken);

            if (schedule == null)
            {
                throw new ArgumentException("Buổi học (ScheduleId) không tồn tại.");
            }

            if (schedule.ClassId != classId)
            {
                throw new ArgumentException("Buổi học (ScheduleId) không thuộc lớp học này.");
            }

            if (!schedule.SessionDate.HasValue)
            {
                throw new ArgumentException("Không thể điểm danh vào lịch mẫu hàng tuần; vui lòng chọn buổi học thực tế.");
            }

            if (schedule.SessionDate.Value.Date != attendanceDate)
            {
                throw new ArgumentException("Ngày điểm danh không khớp với ngày của buổi học.");
            }

            resolvedScheduleId = schedule.Id;
        }
        else
        {
            var sessionsOnDate = await _context.TeachingClassSchedules
                .AsNoTracking()
                .Where(s => s.ClassId == classId && s.SessionDate.HasValue && s.SessionDate.Value.Date == attendanceDate)
                .Select(s => s.Id)
                .ToListAsync(cancellationToken);

            if (sessionsOnDate.Count == 1)
            {
                resolvedScheduleId = sessionsOnDate[0];
            }
            else if (sessionsOnDate.Count > 1)
            {
                throw new ArgumentException("Lớp có nhiều buổi học trong cùng ngày, vui lòng chỉ định ScheduleId.");
            }
            else if (cls.IsScheduleConfirmed)
            {
                throw new ArgumentException("Không tìm thấy buổi học thực tế cho ngày đã chọn.");
            }
        }

        // Verify all students are active members of the class
        var memberStudentIds = await _context.TeachingClassMembers
            .Where(m => m.ClassId == classId && m.Status == "ACTIVE")
            .Select(m => m.StudentId)
            .ToListAsync(cancellationToken);

        var memberSet = new HashSet<Guid>(memberStudentIds);

        foreach (var item in dto.Records)
        {
            if (!memberSet.Contains(item.StudentId))
            {
                throw new ArgumentException($"Học viên {item.StudentId} không thuộc lớp học hoặc không ở trạng thái đang theo học.");
            }
        }

        // Fetch existing attendance records scoped to session (or legacy null-ScheduleId date)
        var existingRecords = resolvedScheduleId.HasValue
            ? await _context.TeachingClassAttendances
                .Where(a => a.ClassId == classId && a.ScheduleId == resolvedScheduleId.Value)
                .ToListAsync(cancellationToken)
            : await _context.TeachingClassAttendances
                .Where(a => a.ClassId == classId && a.ScheduleId == null && a.AttendanceDate.Date == attendanceDate)
                .ToListAsync(cancellationToken);

        var existingMap = existingRecords.ToDictionary(a => a.StudentId, a => a);
        var validStatuses = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "PRESENT", "ABSENT", "LATE", "EXCUSED" };

        foreach (var item in dto.Records)
        {
            var status = item.Status.ToUpperInvariant();
            if (!validStatuses.Contains(status))
            {
                throw new ArgumentException($"Trạng thái điểm danh không hợp lệ: {item.Status}. Giá trị cho phép: PRESENT, ABSENT, LATE, EXCUSED.");
            }

            if (existingMap.TryGetValue(item.StudentId, out var existing))
            {
                existing.Status = status;
                existing.Notes = item.Notes;
                existing.ScheduleId = resolvedScheduleId;
                existing.RecordedByTeacherId = currentUserId;
                existing.UpdatedAt = DateTime.UtcNow;
            }
            else
            {
                var newRecord = new TeachingClassAttendance
                {
                    ClassId = classId,
                    ScheduleId = resolvedScheduleId,
                    StudentId = item.StudentId,
                    AttendanceDate = attendanceDate,
                    Status = status,
                    Notes = item.Notes,
                    RecordedByTeacherId = currentUserId,
                };
                _context.TeachingClassAttendances.Add(newRecord);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);

        // Recalculate AttendanceRate for all members of this class
        await RecalculateClassAttendanceRatesAsync(classId, cancellationToken);

        return await GetClassAttendanceAsync(classId, attendanceDate, cancellationToken);
    }

    public async Task<ClassAttendanceSummaryDto> GetClassAttendanceSummaryAsync(
        Guid classId,
        CancellationToken cancellationToken = default)
    {
        var cls = await GetAuthorizedClassAsync(classId, cancellationToken);

        var members = await _context.TeachingClassMembers
            .Include(m => m.Student)
            .Where(m => m.ClassId == classId && m.Status == "ACTIVE")
            .ToListAsync(cancellationToken);

        var attendances = await _context.TeachingClassAttendances
            .Where(a => a.ClassId == classId)
            .ToListAsync(cancellationToken);

        var totalSessions = attendances
            .Select(a => a.ScheduleId.HasValue ? a.ScheduleId.Value.ToString() : a.AttendanceDate.Date.ToString("yyyy-MM-dd"))
            .Distinct()
            .Count();

        var studentSummaries = new List<StudentAttendanceSummaryDto>();
        double totalRates = 0;

        foreach (var m in members)
        {
            var studentAtt = attendances.Where(a => a.StudentId == m.StudentId).ToList();
            var present = studentAtt.Count(a => a.Status.Equals("PRESENT", StringComparison.OrdinalIgnoreCase));
            var late = studentAtt.Count(a => a.Status.Equals("LATE", StringComparison.OrdinalIgnoreCase));
            var absent = studentAtt.Count(a => a.Status.Equals("ABSENT", StringComparison.OrdinalIgnoreCase));
            var excused = studentAtt.Count(a => a.Status.Equals("EXCUSED", StringComparison.OrdinalIgnoreCase));
            var total = studentAtt.Count;

            var rate = total > 0
                ? Math.Round(((present + late * 0.8 + excused) / total) * 100.0, 1)
                : 100.0;

            studentSummaries.Add(new StudentAttendanceSummaryDto
            {
                StudentId = m.StudentId,
                StudentName = m.Student?.DisplayName ?? "Học viên",
                StudentEmail = m.Student?.Email ?? string.Empty,
                StudentAvatarUrl = m.Student?.AvatarUrl,
                TotalSessions = total,
                PresentCount = present,
                LateCount = late,
                AbsentCount = absent,
                ExcusedCount = excused,
                AttendanceRate = rate,
            });

            totalRates += rate;
        }

        var avgRate = studentSummaries.Count > 0 ? Math.Round(totalRates / studentSummaries.Count, 1) : 100.0;

        return new ClassAttendanceSummaryDto
        {
            ClassId = classId,
            ClassName = cls.Name,
            TotalSessionsHeld = totalSessions,
            AverageAttendanceRate = avgRate,
            Students = studentSummaries.OrderByDescending(s => s.AttendanceRate).ToList(),
        };
    }

    private async Task RecalculateClassAttendanceRatesAsync(Guid classId, CancellationToken cancellationToken)
    {
        var members = await _context.TeachingClassMembers
            .Where(m => m.ClassId == classId)
            .ToListAsync(cancellationToken);

        var attendances = await _context.TeachingClassAttendances
            .Where(a => a.ClassId == classId)
            .ToListAsync(cancellationToken);

        foreach (var m in members)
        {
            var studentAtt = attendances.Where(a => a.StudentId == m.StudentId).ToList();
            if (studentAtt.Count > 0)
            {
                var present = studentAtt.Count(a => a.Status.Equals("PRESENT", StringComparison.OrdinalIgnoreCase));
                var late = studentAtt.Count(a => a.Status.Equals("LATE", StringComparison.OrdinalIgnoreCase));
                var excused = studentAtt.Count(a => a.Status.Equals("EXCUSED", StringComparison.OrdinalIgnoreCase));
                m.AttendanceRate = Math.Round(((present + late * 0.8 + excused) / studentAtt.Count) * 100.0, 1);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);
    }
}
