using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class TeacherStudentService : ITeacherStudentService
{
    private readonly ApplicationDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;

    public TeacherStudentService(
        ApplicationDbContext dbContext,
        ICurrentUserService currentUserService)
    {
        _dbContext = dbContext;
        _currentUserService = currentUserService;
    }

    private (Guid UserId, bool IsAdmin) GetCurrentUserInfo()
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        return (_currentUserService.UserId.Value, _currentUserService.Roles.Contains(RoleConstants.Admin));
    }

    public async Task<PagedResponse<TeacherStudentListItemDto>> GetStudentsAsync(
        TeacherStudentFilterDto filter,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        IQueryable<TeachingClass> classQuery = _dbContext.TeachingClasses
            .AsNoTracking()
            .Where(c => !c.IsArchived);

        if (!isAdmin)
        {
            classQuery = classQuery.Where(c => c.TeacherId == userId);
        }

        if (filter.ClassId.HasValue)
        {
            classQuery = classQuery.Where(c => c.Id == filter.ClassId.Value);
        }

        var classes = await classQuery.ToListAsync(cancellationToken);
        var classMap = classes.ToDictionary(c => c.Id);
        var classIds = classMap.Keys.ToList();

        if (classIds.Count == 0)
        {
            return new PagedResponse<TeacherStudentListItemDto>(Array.Empty<TeacherStudentListItemDto>(), 0, filter.Page, filter.PageSize);
        }

        IQueryable<TeachingClassMember> memberQuery = _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.Student)
            .Where(m => classIds.Contains(m.ClassId));

        if (!string.IsNullOrWhiteSpace(filter.Status) && !string.Equals(filter.Status, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var st = filter.Status.Trim().ToUpperInvariant();
            memberQuery = memberQuery.Where(m => m.Status == st);
        }

        if (filter.JoinedFrom.HasValue)
        {
            memberQuery = memberQuery.Where(m => m.EnrolledAt >= filter.JoinedFrom.Value);
        }

        if (filter.JoinedTo.HasValue)
        {
            memberQuery = memberQuery.Where(m => m.EnrolledAt <= filter.JoinedTo.Value.Date.AddDays(1).AddTicks(-1));
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var s = filter.Search.Trim().ToLower();
            memberQuery = memberQuery.Where(m =>
                m.Student != null &&
                ((m.Student.DisplayName != null && m.Student.DisplayName.ToLower().Contains(s)) ||
                 (m.Student.UserName != null && m.Student.UserName.ToLower().Contains(s))));
        }

        var memberships = await memberQuery.ToListAsync(cancellationToken);
        if (memberships.Count == 0)
        {
            return new PagedResponse<TeacherStudentListItemDto>(Array.Empty<TeacherStudentListItemDto>(), 0, filter.Page, filter.PageSize);
        }

        var studentIds = memberships.Select(m => m.StudentId).Distinct().ToList();

        // Assignments targeted to these classes
        var classTargetAssignments = await _dbContext.AssignmentTargets
            .AsNoTracking()
            .Include(t => t.Assignment)
            .Where(t => classIds.Contains(t.ClassId) && t.Assignment.Status == "PUBLISHED")
            .ToListAsync(cancellationToken);

        var submissions = await _dbContext.StudentAssignmentSubmissions
            .AsNoTracking()
            .Where(s => studentIds.Contains(s.StudentId) && classIds.Contains(s.ClassId))
            .ToListAsync(cancellationToken);

        var attendances = await _dbContext.TeachingClassAttendances
            .AsNoTracking()
            .Where(a => studentIds.Contains(a.StudentId) && classIds.Contains(a.ClassId))
            .ToListAsync(cancellationToken);

        var rows = memberships
            .GroupBy(m => m.StudentId)
            .Select(g =>
            {
                var first = g.First();
                var fullName = string.IsNullOrWhiteSpace(first.Student?.DisplayName)
                    ? (first.Student?.UserName ?? "Học viên")
                    : first.Student.DisplayName;

                var stuClassIds = g.Select(x => x.ClassId).Distinct().ToList();
                var assignedCount = classTargetAssignments
                    .Where(t => stuClassIds.Contains(t.ClassId))
                    .Select(t => t.AssignmentId)
                    .Distinct()
                    .Count();

                var stuSubs = submissions.Where(s => s.StudentId == g.Key).ToList();
                var completedCount = stuSubs
                    .Where(s => s.Status != "IN_PROGRESS")
                    .Select(s => s.AssignmentId)
                    .Distinct()
                    .Count();

                var graded = stuSubs.Where(s => s.Status == "GRADED" && s.IsResultPublished && s.MaxScore > 0).OrderByDescending(s => s.GradedAt ?? s.SubmittedAt).ToList();
                double? avgScore = graded.Count > 0
                    ? Math.Round(graded.Average(s => (s.Score / s.MaxScore) * 100.0), 1)
                    : null;

                var recentResult = graded.Count > 0
                    ? $"{Math.Round(graded[0].Score, 1)}/{Math.Round(graded[0].MaxScore, 1)}"
                    : (stuSubs.Any(s => s.Status == "SUBMITTED" || s.Status == "GRADING") ? "Chờ chấm" : null);

                var stuAtt = attendances.Where(a => a.StudentId == g.Key).ToList();
                double? attRate = stuAtt.Count > 0
                    ? Math.Round((double)stuAtt.Count(a => a.Status == "PRESENT" || a.Status == "LATE" || a.Status == "EXCUSED") / stuAtt.Count * 100.0, 1)
                    : null;

                string? weakHint = null;
                if (avgScore.HasValue && avgScore.Value < 60.0)
                {
                    weakHint = $"Điểm TB {avgScore}% (< 60%)";
                }
                else if (attRate.HasValue && attRate.Value < 70.0)
                {
                    weakHint = $"Chuyên cần {attRate}% (< 70%)";
                }

                return new TeacherStudentListItemDto
                {
                    StudentId = g.Key,
                    FullName = fullName,
                    Email = first.Student?.Email ?? string.Empty,
                    Classes = g.Select(x =>
                    {
                        var cls = classMap.GetValueOrDefault(x.ClassId);
                        return new TeacherStudentClassBadgeDto
                        {
                            ClassId = x.ClassId,
                            ClassName = cls?.Name ?? "Lớp học",
                            ClassCode = cls?.Code ?? string.Empty,
                            MemberStatus = x.Status
                        };
                    }).ToList(),
                    JoinedAt = g.Min(x => x.EnrolledAt),
                    AssignedCount = assignedCount,
                    CompletedCount = completedCount,
                    AverageScore = avgScore,
                    RecentResultSummary = recentResult,
                    AttendanceRate = attRate,
                    WeakFocusHint = weakHint
                };
            })
            .ToList();

        if (!string.IsNullOrWhiteSpace(filter.PerformanceTier) && !string.Equals(filter.PerformanceTier, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var tier = filter.PerformanceTier.Trim().ToUpperInvariant();
            rows = tier switch
            {
                "AT_RISK" => rows.Where(r => (r.AverageScore.HasValue && r.AverageScore.Value < 60.0) || (r.AttendanceRate.HasValue && r.AttendanceRate.Value < 70.0)).ToList(),
                "GOOD" => rows.Where(r => r.AverageScore.HasValue && r.AverageScore.Value >= 80.0).ToList(),
                _ => rows
            };
        }

        var isAsc = string.Equals(filter.SortDirection, "asc", StringComparison.OrdinalIgnoreCase);
        rows = (filter.SortField?.ToLowerInvariant()) switch
        {
            "name" => isAsc ? rows.OrderBy(r => r.FullName).ToList() : rows.OrderByDescending(r => r.FullName).ToList(),
            "averagescore" => isAsc ? rows.OrderBy(r => r.AverageScore ?? -1).ToList() : rows.OrderByDescending(r => r.AverageScore ?? -1).ToList(),
            "attendancerate" => isAsc ? rows.OrderBy(r => r.AttendanceRate ?? -1).ToList() : rows.OrderByDescending(r => r.AttendanceRate ?? -1).ToList(),
            _ => isAsc ? rows.OrderBy(r => r.JoinedAt).ToList() : rows.OrderByDescending(r => r.JoinedAt).ToList(),
        };

        var page = filter.Page < 1 ? 1 : filter.Page;
        var pageSize = filter.PageSize < 1 ? 15 : (filter.PageSize > 100 ? 100 : filter.PageSize);
        var totalItems = rows.Count;
        var pagedItems = rows.Skip((page - 1) * pageSize).Take(pageSize).ToList();

        return new PagedResponse<TeacherStudentListItemDto>(pagedItems, totalItems, page, pageSize);
    }

    public async Task<TeacherStudentDetailDto> GetStudentDetailAsync(
        Guid studentId,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        IQueryable<TeachingClass> classQuery = _dbContext.TeachingClasses
            .AsNoTracking()
            .Where(c => !c.IsArchived);

        if (!isAdmin)
        {
            classQuery = classQuery.Where(c => c.TeacherId == userId);
        }

        var teacherClasses = await classQuery.ToListAsync(cancellationToken);
        var teacherClassIds = teacherClasses.Select(c => c.Id).ToList();
        var classMap = teacherClasses.ToDictionary(c => c.Id);

        var memberships = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.Student)
            .Where(m => m.StudentId == studentId && teacherClassIds.Contains(m.ClassId))
            .ToListAsync(cancellationToken);

        if (memberships.Count == 0)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem thông tin học sinh này hoặc học sinh không thuộc lớp của bạn.");
        }

        var studentUser = memberships[0].Student;
        var fullName = string.IsNullOrWhiteSpace(studentUser?.DisplayName)
            ? (studentUser?.UserName ?? "Học viên")
            : studentUser.DisplayName;

        var studentClassIds = memberships.Select(m => m.ClassId).Distinct().ToList();

        var assignedCount = await _dbContext.AssignmentTargets
            .AsNoTracking()
            .Include(t => t.Assignment)
            .Where(t => studentClassIds.Contains(t.ClassId) && t.Assignment.Status == "PUBLISHED")
            .Select(t => t.AssignmentId)
            .Distinct()
            .CountAsync(cancellationToken);

        var submissions = await _dbContext.StudentAssignmentSubmissions
            .AsNoTracking()
            .Include(s => s.Assignment)
            .Where(s => s.StudentId == studentId && studentClassIds.Contains(s.ClassId))
            .OrderByDescending(s => s.SubmittedAt ?? s.CreatedAt)
            .ToListAsync(cancellationToken);

        var completedCount = submissions
            .Where(s => s.Status != "IN_PROGRESS")
            .Select(s => s.AssignmentId)
            .Distinct()
            .Count();

        var graded = submissions.Where(s => s.Status == "GRADED" && s.IsResultPublished && s.MaxScore > 0).ToList();
        double? avgScore = graded.Count > 0
            ? Math.Round(graded.Average(s => (s.Score / s.MaxScore) * 100.0), 1)
            : null;

        var attendances = await _dbContext.TeachingClassAttendances
            .AsNoTracking()
            .Where(a => a.StudentId == studentId && studentClassIds.Contains(a.ClassId))
            .OrderByDescending(a => a.AttendanceDate)
            .ToListAsync(cancellationToken);

        double? attRate = attendances.Count > 0
            ? Math.Round((double)attendances.Count(a => a.Status == "PRESENT" || a.Status == "LATE" || a.Status == "EXCUSED") / attendances.Count * 100.0, 1)
            : null;

        var notesQuery = _dbContext.TeacherStudentNotes
            .AsNoTracking()
            .Where(n => n.StudentId == studentId);

        if (!isAdmin)
        {
            notesQuery = notesQuery.Where(n => n.TeacherId == userId);
        }

        var notes = await notesQuery
            .OrderByDescending(n => n.CreatedAt)
            .Select(n => new TeacherStudentNoteDto
            {
                Id = n.Id,
                ClassId = n.ClassId,
                Category = n.Category,
                Note = n.Note,
                CreatedAt = n.CreatedAt
            })
            .ToListAsync(cancellationToken);

        var weaknesses = new List<string>();
        if (avgScore.HasValue && avgScore.Value < 60.0)
        {
            weaknesses.Add($"Điểm trung bình các bài đã chấm hiện đạt {avgScore}% (dưới ngưỡng 60%).");
        }
        if (attRate.HasValue && attRate.Value < 70.0)
        {
            weaknesses.Add($"Tỷ lệ tham gia tiết học đạt {attRate}% ({attendances.Count(a => a.Status == "ABSENT")} buổi vắng).");
        }

        return new TeacherStudentDetailDto
        {
            StudentId = studentId,
            FullName = fullName,
            Email = studentUser?.Email ?? string.Empty,
            Classes = memberships.Select(m =>
            {
                var cls = classMap.GetValueOrDefault(m.ClassId);
                return new TeacherStudentClassBadgeDto
                {
                    ClassId = m.ClassId,
                    ClassName = cls?.Name ?? "Lớp học",
                    ClassCode = cls?.Code ?? string.Empty,
                    MemberStatus = m.Status
                };
            }).ToList(),
            JoinedAt = memberships.Min(m => m.EnrolledAt),
            AssignedCount = assignedCount,
            CompletedCount = completedCount,
            AverageScore = avgScore,
            AttendanceRate = attRate,
            Assignments = submissions.Select(s => new TeacherStudentAssignmentRowDto
            {
                SubmissionId = s.Id,
                AssignmentId = s.AssignmentId,
                AssignmentTitle = s.Assignment?.Title ?? "Bài tập",
                ClassId = s.ClassId,
                ClassName = classMap.GetValueOrDefault(s.ClassId)?.Name ?? "Lớp học",
                Status = s.Status,
                Score = s.Status == "GRADED" ? s.Score : null,
                MaxScore = s.MaxScore,
                IsResultPublished = s.IsResultPublished,
                SubmittedAt = s.SubmittedAt,
                FeedbackNote = s.FeedbackNote
            }).ToList(),
            Attendances = attendances.Select(a => new TeacherStudentAttendanceRowDto
            {
                Id = a.Id,
                ClassId = a.ClassId,
                ClassName = classMap.GetValueOrDefault(a.ClassId)?.Name ?? "Lớp học",
                AttendanceDate = a.AttendanceDate,
                Status = a.Status,
                Notes = a.Notes
            }).ToList(),
            CommonWeaknesses = weaknesses,
            Notes = notes
        };
    }

    public async Task<TeacherStudentNoteDto> AddStudentNoteAsync(
        Guid studentId,
        CreateTeacherStudentNoteDto dto,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        if (string.IsNullOrWhiteSpace(dto.Note))
        {
            throw new ArgumentException("Nội dung ghi chú không được để trống.");
        }

        IQueryable<TeachingClass> classQuery = _dbContext.TeachingClasses.AsNoTracking().Where(c => !c.IsArchived);
        if (!isAdmin) classQuery = classQuery.Where(c => c.TeacherId == userId);
        var teacherClassIds = await classQuery.Select(c => c.Id).ToListAsync(cancellationToken);

        if (dto.ClassId.HasValue)
        {
            if (!teacherClassIds.Contains(dto.ClassId.Value))
            {
                throw new UnauthorizedAccessException("Lớp học không tồn tại hoặc không thuộc quyền quản lý của bạn.");
            }

            var isMemberOfTargetClass = await _dbContext.TeachingClassMembers
                .AsNoTracking()
                .AnyAsync(m => m.StudentId == studentId && m.ClassId == dto.ClassId.Value, cancellationToken);

            if (!isMemberOfTargetClass)
            {
                throw new UnauthorizedAccessException("Học viên không thuộc lớp học đã chọn.");
            }
        }
        else
        {
            var hasAccess = await _dbContext.TeachingClassMembers
                .AsNoTracking()
                .AnyAsync(m => m.StudentId == studentId && teacherClassIds.Contains(m.ClassId), cancellationToken);

            if (!hasAccess)
            {
                throw new UnauthorizedAccessException("Bạn không có quyền thêm ghi chú cho học sinh này.");
            }
        }

        var entity = new TeacherStudentNote
        {
            Id = Guid.NewGuid(),
            TeacherId = userId,
            StudentId = studentId,
            ClassId = dto.ClassId,
            Category = dto.Category.Trim().ToUpperInvariant(),
            Note = dto.Note.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.TeacherStudentNotes.Add(entity);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return new TeacherStudentNoteDto
        {
            Id = entity.Id,
            ClassId = entity.ClassId,
            Category = entity.Category,
            Note = entity.Note,
            CreatedAt = entity.CreatedAt
        };
    }

    public async Task<TeacherStudentClassMembershipDto> SuspendStudentInClassAsync(
        Guid studentId,
        Guid classId,
        string reason,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new ArgumentException("Vui lòng nhập lý do đình chỉ học viên trong lớp.");
        }

        var trimmedReason = reason.Trim();
        if (trimmedReason.Length > 1000)
        {
            throw new ArgumentException("Lý do đình chỉ không được vượt quá 1000 ký tự.");
        }

        var cls = await _dbContext.TeachingClasses
            .FirstOrDefaultAsync(c => c.Id == classId && !c.IsArchived, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy lớp học.");

        if (!isAdmin && cls.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền đình chỉ học viên trong lớp học này.");
        }

        var member = await _dbContext.TeachingClassMembers
            .FirstOrDefaultAsync(m => m.ClassId == classId && m.StudentId == studentId, cancellationToken)
            ?? throw new KeyNotFoundException("Học viên không thuộc lớp học này.");

        member.Status = "SUSPENDED";
        member.SuspensionReason = trimmedReason;
        member.SuspendedByTeacherId = userId;
        member.SuspendedAt = DateTime.UtcNow;
        member.UpdatedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);

        return new TeacherStudentClassMembershipDto
        {
            ClassId = member.ClassId,
            StudentId = member.StudentId,
            Status = member.Status,
            SuspensionReason = member.SuspensionReason,
            SuspendedByTeacherId = member.SuspendedByTeacherId,
            SuspendedAt = member.SuspendedAt
        };
    }

    public async Task<TeacherStudentClassMembershipDto> RestoreStudentInClassAsync(
        Guid studentId,
        Guid classId,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var cls = await _dbContext.TeachingClasses
            .FirstOrDefaultAsync(c => c.Id == classId && !c.IsArchived, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy lớp học.");

        if (!isAdmin && cls.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền khôi phục học viên trong lớp học này.");
        }

        var member = await _dbContext.TeachingClassMembers
            .FirstOrDefaultAsync(m => m.ClassId == classId && m.StudentId == studentId, cancellationToken)
            ?? throw new KeyNotFoundException("Học viên không thuộc lớp học này.");

        if (!string.Equals(member.Status, "SUSPENDED", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(member.Status, "PAUSED", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Chỉ có thể khôi phục học viên đang ở trạng thái SUSPENDED hoặc PAUSED.");
        }

        member.Status = "ACTIVE";
        member.UpdatedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);

        return new TeacherStudentClassMembershipDto
        {
            ClassId = member.ClassId,
            StudentId = member.StudentId,
            Status = member.Status,
            SuspensionReason = member.SuspensionReason,
            SuspendedByTeacherId = member.SuspendedByTeacherId,
            SuspendedAt = member.SuspendedAt
        };
    }
}
