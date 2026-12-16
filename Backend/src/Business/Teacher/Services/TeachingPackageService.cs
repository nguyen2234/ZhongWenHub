using System.Collections.Concurrent;
using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public sealed class TeachingPackageService : ITeachingPackageService
{
    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> PackageEnrollmentLocks = new();
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private readonly ApplicationDbContext _dbContext;
    private readonly INotificationService? _notificationService;

    public TeachingPackageService(ApplicationDbContext dbContext, INotificationService? notificationService = null)
    {
        _dbContext = dbContext;
        _notificationService = notificationService;
    }

    public async Task<IReadOnlyList<TeachingPackageDto>> GetMyPackagesAsync(Guid teacherId, CancellationToken cancellationToken = default)
    {
        var items = await _dbContext.TeachingPackages
            .AsNoTracking()
            .Include(p => p.Teacher)
            .Include(p => p.Course)
            .Include(p => p.LinkedClass)
            .Where(p => p.TeacherId == teacherId)
            .OrderByDescending(p => p.UpdatedAt ?? p.CreatedAt)
            .ToListAsync(cancellationToken);

        return items.Select(MapToDto).ToList();
    }

    public async Task<TeachingPackageDto> GetPackageByIdAsync(Guid packageId, Guid teacherId, CancellationToken cancellationToken = default)
    {
        var pkg = await _dbContext.TeachingPackages
            .AsNoTracking()
            .Include(p => p.Teacher)
            .Include(p => p.Course)
            .Include(p => p.LinkedClass)
            .FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy gói giảng dạy '{packageId}'.");

        if (pkg.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền truy cập gói giảng dạy này.");
        }

        return MapToDto(pkg);
    }

    private static (string Title, string Description, decimal FeeVnd, int TotalSessions, string ScheduleSummary) ValidatePackageInput(
        string title,
        string? description,
        decimal feeVnd,
        int totalSessions,
        string? scheduleSummary,
        int capacity = 30,
        DateTime? startDate = null,
        DateTime? endDate = null)
    {
        var trimmedTitle = title?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedTitle) || trimmedTitle.Length > 200)
        {
            throw new ArgumentException("Tiêu đề gói giảng dạy phải từ 1 đến 200 ký tự.", nameof(title));
        }

        var trimmedDesc = description?.Trim() ?? string.Empty;
        if (trimmedDesc.Length > 2000)
        {
            throw new ArgumentException("Mô tả gói giảng dạy không được vượt quá 2000 ký tự.", nameof(description));
        }

        if (feeVnd < 0)
        {
            throw new ArgumentException("Học phí không được âm.", nameof(feeVnd));
        }

        if (totalSessions is < 1 or > 500)
        {
            throw new ArgumentException("Số buổi học phải từ 1 đến 500.", nameof(totalSessions));
        }

        if (capacity is < 1 or > 10000)
        {
            throw new ArgumentException("Sức chứa phải từ 1 đến 10.000 học viên.", nameof(capacity));
        }
        if (startDate.HasValue && endDate.HasValue && endDate.Value.Date < startDate.Value.Date)
        {
            throw new ArgumentException("Ngày kết thúc không thể trước ngày bắt đầu.", nameof(endDate));
        }

        var trimmedSchedule = scheduleSummary?.Trim() ?? string.Empty;
        if (trimmedSchedule.Length > 300)
        {
            throw new ArgumentException("Lịch học tối đa 300 ký tự.", nameof(scheduleSummary));
        }

        return (trimmedTitle, trimmedDesc, feeVnd, totalSessions, trimmedSchedule);
    }

    private static string ValidateHskLevelId(string? hskLevelId, string fallback)
    {
        if (string.IsNullOrWhiteSpace(hskLevelId))
        {
            return fallback;
        }

        var trimmed = hskLevelId.Trim();
        if (trimmed.Length > 50)
        {
            throw new ArgumentException("Mã cấp độ HSK không được vượt quá 50 ký tự.", nameof(hskLevelId));
        }

        return trimmed;
    }

    private static string? NormalizeAndValidateNote(string? note)
    {
        if (string.IsNullOrWhiteSpace(note))
        {
            return null;
        }

        var trimmed = note.Trim();
        if (trimmed.Length > 500)
        {
            throw new ArgumentException("Ghi chú không được vượt quá 500 ký tự.", nameof(note));
        }

        return trimmed;
    }

    public async Task<TeachingPackageDto> CreatePackageAsync(Guid teacherId, CreateTeachingPackageDto dto, CancellationToken cancellationToken = default)
    {
        var (title, description, feeVnd, totalSessions, scheduleSummary) =
            ValidatePackageInput(dto.Title, dto.Description, dto.FeeVnd, dto.TotalSessions, dto.ScheduleSummary, dto.Capacity, dto.StartDate, dto.EndDate);
        var hskLevelId = ValidateHskLevelId(dto.HskLevelId, "level-hsk-1");

        if (dto.CourseId.HasValue)
        {
            var courseExists = await _dbContext.Courses.AsNoTracking().AnyAsync(c => c.Id == dto.CourseId.Value, cancellationToken);
            if (!courseExists)
            {
                throw new KeyNotFoundException($"Không tìm thấy khóa học '{dto.CourseId.Value}'.");
            }
        }

        var templates = dto.AssignmentTemplates ?? [];
        var pkg = new TeachingPackage
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherId,
            Title = title,
            Description = description,
            HskLevelId = hskLevelId,
            CourseId = dto.CourseId,
            Status = "DRAFT",
            Version = 1,
            FeeVnd = feeVnd,
            TotalSessions = totalSessions,
            ScheduleSummary = scheduleSummary,
            Capacity = dto.Capacity,
            StartDate = dto.StartDate?.Date,
            EndDate = dto.EndDate?.Date,
            AssignmentTemplatesJson = JsonSerializer.Serialize(templates, JsonOptions),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _dbContext.TeachingPackages.Add(pkg);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return await GetPackageByIdAsync(pkg.Id, teacherId, cancellationToken);
    }

    public async Task<TeachingPackageDto> UpdatePackageAsync(Guid packageId, Guid teacherId, UpdateTeachingPackageDto dto, CancellationToken cancellationToken = default)
    {
        var pkg = await _dbContext.TeachingPackages
            .FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy gói giảng dạy '{packageId}'.");

        if (pkg.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chỉnh sửa gói giảng dạy này.");
        }
        if (string.Equals(pkg.Status, "ARCHIVED", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Không thể chỉnh sửa lớp học đã lưu trữ.");

        var (title, description, feeVnd, totalSessions, scheduleSummary) =
            ValidatePackageInput(dto.Title, dto.Description, dto.FeeVnd, dto.TotalSessions, dto.ScheduleSummary, dto.Capacity, dto.StartDate, dto.EndDate);
        var hskLevelId = ValidateHskLevelId(dto.HskLevelId, pkg.HskLevelId);
        var newTemplatesJson = JsonSerializer.Serialize(dto.AssignmentTemplates ?? [], JsonOptions);

        var hasApprovedEnrollments = await _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .AnyAsync(e => e.PackageId == packageId && e.Status == "APPROVED", cancellationToken);

        if (hasApprovedEnrollments &&
            (pkg.FeeVnd != feeVnd ||
             pkg.TotalSessions != totalSessions ||
             pkg.Capacity != dto.Capacity || pkg.StartDate != dto.StartDate?.Date || pkg.EndDate != dto.EndDate?.Date ||
             !string.Equals(pkg.ScheduleSummary, scheduleSummary, StringComparison.Ordinal) ||
             pkg.CourseId != dto.CourseId))
        {
            throw new InvalidOperationException("Không thể thay đổi học phí, số buổi, lịch học, giáo trình hoặc lớp liên kết của gói đã có học viên tham gia.");
        }

        if (dto.CourseId.HasValue)
        {
            var courseExists = await _dbContext.Courses.AsNoTracking().AnyAsync(c => c.Id == dto.CourseId.Value, cancellationToken);
            if (!courseExists)
            {
                throw new KeyNotFoundException($"Không tìm thấy khóa học '{dto.CourseId.Value}'.");
            }
        }

        var significantChanged =
            !string.Equals(pkg.Title, title, StringComparison.Ordinal) ||
            !string.Equals(pkg.Description, description, StringComparison.Ordinal) ||
            !string.Equals(pkg.HskLevelId, hskLevelId, StringComparison.Ordinal) ||
            pkg.CourseId != dto.CourseId ||
            pkg.FeeVnd != feeVnd ||
            pkg.TotalSessions != totalSessions ||
            pkg.Capacity != dto.Capacity || pkg.StartDate != dto.StartDate?.Date || pkg.EndDate != dto.EndDate?.Date ||
            !string.Equals(pkg.ScheduleSummary, scheduleSummary, StringComparison.Ordinal) ||
            !string.Equals(pkg.AssignmentTemplatesJson, newTemplatesJson, StringComparison.Ordinal);

        if (significantChanged && await _dbContext.TeachingPackageEnrollments.AsNoTracking()
            .AnyAsync(e => e.PackageId == packageId && (e.Status == "PENDING" || e.Status == "APPROVED"), cancellationToken))
            throw new InvalidOperationException("Không thể thay đổi thông tin lớp đã có học viên đăng ký.");

        TeachingClass? linked = null;
        if (significantChanged && pkg.LinkedClassId.HasValue)
        {
            linked = await _dbContext.TeachingClasses.FirstOrDefaultAsync(
                c => c.Id == pkg.LinkedClassId.Value && c.TeacherId == teacherId, cancellationToken)
                ?? throw new InvalidOperationException("Lớp học liên kết không tồn tại hoặc không thuộc giảng viên phụ trách.");
            if (linked.IsScheduleConfirmed && (pkg.StartDate != dto.StartDate?.Date || pkg.EndDate != dto.EndDate?.Date))
                throw new InvalidOperationException("Không thể đổi thời hạn lớp sau khi xác nhận lịch chính thức.");
        }

        pkg.Title = title;
        pkg.Description = description;
        pkg.HskLevelId = hskLevelId;
        pkg.CourseId = dto.CourseId;
        pkg.FeeVnd = feeVnd;
        pkg.TotalSessions = totalSessions;
        pkg.ScheduleSummary = scheduleSummary;
        pkg.Capacity = dto.Capacity;
        pkg.StartDate = dto.StartDate?.Date;
        pkg.EndDate = dto.EndDate?.Date;
        pkg.AssignmentTemplatesJson = newTemplatesJson;
        pkg.Version += 1;
        pkg.UpdatedAt = DateTime.UtcNow;

        if (significantChanged &&
            (string.Equals(pkg.Status, "APPROVED", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(pkg.Status, "OPEN", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(pkg.Status, "PUBLISHED", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(pkg.Status, "PENDING_APPROVAL", StringComparison.OrdinalIgnoreCase)))
        {
            pkg.Status = "DRAFT";
            pkg.SubmittedForApprovalAt = null;
            pkg.ReviewedByAdminId = null;
            pkg.ReviewedAt = null;
            pkg.RejectionReason = null;
            if (linked != null)
            {
                linked.Name = pkg.Title;
                linked.Description = pkg.Description;
                linked.HskLevelId = pkg.HskLevelId;
                linked.CourseId = pkg.CourseId;
                linked.Capacity = pkg.Capacity;
                linked.StartDate = (pkg.StartDate ?? linked.StartDate).Date;
                linked.EndDate = pkg.EndDate?.Date;
                linked.Status = "DRAFT";
                linked.UpdatedAt = DateTime.UtcNow;
            }
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetPackageByIdAsync(pkg.Id, teacherId, cancellationToken);
    }

    public async Task<TeachingPackageDto> SubmitForApprovalAsync(Guid packageId, Guid teacherId, CancellationToken cancellationToken = default)
    {
        var pkg = await _dbContext.TeachingPackages
            .FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy gói giảng dạy '{packageId}'.");

        if (pkg.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền gửi duyệt gói giảng dạy này.");
        }

        if (string.Equals(pkg.Status, "PENDING_APPROVAL", StringComparison.OrdinalIgnoreCase))
        {
            return await GetPackageByIdAsync(pkg.Id, teacherId, cancellationToken);
        }

        if (!string.Equals(pkg.Status, "DRAFT", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(pkg.Status, "REJECTED", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Chỉ có thể gửi duyệt gói giảng dạy ở trạng thái DRAFT hoặc REJECTED.");
        }

        pkg.Status = "PENDING_APPROVAL";
        pkg.SubmittedForApprovalAt = DateTime.UtcNow;
        pkg.RejectionReason = null;
        pkg.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetPackageByIdAsync(pkg.Id, teacherId, cancellationToken);
    }

    public async Task<TeachingPackageDto> PublishPackageAsync(Guid packageId, Guid teacherId, CancellationToken cancellationToken = default)
    {
        var pkg = await _dbContext.TeachingPackages
            .FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy gói giảng dạy '{packageId}'.");

        if (pkg.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xuất bản gói giảng dạy này.");
        }

        if (string.Equals(pkg.Status, "OPEN", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(pkg.Status, "APPROVED", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(pkg.Status, "PUBLISHED", StringComparison.OrdinalIgnoreCase))
        {
            return await GetPackageByIdAsync(pkg.Id, teacherId, cancellationToken);
        }

        // Legacy endpoint remains idempotent for existing clients. CM approval now
        // opens registration directly, so teachers no longer publish approved offers.
        if (!string.Equals(pkg.Status, "APPROVED", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Gói giảng dạy phải được Admin duyệt (APPROVED) trước khi xuất bản.");
        }

        pkg.Status = "PUBLISHED";
        pkg.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetPackageByIdAsync(pkg.Id, teacherId, cancellationToken);
    }

    public async Task<TeachingPackageDto> ArchivePackageAsync(Guid packageId, Guid teacherId, CancellationToken cancellationToken = default)
    {
        var pkg = await _dbContext.TeachingPackages
            .FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy gói giảng dạy '{packageId}'.");

        if (pkg.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền lưu trữ gói giảng dạy này.");
        }

        var linked = pkg.LinkedClassId.HasValue
            ? await _dbContext.TeachingClasses.FirstOrDefaultAsync(c => c.Id == pkg.LinkedClassId.Value && c.TeacherId == teacherId, cancellationToken)
                ?? throw new InvalidOperationException("Lớp học liên kết không tồn tại hoặc không thuộc giảng viên phụ trách.")
            : null;
        var expired = (linked?.EndDate ?? pkg.EndDate)?.Date < DateTime.UtcNow.Date;
        if (!expired && (await _dbContext.TeachingPackageEnrollments.AnyAsync(
                e => e.PackageId == packageId && (e.Status == "PENDING" || e.Status == "APPROVED"), cancellationToken) ||
            (linked != null && await _dbContext.TeachingClassMembers.AnyAsync(
                m => m.ClassId == linked.Id && m.Status != "DROPPED" && m.Status != "COMPLETED" && m.Status != "REMOVED", cancellationToken))))
            throw new InvalidOperationException("Chỉ có thể lưu trữ lớp đã kết thúc hoặc không còn học viên đăng ký.");

        pkg.Status = "ARCHIVED";
        pkg.UpdatedAt = DateTime.UtcNow;
        if (linked != null)
        {
            linked.Status = "ARCHIVED";
            linked.IsArchived = true;
            linked.ArchivedAt ??= DateTime.UtcNow;
            linked.UpdatedAt = DateTime.UtcNow;
        }
        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetPackageByIdAsync(pkg.Id, teacherId, cancellationToken);
    }

    public async Task<ApplyTeachingPackageResultDto> ApplyToClassAsync(
        Guid packageId,
        Guid classId,
        Guid teacherId,
        ApplyTeachingPackageDto dto,
        CancellationToken cancellationToken = default)
    {
        var pkg = await _dbContext.TeachingPackages
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy gói giảng dạy '{packageId}'.");

        if (pkg.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền sử dụng gói giảng dạy này.");
        }

        if (!IsOpenForEnrollment(pkg.Status))
        {
            throw new ArgumentException("Chỉ có thể áp dụng gói giảng dạy đã xuất bản (PUBLISHED).");
        }
        if (pkg.LinkedClassId.HasValue && pkg.LinkedClassId.Value != classId)
            throw new InvalidOperationException("Khóa học chỉ được áp dụng cho lớp học đã liên kết.");
        if (await _dbContext.TeachingPackages.AnyAsync(p => p.Id != packageId && p.LinkedClassId == classId, cancellationToken))
            throw new InvalidOperationException("Lớp học đã liên kết với khóa học khác.");

        var cls = await _dbContext.TeachingClasses
            .FirstOrDefaultAsync(c => c.Id == classId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy lớp học '{classId}'.");

        if (cls.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền áp dụng gói vào lớp học này.");
        }

        var curriculumUpdated = false;
        if (pkg.CourseId.HasValue && cls.CourseId != pkg.CourseId)
        {
            cls.CourseId = pkg.CourseId.Value;
            cls.UpdatedAt = DateTime.UtcNow;
            curriculumUpdated = true;
        }

        var createdCount = 0;
        if (dto.IncludeAssignments)
        {
            var templates = DeserializeTemplates(pkg.AssignmentTemplatesJson);
            foreach (var tpl in templates)
            {
                if (string.IsNullOrWhiteSpace(tpl.Title)) continue;

                var assignment = new TeachingAssignment
                {
                    Id = Guid.NewGuid(),
                    TeacherId = teacherId,
                    Title = tpl.Title.Trim(),
                    Description = tpl.Description?.Trim() ?? string.Empty,
                    HskLevelId = pkg.HskLevelId,
                    Status = "DRAFT",
                    TimeLimitMinutes = tpl.DurationMinutes > 0 ? tpl.DurationMinutes : 30,
                    PassingPoints = tpl.PassScore > 0 ? tpl.PassScore : 60,
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow
                };

                if (tpl.QuestionIds is { Count: > 0 })
                {
                    var validExercises = await _dbContext.Exercises
                        .AsNoTracking()
                        .Where(q => tpl.QuestionIds.Contains(q.Id)
                            && q.Status == "PUBLISHED"
                            && q.ReviewStatus == "APPROVED")
                        .ToListAsync(cancellationToken);

                    var exerciseById = validExercises.ToDictionary(q => q.Id);
                    var order = 1;
                    foreach (var questionId in tpl.QuestionIds.Distinct())
                    {
                        if (!exerciseById.TryGetValue(questionId, out var q))
                        {
                            continue;
                        }
                        assignment.Questions.Add(new AssignmentQuestion
                        {
                            Id = Guid.NewGuid(),
                            AssignmentId = assignment.Id,
                            QuestionBankItemId = q.Id,
                            Prompt = !string.IsNullOrWhiteSpace(q.PromptHanzi) ? q.PromptHanzi : (q.PromptVietnamese ?? q.Title),
                            QuestionType = string.IsNullOrWhiteSpace(q.Type) ? "SINGLE_CHOICE" : q.Type,
                            OptionsJson = q.OptionsJson,
                            CorrectAnswer = ResolveObjectiveCorrectAnswer(q.CorrectAnswer, q.CorrectOptionIndex, q.OptionsJson),
                            Explanation = q.Explanation,
                            OrderIndex = order++,
                            Points = 10
                        });
                    }
                }

                assignment.Targets.Add(new AssignmentTarget
                {
                    Id = Guid.NewGuid(),
                    AssignmentId = assignment.Id,
                    ClassId = cls.Id
                });

                _dbContext.TeachingAssignments.Add(assignment);
                createdCount++;
            }
        }

        if (curriculumUpdated || createdCount > 0)
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        return new ApplyTeachingPackageResultDto(
            PackageId: pkg.Id,
            AppliedVersion: pkg.Version,
            ClassId: cls.Id,
            CurriculumUpdated: curriculumUpdated,
            CreatedDraftAssignmentsCount: createdCount);
    }

    public async Task<IReadOnlyList<TeachingPackageDto>> GetPublishedPackagesAsync(CancellationToken cancellationToken = default)
    {
        var items = await _dbContext.TeachingPackages
            .AsNoTracking()
            .Include(p => p.Teacher)
            .Include(p => p.Course)
            .Include(p => p.LinkedClass)
            .Where(p => p.Status == "OPEN" || p.Status == "PUBLISHED" || p.Status == "APPROVED")
            .OrderByDescending(p => p.UpdatedAt ?? p.CreatedAt)
            .ToListAsync(cancellationToken);

        return items.Select(MapToDto).ToList();
    }

    public async Task<TeachingPackageDto> GetPublishedPackageByIdAsync(Guid packageId, CancellationToken cancellationToken = default)
    {
        var pkg = await _dbContext.TeachingPackages
            .AsNoTracking()
            .Include(p => p.Teacher)
            .Include(p => p.Course)
            .Include(p => p.LinkedClass)
            .FirstOrDefaultAsync(p => p.Id == packageId && (p.Status == "OPEN" || p.Status == "PUBLISHED" || p.Status == "APPROVED"), cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy gói giảng dạy '{packageId}'.");

        return MapToDto(pkg);
    }

    public async Task<TeachingPackageEnrollmentDto> EnrollAsync(
        Guid packageId,
        Guid studentId,
        EnrollPackageRequestDto dto,
        CancellationToken cancellationToken = default)
    {
        var pkgLock = PackageEnrollmentLocks.GetOrAdd(packageId, _ => new SemaphoreSlim(1, 1));
        await pkgLock.WaitAsync(cancellationToken);
        try
        {
            if (_dbContext.Database.IsRelational())
            {
                var strategy = _dbContext.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    await using var tx = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
                    var res = await EnrollInternalAsync(packageId, studentId, dto, cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return res;
                });
            }
            return await EnrollInternalAsync(packageId, studentId, dto, cancellationToken);
        }
        finally
        {
            pkgLock.Release();
        }
    }

    private async Task<TeachingPackageEnrollmentDto> EnrollInternalAsync(
        Guid packageId,
        Guid studentId,
        EnrollPackageRequestDto dto,
        CancellationToken cancellationToken)
    {
        var pkg = await _dbContext.TeachingPackages
            .Include(p => p.Teacher)
            .Include(p => p.LinkedClass)
            .FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy gói giảng dạy '{packageId}'.");

        if (!IsOpenForEnrollment(pkg.Status))
        {
            throw new ArgumentException("Gói giảng dạy này hiện chưa mở đăng ký.");
        }

        if ((pkg.StartDate.HasValue && pkg.StartDate.Value.Date < DateTime.UtcNow.Date) ||
            (pkg.EndDate.HasValue && pkg.EndDate.Value.Date < DateTime.UtcNow.Date))
            throw new ArgumentException("Khóa học đã bắt đầu hoặc hết hạn nhận đăng ký.");
        if (pkg.FeeVnd > 0m)
            throw new InvalidOperationException("Khóa học có học phí cần được thanh toán và xác minh trước khi ghi danh.");
        if (!pkg.LinkedClassId.HasValue)
            throw new InvalidOperationException("Khóa học chưa có lớp học liên kết. Vui lòng liên hệ quản lý.");

        var activePackageEnrollmentCount = await _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .CountAsync(e => e.PackageId == packageId && (e.Status == "PENDING" || e.Status == "APPROVED"), cancellationToken);
        if (pkg.Capacity > 0 && activePackageEnrollmentCount >= pkg.Capacity)
            throw new ArgumentException("Khóa học đã đủ số lượng học viên tối đa.");

        if (pkg.LinkedClass != null)
        {
            if (string.Equals(pkg.LinkedClass.Status, "ARCHIVED", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(pkg.LinkedClass.Status, "CANCELLED", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(pkg.LinkedClass.Status, "COMPLETED", StringComparison.OrdinalIgnoreCase))
            {
                throw new ArgumentException("Lớp học liên kết với gói này hiện đã đóng hoặc kết thúc.");
            }

            if (pkg.LinkedClass.Capacity > 0)
            {
                var activeCount = await _dbContext.TeachingClassMembers
                    .AsNoTracking()
                    .CountAsync(m => m.ClassId == pkg.LinkedClass.Id && m.Status == "ACTIVE", cancellationToken);
                if (activeCount >= pkg.LinkedClass.Capacity)
                {
                    throw new ArgumentException("Lớp học đã đủ sĩ số tối đa.");
                }
            }
        }

        var existingActive = await _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .AnyAsync(e => e.PackageId == packageId && e.StudentId == studentId && (e.Status == "PENDING" || e.Status == "APPROVED"), cancellationToken);

        if (existingActive)
        {
            throw new ArgumentException("Bạn đã đăng ký hoặc đang chờ duyệt cho gói học này.");
        }

        var studentNote = NormalizeAndValidateNote(dto.Note);

        var student = await _dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == studentId, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy thông tin học viên.");

        var enrollment = new TeachingPackageEnrollment
        {
            Id = Guid.NewGuid(),
            PackageId = pkg.Id,
            StudentId = studentId,
            TargetClassId = pkg.LinkedClassId,
            Status = pkg.FeeVnd == 0m ? "APPROVED" : "PENDING",
            StudentNote = studentNote,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        _dbContext.TeachingPackageEnrollments.Add(enrollment);
        if (pkg.LinkedClassId.HasValue)
        {
            await AddStudentToLinkedClassAsync(pkg, enrollment, cancellationToken);
        }
        await _dbContext.SaveChangesAsync(cancellationToken);

        if (_notificationService != null)
        {
            var classInfo = pkg.LinkedClass != null ? $" (lớp {pkg.LinkedClass.Name})" : string.Empty;
            await _notificationService.CreateIdempotentNotificationAsync(
                pkg.TeacherId,
                $"pkg-enroll:{enrollment.Id}",
                "Yêu cầu đăng ký gói học mới",
                $"Học viên {student.DisplayName ?? student.UserName} vừa đăng ký gói \"{pkg.Title}\"{classInfo} lúc {enrollment.CreatedAt:dd/MM/yyyy HH:mm} UTC.",
                "INFO",
                "/management/teacher/packages",
                cancellationToken);

            if (enrollment.Status == "APPROVED" && enrollment.TargetClassId.HasValue)
            {
                await _notificationService.CreateIdempotentNotificationAsync(
                    studentId,
                    $"pkg-enroll-approved:{enrollment.Id}",
                    "Đăng ký gói học đã được xác nhận",
                    $"Bạn đã được ghi danh vào lớp của gói \"{pkg.Title}\".",
                    "SUCCESS",
                    "/classes",
                    cancellationToken);
            }
        }

        return await GetEnrollmentDtoAsync(enrollment.Id, cancellationToken);
    }

    private static bool IsOpenForEnrollment(string status) =>
        string.Equals(status, "OPEN", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(status, "PUBLISHED", StringComparison.OrdinalIgnoreCase) ||
        string.Equals(status, "APPROVED", StringComparison.OrdinalIgnoreCase);

    internal async Task AddStudentToLinkedClassAsync(
        TeachingPackage package,
        TeachingPackageEnrollment enrollment,
        CancellationToken cancellationToken)
    {
        var classId = package.LinkedClassId ?? enrollment.TargetClassId;
        if (!classId.HasValue)
            throw new InvalidOperationException("Khóa học chưa có lớp học liên kết để ghi danh.");

        var cls = await _dbContext.TeachingClasses
            .Include(c => c.Schedules)
            .FirstOrDefaultAsync(c => c.Id == classId.Value && c.TeacherId == package.TeacherId, cancellationToken)
            ?? throw new InvalidOperationException("Lớp học liên kết không tồn tại hoặc không thuộc giảng viên phụ trách.");
        if (cls.IsArchived || cls.Status is "ARCHIVED" or "CANCELLED" or "COMPLETED" ||
            (cls.EndDate.HasValue && cls.EndDate.Value.Date < DateTime.UtcNow.Date))
        {
            throw new InvalidOperationException("Lớp học đã đóng hoặc hết hạn đăng ký.");
        }

        var member = await _dbContext.TeachingClassMembers
            .FirstOrDefaultAsync(m => m.ClassId == cls.Id && m.StudentId == enrollment.StudentId, cancellationToken);
        if (member == null || !string.Equals(member.Status, "ACTIVE", StringComparison.OrdinalIgnoreCase))
        {
            var activeCount = await _dbContext.TeachingClassMembers.AsNoTracking()
                .CountAsync(m => m.ClassId == cls.Id && m.Status == "ACTIVE", cancellationToken);
            if (cls.Capacity > 0 && activeCount >= cls.Capacity)
            {
                throw new InvalidOperationException("Lớp học đã đủ sĩ số tối đa.");
            }
        }

        EnsureOfficialScheduleGenerated(cls);

        if (member == null)
        {
            _dbContext.TeachingClassMembers.Add(new TeachingClassMember
            {
                Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = enrollment.StudentId,
                Status = "ACTIVE", EnrolledAt = DateTime.UtcNow, CreatedAt = DateTime.UtcNow
            });
        }
        else if (!string.Equals(member.Status, "ACTIVE", StringComparison.OrdinalIgnoreCase))
        {
            member.Status = "ACTIVE";
            member.UpdatedAt = DateTime.UtcNow;
        }

        enrollment.TargetClassId = cls.Id;
        enrollment.Status = "APPROVED";
        enrollment.ReviewedAt = DateTime.UtcNow;
        enrollment.UpdatedAt = DateTime.UtcNow;
    }

    public async Task<IReadOnlyList<TeachingPackageEnrollmentDto>> GetMyEnrollmentsAsync(Guid studentId, CancellationToken cancellationToken = default)
    {
        var list = await _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .Include(e => e.Package)!.ThenInclude(p => p!.Teacher)
            .Include(e => e.Student)
            .Include(e => e.TargetClass)
            .Where(e => e.StudentId == studentId)
            .OrderByDescending(e => e.CreatedAt)
            .ToListAsync(cancellationToken);

        return list.Select(MapEnrollmentToDto).ToList();
    }

    public async Task<IReadOnlyList<TeachingPackageEnrollmentDto>> GetTeacherEnrollmentsAsync(Guid teacherId, CancellationToken cancellationToken = default)
    {
        var list = await _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .Include(e => e.Package)!.ThenInclude(p => p!.Teacher)
            .Include(e => e.Student)
            .Include(e => e.TargetClass)
            .Where(e => e.Package != null && e.Package.TeacherId == teacherId)
            .OrderByDescending(e => e.CreatedAt)
            .ToListAsync(cancellationToken);

        return list.Select(MapEnrollmentToDto).ToList();
    }

    public async Task<TeachingPackageEnrollmentDto> ApproveEnrollmentAsync(
        Guid enrollmentId,
        Guid teacherId,
        ReviewPackageEnrollmentDto dto,
        CancellationToken cancellationToken = default)
    {
        var enrollment = await _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .Include(e => e.Package)
            .FirstOrDefaultAsync(e => e.Id == enrollmentId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy yêu cầu đăng ký '{enrollmentId}'.");

        if (enrollment.Package == null || enrollment.Package.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền duyệt yêu cầu đăng ký này.");
        }

        var lockKey = dto.TargetClassId ?? enrollment.TargetClassId ?? enrollment.Package.LinkedClassId ?? enrollment.PackageId;
        var approvalLock = PackageEnrollmentLocks.GetOrAdd(lockKey, _ => new SemaphoreSlim(1, 1));
        await approvalLock.WaitAsync(cancellationToken);
        try
        {
            if (_dbContext.Database.IsRelational())
            {
                var strategy = _dbContext.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    await using var tx = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
                    var freshEnrollment = await _dbContext.TeachingPackageEnrollments
                        .Include(e => e.Package)
                        .FirstOrDefaultAsync(e => e.Id == enrollmentId, cancellationToken)
                        ?? throw new KeyNotFoundException($"Không tìm thấy yêu cầu đăng ký '{enrollmentId}'.");

                    if (string.Equals(freshEnrollment.Status, "APPROVED", StringComparison.OrdinalIgnoreCase))
                    {
                        await tx.CommitAsync(cancellationToken);
                        return await GetEnrollmentDtoAsync(freshEnrollment.Id, cancellationToken);
                    }

                    var result = await ApproveEnrollmentInternalAsync(freshEnrollment, teacherId, dto, cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return result;
                });
            }

            var inMemEnrollment = await _dbContext.TeachingPackageEnrollments
                .Include(e => e.Package)
                .FirstOrDefaultAsync(e => e.Id == enrollmentId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy yêu cầu đăng ký '{enrollmentId}'.");

            if (string.Equals(inMemEnrollment.Status, "APPROVED", StringComparison.OrdinalIgnoreCase))
            {
                return await GetEnrollmentDtoAsync(inMemEnrollment.Id, cancellationToken);
            }

            return await ApproveEnrollmentInternalAsync(inMemEnrollment, teacherId, dto, cancellationToken);
        }
        finally
        {
            approvalLock.Release();
        }
    }

    private async Task<TeachingPackageEnrollmentDto> ApproveEnrollmentInternalAsync(
        TeachingPackageEnrollment enrollment,
        Guid teacherId,
        ReviewPackageEnrollmentDto dto,
        CancellationToken cancellationToken)
    {
        if (!string.Equals(enrollment.Status, "PENDING", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Chỉ có thể duyệt yêu cầu đang ở trạng thái chờ duyệt (PENDING).");
        }

        if (dto.TargetClassId.HasValue)
        {
            if (enrollment.TargetClassId.HasValue && dto.TargetClassId.Value != enrollment.TargetClassId.Value)
            {
                throw new InvalidOperationException("Không thể tự chuyển học viên sang lớp học khác với lớp đã đăng ký.");
            }

            if (enrollment.Package!.LinkedClassId.HasValue && dto.TargetClassId.Value != enrollment.Package.LinkedClassId.Value)
            {
                throw new InvalidOperationException("Không thể tự chuyển học viên sang lớp học khác với lớp của gói giảng dạy.");
            }
        }

        var classId = dto.TargetClassId ?? enrollment.TargetClassId ?? enrollment.Package!.LinkedClassId;
        if (!classId.HasValue)
        {
            throw new InvalidOperationException("Gói giảng dạy chưa liên kết với lớp học cụ thể để ghi danh học viên.");
        }

        var cls = await _dbContext.TeachingClasses
            .Include(c => c.Schedules)
            .FirstOrDefaultAsync(c => c.Id == classId.Value && c.TeacherId == teacherId, cancellationToken)
            ?? throw new UnauthorizedAccessException("Lớp học đích không tồn tại hoặc không thuộc quyền quản lý của bạn.");

        if (string.Equals(cls.Status, "ARCHIVED", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(cls.Status, "CANCELLED", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(cls.Status, "COMPLETED", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Lớp học đích hiện đã đóng hoặc kết thúc, không thể duyệt học viên vào lớp.");
        }

        var member = await _dbContext.TeachingClassMembers
            .FirstOrDefaultAsync(m => m.ClassId == cls.Id && m.StudentId == enrollment.StudentId, cancellationToken);

        var requiresSeat = member == null || !string.Equals(member.Status, "ACTIVE", StringComparison.OrdinalIgnoreCase);
        if (requiresSeat && cls.Capacity > 0)
        {
            var activeCount = await _dbContext.TeachingClassMembers
                .AsNoTracking()
                .CountAsync(m => m.ClassId == cls.Id && m.Status == "ACTIVE", cancellationToken);
            if (activeCount >= cls.Capacity)
            {
                throw new InvalidOperationException("Lớp học đã đạt sĩ số tối đa, không thể duyệt thêm học viên.");
            }
        }

        EnsureOfficialScheduleGenerated(cls);

        if (member == null)
        {
            _dbContext.TeachingClassMembers.Add(new TeachingClassMember
            {
                Id = Guid.NewGuid(),
                ClassId = cls.Id,
                StudentId = enrollment.StudentId,
                Status = "ACTIVE",
                EnrolledAt = DateTime.UtcNow,
                CreatedAt = DateTime.UtcNow
            });
        }
        else if (!string.Equals(member.Status, "ACTIVE", StringComparison.OrdinalIgnoreCase))
        {
            member.Status = "ACTIVE";
            member.UpdatedAt = DateTime.UtcNow;
        }

        enrollment.TargetClassId = cls.Id;

        var now = DateTime.UtcNow;
        var teacherNote = NormalizeAndValidateNote(dto.Note);
        enrollment.Status = "APPROVED";
        enrollment.TeacherNote = teacherNote;
        enrollment.ReviewedAt = now;
        enrollment.UpdatedAt = now;

        await _dbContext.SaveChangesAsync(cancellationToken);

        if (_notificationService != null)
        {
            await _notificationService.CreateIdempotentNotificationAsync(
                enrollment.StudentId,
                $"pkg-enroll-approved:{enrollment.Id}",
                "Đăng ký gói học đã được xác nhận",
                $"Giảng viên đã duyệt đăng ký gói \"{enrollment.Package.Title}\" của bạn.",
                "SUCCESS",
                enrollment.TargetClassId.HasValue ? "/classes" : "/packages",
                cancellationToken);
        }

        return await GetEnrollmentDtoAsync(enrollment.Id, cancellationToken);
    }

    private void EnsureOfficialScheduleGenerated(TeachingClass cls)
    {
        if (cls.IsScheduleConfirmed) return;

        var templates = cls.Schedules.Where(s => !s.SessionDate.HasValue).ToList();
        if (templates.Count == 0 || !cls.EndDate.HasValue || cls.EndDate.Value.Date < cls.StartDate.Date)
            return;

        var existingKeys = new HashSet<string>(
            cls.Schedules.Where(s => s.SessionDate.HasValue)
                .Select(s => $"{s.SessionDate!.Value:yyyy-MM-dd}:{s.StartTime}"));
        for (var date = cls.StartDate.Date; date <= cls.EndDate.Value.Date; date = date.AddDays(1))
        {
            var dayKey = date.DayOfWeek.ToString().ToUpperInvariant();
            foreach (var tpl in templates.Where(t => t.DayOfWeek == dayKey))
            {
                var key = $"{date:yyyy-MM-dd}:{tpl.StartTime}";
                if (!existingKeys.Add(key)) continue;

                _dbContext.TeachingClassSchedules.Add(new TeachingClassSchedule
                {
                    Id = Guid.NewGuid(),
                    ClassId = cls.Id,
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
                });
            }
        }

        // A class without actual dated sessions must remain editable for scheduling.
        if (existingKeys.Count == 0) return;
        cls.IsScheduleConfirmed = true;
        cls.ScheduleConfirmedAt ??= DateTime.UtcNow;
        cls.UpdatedAt = DateTime.UtcNow;
    }

    public async Task<TeachingPackageEnrollmentDto> RejectEnrollmentAsync(
        Guid enrollmentId,
        Guid teacherId,
        ReviewPackageEnrollmentDto dto,
        CancellationToken cancellationToken = default)
    {
        var enrollment = await _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .Include(e => e.Package)
            .FirstOrDefaultAsync(e => e.Id == enrollmentId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy yêu cầu đăng ký '{enrollmentId}'.");

        if (enrollment.Package == null || enrollment.Package.TeacherId != teacherId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền từ chối yêu cầu đăng ký này.");
        }

        var lockKey = enrollment.TargetClassId ?? enrollment.Package.LinkedClassId ?? enrollment.PackageId;
        var reviewLock = PackageEnrollmentLocks.GetOrAdd(lockKey, _ => new SemaphoreSlim(1, 1));
        await reviewLock.WaitAsync(cancellationToken);
        try
        {
            if (_dbContext.Database.IsRelational())
            {
                var strategy = _dbContext.Database.CreateExecutionStrategy();
                return await strategy.ExecuteAsync(async () =>
                {
                    await using var tx = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
                    var fresh = await _dbContext.TeachingPackageEnrollments
                        .Include(e => e.Package)
                        .FirstOrDefaultAsync(e => e.Id == enrollmentId, cancellationToken)
                        ?? throw new KeyNotFoundException($"Không tìm thấy yêu cầu đăng ký '{enrollmentId}'.");
                    var res = await RejectEnrollmentInternalAsync(fresh, dto, cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return res;
                });
            }

            var inMem = await _dbContext.TeachingPackageEnrollments
                .Include(e => e.Package)
                .FirstOrDefaultAsync(e => e.Id == enrollmentId, cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy yêu cầu đăng ký '{enrollmentId}'.");
            return await RejectEnrollmentInternalAsync(inMem, dto, cancellationToken);
        }
        finally
        {
            reviewLock.Release();
        }
    }

    private async Task<TeachingPackageEnrollmentDto> RejectEnrollmentInternalAsync(
        TeachingPackageEnrollment enrollment,
        ReviewPackageEnrollmentDto dto,
        CancellationToken cancellationToken)
    {
        if (!string.Equals(enrollment.Status, "PENDING", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Chỉ có thể từ chối yêu cầu đang ở trạng thái chờ duyệt (PENDING).");
        }

        var teacherNote = NormalizeAndValidateNote(dto.Note);
        var now = DateTime.UtcNow;
        enrollment.Status = "REJECTED";
        enrollment.TeacherNote = teacherNote;
        enrollment.ReviewedAt = now;
        enrollment.UpdatedAt = now;

        // If the student already paid via VietQR (CONFIRMED), mark ALL related orders as REFUND_REQUIRED for Admin manual refund
        var paidOrders = await _dbContext.VietQrPaymentOrders
            .Where(o =>
                o.Status == "CONFIRMED" &&
                (o.EnrollmentId == enrollment.Id ||
                 (o.TargetType == "TEACHING_PACKAGE" && o.TargetId == enrollment.PackageId.ToString() && o.UserId == enrollment.StudentId)))
            .ToListAsync(cancellationToken);

        foreach (var paidOrder in paidOrders)
        {
            paidOrder.Status = "REFUND_REQUIRED";
            paidOrder.UpdatedAt = now;
            _dbContext.AuthAuditRecords.Add(new Data.Entities.AuthAuditRecord
            {
                UserId = enrollment.StudentId,
                Action = "VIETQR_PAYMENT_REFUND_REQUIRED",
                Details = System.Text.Json.JsonSerializer.Serialize(new
                {
                    paidOrder.OrderCode,
                    paidOrder.AmountVnd,
                    EnrollmentId = enrollment.Id,
                    TeacherNote = teacherNote,
                }),
            });
        }

        await _dbContext.SaveChangesAsync(cancellationToken);

        if (_notificationService != null && enrollment.Package != null)
        {
            await _notificationService.CreateNotificationAsync(
                enrollment.StudentId,
                "Yêu cầu đăng ký gói học bị từ chối",
                $"Đăng ký gói \"{enrollment.Package.Title}\" chưa được chấp nhận{(string.IsNullOrWhiteSpace(enrollment.TeacherNote) ? "." : $": {enrollment.TeacherNote}")}",
                "WARNING",
                "/packages",
                cancellationToken);
        }

        return await GetEnrollmentDtoAsync(enrollment.Id, cancellationToken);
    }

    private static string ResolveObjectiveCorrectAnswer(string? correctAnswer, int? correctOptionIndex, string? optionsJson)
    {
        if (!string.IsNullOrWhiteSpace(correctAnswer))
        {
            return correctAnswer;
        }

        if (correctOptionIndex.HasValue && correctOptionIndex.Value >= 0 && !string.IsNullOrWhiteSpace(optionsJson))
        {
            try
            {
                using var doc = JsonDocument.Parse(optionsJson);
                if (doc.RootElement.ValueKind == JsonValueKind.Array && correctOptionIndex.Value < doc.RootElement.GetArrayLength())
                {
                    var el = doc.RootElement[correctOptionIndex.Value];
                    if (el.ValueKind == JsonValueKind.String)
                    {
                        var val = el.GetString();
                        if (!string.IsNullOrWhiteSpace(val)) return val;
                    }
                    else if (el.ValueKind == JsonValueKind.Object)
                    {
                        var val = el.TryGetProperty("text", out var t) ? t.GetString()
                            : el.TryGetProperty("value", out var v) ? v.GetString()
                            : el.TryGetProperty("label", out var l) ? l.GetString()
                            : null;
                        if (!string.IsNullOrWhiteSpace(val)) return val;
                    }
                }
            }
            catch
            {
                // Ignore malformed OptionsJson and fall back below
            }
        }

        return correctOptionIndex?.ToString() ?? string.Empty;
    }

    private async Task<TeachingPackageEnrollmentDto> GetEnrollmentDtoAsync(Guid enrollmentId, CancellationToken cancellationToken)
    {
        var item = await _dbContext.TeachingPackageEnrollments
            .AsNoTracking()
            .Include(e => e.Package)!.ThenInclude(p => p!.Teacher)
            .Include(e => e.Student)
            .Include(e => e.TargetClass)
            .FirstAsync(e => e.Id == enrollmentId, cancellationToken);

        return MapEnrollmentToDto(item);
    }

    private static List<TeachingPackageAssignmentTemplateDto> DeserializeTemplates(string json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            return JsonSerializer.Deserialize<List<TeachingPackageAssignmentTemplateDto>>(json, JsonOptions) ?? [];
        }
        catch
        {
            return [];
        }
    }

    private static TeachingPackageDto MapToDto(TeachingPackage pkg) => new(
        Id: pkg.Id,
        TeacherId: pkg.TeacherId,
        TeacherName: pkg.Teacher?.DisplayName ?? pkg.Teacher?.UserName ?? "Giảng viên",
        Title: pkg.Title,
        Description: pkg.Description,
        HskLevelId: pkg.HskLevelId,
        CourseId: pkg.CourseId,
        CourseTitle: pkg.Course?.Title,
        Status: pkg.Status,
        Version: pkg.Version,
        FeeVnd: pkg.FeeVnd,
        TotalSessions: pkg.TotalSessions,
        ScheduleSummary: pkg.ScheduleSummary,
        Capacity: pkg.Capacity,
        StartDate: pkg.StartDate,
        EndDate: pkg.EndDate,
        LinkedClassId: pkg.LinkedClassId,
        LinkedClassName: pkg.LinkedClass?.Name,
        AssignmentTemplates: DeserializeTemplates(pkg.AssignmentTemplatesJson),
        CreatedAt: pkg.CreatedAt,
        UpdatedAt: pkg.UpdatedAt,
        SubmittedForApprovalAt: pkg.SubmittedForApprovalAt,
        ReviewedByAdminId: pkg.ReviewedByAdminId,
        ReviewedAt: pkg.ReviewedAt,
        RejectionReason: pkg.RejectionReason
    );

    private static TeachingPackageEnrollmentDto MapEnrollmentToDto(TeachingPackageEnrollment e) => new(
        Id: e.Id,
        PackageId: e.PackageId,
        PackageTitle: e.Package?.Title ?? string.Empty,
        FeeVnd: e.Package?.FeeVnd ?? 0m,
        TotalSessions: e.Package?.TotalSessions ?? 0,
        ScheduleSummary: e.Package?.ScheduleSummary ?? string.Empty,
        TeacherId: e.Package?.TeacherId ?? Guid.Empty,
        TeacherName: e.Package?.Teacher?.DisplayName ?? e.Package?.Teacher?.UserName ?? "Giảng viên",
        StudentId: e.StudentId,
        StudentName: e.Student?.DisplayName ?? e.Student?.UserName ?? "Học viên",
        StudentEmail: e.Student?.Email ?? string.Empty,
        TargetClassId: e.TargetClassId,
        TargetClassName: e.TargetClass?.Name,
        Status: e.Status,
        StudentNote: e.StudentNote,
        TeacherNote: e.TeacherNote,
        ReviewedAt: e.ReviewedAt,
        CreatedAt: e.CreatedAt
    );
}
