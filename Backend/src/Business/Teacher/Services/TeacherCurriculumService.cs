using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class TeacherCurriculumService : ITeacherCurriculumService
{
    private readonly ApplicationDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;

    public TeacherCurriculumService(ApplicationDbContext dbContext, ICurrentUserService currentUserService)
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

    public async Task<IReadOnlyList<SystemCurriculumSummaryDto>> GetSystemCurriculaAsync(CancellationToken cancellationToken = default)
    {
        var courses = await _dbContext.Courses
            .AsNoTracking()
            .Include(c => c.Units)
            .Include(c => c.Lessons)
            .Where(c => c.Status == "PUBLISHED")
            .OrderBy(c => c.OrderIndex)
            .ToListAsync(cancellationToken);

        return courses.Select(c => new SystemCurriculumSummaryDto
        {
            Id = c.Id,
            Code = c.Code,
            Title = c.Title,
            Description = c.Description,
            HskLevel = c.HskLevel,
            UnitCount = c.Units.Count,
            LessonCount = c.Lessons.Count
        }).ToList();
    }

    public async Task<SystemCurriculumDetailDto> GetSystemCurriculumByIdAsync(Guid courseId, CancellationToken cancellationToken = default)
    {
        var course = await _dbContext.Courses
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == courseId && c.Status == "PUBLISHED", cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình hệ thống '{courseId}'.");

        var units = await _dbContext.Units
            .AsNoTracking()
            .Include(u => u.Lessons.OrderBy(l => l.LessonNumber))
            .Where(u => u.CourseId == courseId)
            .OrderBy(u => u.UnitNumber)
            .ToListAsync(cancellationToken);

        return new SystemCurriculumDetailDto
        {
            Id = course.Id,
            Code = course.Code,
            Title = course.Title,
            Description = course.Description,
            HskLevel = course.HskLevel,
            Units = units.Select(u => new ClassCurriculumUnitDto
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
            }).ToList()
        };
    }

    public async Task<TeacherCurriculumDto> CopySystemCurriculumAsync(Guid courseId, CancellationToken cancellationToken = default)
    {
        var (userId, _) = GetCurrentUserInfo();

        var course = await _dbContext.Courses
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == courseId && c.Status == "PUBLISHED", cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình hệ thống '{courseId}'.");

        var units = await _dbContext.Units
            .AsNoTracking()
            .Include(u => u.Lessons.OrderBy(l => l.LessonNumber))
            .Where(u => u.CourseId == courseId)
            .OrderBy(u => u.UnitNumber)
            .ToListAsync(cancellationToken);

        var curriculum = new TeacherCurriculum
        {
            Id = Guid.NewGuid(),
            TeacherId = userId,
            SourceSystemCourseId = course.Id,
            Title = $"{course.Title} (Bản cá nhân)",
            Description = course.Description ?? string.Empty,
            HskLevelId = $"level-hsk-{Math.Clamp(course.HskLevel, 1, 6)}",
            Version = 1,
            Status = "ACTIVE",
            CreatedAt = DateTime.UtcNow
        };

        foreach (var unit in units)
        {
            var unitTitle = string.IsNullOrWhiteSpace(unit.TitleVi) ? unit.TitleZh : $"{unit.TitleZh} - {unit.TitleVi}";
            foreach (var lesson in unit.Lessons)
            {
                curriculum.Lessons.Add(new TeacherCurriculumLesson
                {
                    Id = Guid.NewGuid(),
                    CurriculumId = curriculum.Id,
                    SourceSystemLessonId = lesson.Id,
                    UnitNumber = unit.UnitNumber,
                    UnitTitle = unitTitle,
                    LessonNumber = lesson.LessonNumber,
                    Title = lesson.TitleZh,
                    PinyinTitle = lesson.Pinyin ?? string.Empty,
                    VietnameseTitle = lesson.TitleVi,
                    ContentSummary = lesson.Summary ?? string.Empty,
                    CreatedAt = DateTime.UtcNow
                });
            }
        }

        _dbContext.TeacherCurricula.Add(curriculum);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return MapToDto(curriculum);
    }

    public async Task<IReadOnlyList<TeacherCurriculumDto>> GetMyCurriculaAsync(CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var query = _dbContext.TeacherCurricula
            .AsNoTracking()
            .Include(c => c.Lessons)
            .AsQueryable();

        if (!isAdmin)
        {
            query = query.Where(c => c.TeacherId == userId);
        }

        var list = await query.OrderByDescending(c => c.UpdatedAt ?? c.CreatedAt).ToListAsync(cancellationToken);
        return list.Select(MapToDto).ToList();
    }

    public async Task<TeacherCurriculumDto> GetMyCurriculumByIdAsync(Guid curriculumId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var curriculum = await _dbContext.TeacherCurricula
            .AsNoTracking()
            .Include(c => c.Lessons)
            .FirstOrDefaultAsync(c => c.Id == curriculumId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình cá nhân '{curriculumId}'.");

        if (!isAdmin && curriculum.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền truy cập giáo trình cá nhân này.");
        }

        return MapToDto(curriculum);
    }

    public async Task<TeacherCurriculumDto> CreatePersonalCurriculumAsync(SaveTeacherCurriculumDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, _) = GetCurrentUserInfo();
        if (string.IsNullOrWhiteSpace(dto.Title))
        {
            throw new ArgumentException("Tên giáo trình không được để trống.");
        }

        var entity = new TeacherCurriculum
        {
            Id = Guid.NewGuid(),
            TeacherId = userId,
            Title = dto.Title.Trim(),
            Description = dto.Description?.Trim() ?? string.Empty,
            HskLevelId = string.IsNullOrWhiteSpace(dto.HskLevelId) ? "level-hsk-1" : dto.HskLevelId.Trim(),
            Version = 1,
            Status = "ACTIVE",
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.TeacherCurricula.Add(entity);
        await _dbContext.SaveChangesAsync(cancellationToken);
        return MapToDto(entity);
    }

    public async Task<TeacherCurriculumDto> UpdatePersonalCurriculumAsync(Guid curriculumId, SaveTeacherCurriculumDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        if (string.IsNullOrWhiteSpace(dto.Title))
        {
            throw new ArgumentException("Tên giáo trình không được để trống.");
        }

        var entity = await _dbContext.TeacherCurricula
            .Include(c => c.Lessons)
            .FirstOrDefaultAsync(c => c.Id == curriculumId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình cá nhân '{curriculumId}'.");

        if (!isAdmin && entity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chỉnh sửa giáo trình cá nhân này.");
        }

        entity.Title = dto.Title.Trim();
        entity.Description = dto.Description?.Trim() ?? string.Empty;
        entity.HskLevelId = string.IsNullOrWhiteSpace(dto.HskLevelId) ? entity.HskLevelId : dto.HskLevelId.Trim();
        entity.Version += 1;
        entity.UpdatedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);
        return MapToDto(entity);
    }

    public async Task<TeacherCurriculumLessonDto> AddLessonAsync(Guid curriculumId, SaveTeacherCurriculumLessonDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        if (string.IsNullOrWhiteSpace(dto.Title))
        {
            throw new ArgumentException("Tên bài học không được để trống.");
        }

        var curriculum = await _dbContext.TeacherCurricula
            .FirstOrDefaultAsync(c => c.Id == curriculumId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình cá nhân '{curriculumId}'.");

        if (!isAdmin && curriculum.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chỉnh sửa giáo trình cá nhân này.");
        }

        var lesson = new TeacherCurriculumLesson
        {
            Id = Guid.NewGuid(),
            CurriculumId = curriculumId,
            UnitNumber = dto.UnitNumber,
            UnitTitle = dto.UnitTitle?.Trim() ?? $"Chương {dto.UnitNumber}",
            LessonNumber = dto.LessonNumber,
            Title = dto.Title.Trim(),
            PinyinTitle = dto.PinyinTitle?.Trim() ?? string.Empty,
            VietnameseTitle = dto.VietnameseTitle?.Trim() ?? string.Empty,
            ContentSummary = dto.ContentSummary?.Trim() ?? string.Empty,
            TeacherLessonPlanId = dto.TeacherLessonPlanId,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.TeacherCurriculumLessons.Add(lesson);
        curriculum.Version += 1;
        curriculum.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);

        return MapLessonToDto(lesson);
    }

    public async Task<TeacherCurriculumLessonDto> UpdateLessonAsync(Guid curriculumId, Guid lessonId, SaveTeacherCurriculumLessonDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        if (string.IsNullOrWhiteSpace(dto.Title))
        {
            throw new ArgumentException("Tên bài học không được để trống.");
        }

        var curriculum = await _dbContext.TeacherCurricula
            .FirstOrDefaultAsync(c => c.Id == curriculumId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình cá nhân '{curriculumId}'.");

        if (!isAdmin && curriculum.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chỉnh sửa giáo trình cá nhân này.");
        }

        var lesson = await _dbContext.TeacherCurriculumLessons
            .FirstOrDefaultAsync(l => l.Id == lessonId && l.CurriculumId == curriculumId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy bài học '{lessonId}'.");

        lesson.UnitNumber = dto.UnitNumber;
        lesson.UnitTitle = dto.UnitTitle?.Trim() ?? lesson.UnitTitle;
        lesson.LessonNumber = dto.LessonNumber;
        lesson.Title = dto.Title.Trim();
        lesson.PinyinTitle = dto.PinyinTitle?.Trim() ?? string.Empty;
        lesson.VietnameseTitle = dto.VietnameseTitle?.Trim() ?? string.Empty;
        lesson.ContentSummary = dto.ContentSummary?.Trim() ?? string.Empty;
        lesson.TeacherLessonPlanId = dto.TeacherLessonPlanId;
        lesson.UpdatedAt = DateTime.UtcNow;

        curriculum.Version += 1;
        curriculum.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);

        return MapLessonToDto(lesson);
    }

    public async Task<bool> DeleteLessonAsync(Guid curriculumId, Guid lessonId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var curriculum = await _dbContext.TeacherCurricula
            .FirstOrDefaultAsync(c => c.Id == curriculumId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình cá nhân '{curriculumId}'.");

        if (!isAdmin && curriculum.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chỉnh sửa giáo trình cá nhân này.");
        }

        var lesson = await _dbContext.TeacherCurriculumLessons
            .FirstOrDefaultAsync(l => l.Id == lessonId && l.CurriculumId == curriculumId, cancellationToken)
            ?? throw new KeyNotFoundException($"Không tìm thấy bài học '{lessonId}'.");

        _dbContext.TeacherCurriculumLessons.Remove(lesson);
        curriculum.Version += 1;
        curriculum.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    private static TeacherCurriculumDto MapToDto(TeacherCurriculum c) => new()
    {
        Id = c.Id,
        TeacherId = c.TeacherId,
        SourceSystemCourseId = c.SourceSystemCourseId,
        Title = c.Title,
        Description = c.Description,
        HskLevelId = c.HskLevelId,
        Version = c.Version,
        Status = c.Status,
        CreatedAt = c.CreatedAt,
        UpdatedAt = c.UpdatedAt,
        Lessons = c.Lessons.OrderBy(l => l.UnitNumber).ThenBy(l => l.LessonNumber).Select(MapLessonToDto).ToList()
    };

    private static TeacherCurriculumLessonDto MapLessonToDto(TeacherCurriculumLesson l) => new()
    {
        Id = l.Id,
        CurriculumId = l.CurriculumId,
        SourceSystemLessonId = l.SourceSystemLessonId,
        UnitNumber = l.UnitNumber,
        UnitTitle = l.UnitTitle,
        LessonNumber = l.LessonNumber,
        Title = l.Title,
        PinyinTitle = l.PinyinTitle,
        VietnameseTitle = l.VietnameseTitle,
        ContentSummary = l.ContentSummary,
        TeacherLessonPlanId = l.TeacherLessonPlanId
    };
}
