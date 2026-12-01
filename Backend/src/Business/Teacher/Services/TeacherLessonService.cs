using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class TeacherLessonService : ITeacherLessonService
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private readonly ApplicationDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;
    private readonly IAIProvider _aiProvider;
    private readonly IAIUsageLogger _aiUsageLogger;

    public TeacherLessonService(
        ApplicationDbContext dbContext,
        ICurrentUserService currentUserService,
        IAIProvider aiProvider,
        IAIUsageLogger aiUsageLogger)
    {
        _dbContext = dbContext;
        _currentUserService = currentUserService;
        _aiProvider = aiProvider;
        _aiUsageLogger = aiUsageLogger;
    }

    private (Guid UserId, bool IsAdmin) GetCurrentUserInfo()
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        return (_currentUserService.UserId.Value, _currentUserService.Roles.Contains(RoleConstants.Admin));
    }

    public async Task<PagedResponse<TeacherLessonSummaryDto>> GetLessonsAsync(
        TeacherLessonFilterDto filter,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        IQueryable<TeacherLessonPlan> query = _dbContext.TeacherLessonPlans
            .AsNoTracking()
            .Where(l => !l.IsDeleted);

        if (!isAdmin)
        {
            query = query.Where(l => l.TeacherId == userId);
        }

        if (!string.IsNullOrWhiteSpace(filter.Status) && !string.Equals(filter.Status, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            var st = filter.Status.Trim().ToUpperInvariant();
            query = query.Where(l => l.Status == st);
        }

        if (!string.IsNullOrWhiteSpace(filter.HskLevelId) && !string.Equals(filter.HskLevelId, "ALL", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(l => l.HskLevelId == filter.HskLevelId.Trim());
        }

        if (!string.IsNullOrWhiteSpace(filter.Topic))
        {
            var t = filter.Topic.Trim().ToLower();
            query = query.Where(l => l.Topic.ToLower().Contains(t));
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var s = filter.Search.Trim().ToLower();
            query = query.Where(l => l.Title.ToLower().Contains(s) || l.Topic.ToLower().Contains(s));
        }

        var totalItems = await query.CountAsync(cancellationToken);
        var page = filter.Page < 1 ? 1 : filter.Page;
        var pageSize = filter.PageSize < 1 ? 15 : (filter.PageSize > 100 ? 100 : filter.PageSize);

        var items = await query
            .OrderByDescending(l => l.UpdatedAt ?? l.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var lessonIds = items.Select(l => l.Id).ToList();

        var scheduleUsage = await _dbContext.TeachingClassSchedules
            .AsNoTracking()
            .Where(s => s.LessonPlanId.HasValue && lessonIds.Contains(s.LessonPlanId.Value))
            .GroupBy(s => s.LessonPlanId!.Value)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

        var assignmentUsage = await _dbContext.TeachingAssignments
            .AsNoTracking()
            .Where(a => a.TeacherLessonPlanId.HasValue && lessonIds.Contains(a.TeacherLessonPlanId.Value))
            .GroupBy(a => a.TeacherLessonPlanId!.Value)
            .Select(g => new { g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

        var dtos = items.Select(l => MapToSummary(l, scheduleUsage.GetValueOrDefault(l.Id, 0) + assignmentUsage.GetValueOrDefault(l.Id, 0))).ToList();
        return new PagedResponse<TeacherLessonSummaryDto>(dtos, totalItems, page, pageSize);
    }

    public async Task<TeacherLessonDetailDto> GetLessonByIdAsync(Guid lessonId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var entity = await _dbContext.TeacherLessonPlans
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == lessonId && !l.IsDeleted, cancellationToken);

        if (entity == null)
        {
            throw new KeyNotFoundException("Không tìm thấy bài giảng.");
        }

        if (!isAdmin && entity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền truy cập bài giảng này.");
        }

        var usageCount = await GetUsageCountAsync(lessonId, cancellationToken);
        return MapToDetail(entity, usageCount);
    }

    public async Task<TeacherLessonDetailDto> CreateLessonAsync(SaveTeacherLessonDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, _) = GetCurrentUserInfo();
        var status = NormalizeStatus(dto.Status);
        var sourceType = NormalizeSourceType(dto.SourceType);

        var entity = new TeacherLessonPlan
        {
            Id = Guid.NewGuid(),
            TeacherId = userId,
            Title = dto.Title.Trim(),
            HskLevelId = dto.HskLevelId.Trim(),
            Topic = dto.Topic.Trim(),
            DurationMinutes = dto.DurationMinutes,
            Status = status,
            SourceType = sourceType,
            AiPromptSummary = dto.AiPromptSummary?.Trim(),
            SectionsJson = JsonSerializer.Serialize(dto.Sections ?? new TeacherLessonSectionsDto(), JsonOpts),
            CurrentVersion = 1,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.TeacherLessonPlans.Add(entity);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return MapToDetail(entity, 0);
    }

    public async Task<TeacherLessonDetailDto> UpdateLessonAsync(Guid lessonId, SaveTeacherLessonDto dto, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();

        var entity = await _dbContext.TeacherLessonPlans
            .FirstOrDefaultAsync(l => l.Id == lessonId && !l.IsDeleted, cancellationToken);

        if (entity == null)
        {
            throw new KeyNotFoundException("Không tìm thấy bài giảng.");
        }

        if (!isAdmin && entity.TeacherId != userId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chỉnh sửa bài giảng này.");
        }

        entity.Title = dto.Title.Trim();
        entity.HskLevelId = dto.HskLevelId.Trim();
        entity.Topic = dto.Topic.Trim();
        entity.DurationMinutes = dto.DurationMinutes;
        entity.Status = NormalizeStatus(dto.Status);
        entity.SectionsJson = JsonSerializer.Serialize(dto.Sections ?? new TeacherLessonSectionsDto(), JsonOpts);
        entity.CurrentVersion += 1;
        entity.UpdatedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);

        var usageCount = await GetUsageCountAsync(lessonId, cancellationToken);
        return MapToDetail(entity, usageCount);
    }

    public async Task<TeacherLessonDetailDto> UpdateStatusAsync(Guid lessonId, string status, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var entity = await _dbContext.TeacherLessonPlans
            .FirstOrDefaultAsync(l => l.Id == lessonId && !l.IsDeleted, cancellationToken);

        if (entity == null) throw new KeyNotFoundException("Không tìm thấy bài giảng.");
        if (!isAdmin && entity.TeacherId != userId) throw new UnauthorizedAccessException("Bạn không có quyền.");

        entity.Status = NormalizeStatus(status);
        entity.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);

        return MapToDetail(entity, await GetUsageCountAsync(lessonId, cancellationToken));
    }

    public async Task<TeacherLessonDetailDto> DuplicateLessonAsync(Guid lessonId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var source = await _dbContext.TeacherLessonPlans
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == lessonId && !l.IsDeleted, cancellationToken);

        if (source == null) throw new KeyNotFoundException("Không tìm thấy bài giảng nguồn.");
        if (!isAdmin && source.TeacherId != userId) throw new UnauthorizedAccessException("Bạn không có quyền nhân bản bài giảng này.");

        var clone = new TeacherLessonPlan
        {
            Id = Guid.NewGuid(),
            TeacherId = userId,
            Title = $"{source.Title} (Bản sao)",
            HskLevelId = source.HskLevelId,
            Topic = source.Topic,
            DurationMinutes = source.DurationMinutes,
            Status = "DRAFT",
            SourceType = "DUPLICATED",
            SectionsJson = source.SectionsJson,
            CurrentVersion = 1,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.TeacherLessonPlans.Add(clone);
        await _dbContext.SaveChangesAsync(cancellationToken);
        return MapToDetail(clone, 0);
    }

    public async Task<bool> DeleteOrArchiveLessonAsync(Guid lessonId, CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var entity = await _dbContext.TeacherLessonPlans
            .FirstOrDefaultAsync(l => l.Id == lessonId && !l.IsDeleted, cancellationToken);

        if (entity == null) throw new KeyNotFoundException("Không tìm thấy bài giảng.");
        if (!isAdmin && entity.TeacherId != userId) throw new UnauthorizedAccessException("Bạn không có quyền xóa bài giảng này.");

        var usageCount = await GetUsageCountAsync(lessonId, cancellationToken);
        var hasSnapshot = await _dbContext.TeacherLessonSnapshots.AsNoTracking().AnyAsync(s => s.LessonPlanId == lessonId, cancellationToken);

        if (usageCount > 0 || hasSnapshot)
        {
            entity.Status = "ARCHIVED";
            entity.UpdatedAt = DateTime.UtcNow;
        }
        else
        {
            entity.IsDeleted = true;
            entity.UpdatedAt = DateTime.UtcNow;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<GenerateAILessonResponseDto> GenerateLessonWithAIAsync(
        GenerateAILessonRequestDto dto,
        CancellationToken cancellationToken = default)
    {
        var (userId, _) = GetCurrentUserInfo();
        await _aiUsageLogger.EnsureWithinDailyBudgetAsync(userId, cancellationToken);

        var systemPrompt = """
Bạn là chuyên gia sư phạm tiếng Trung (HSK). Hãy soạn một bài giảng chi tiết theo đúng cấu trúc JSON sau (không trả về markdown ngoài JSON):
{
  "title": "Tên bài giảng",
  "sections": {
    "objectives": "Mục tiêu bài học",
    "keyKnowledge": "Kiến thức trọng tâm",
    "vocabularies": [{"hanzi": "你好", "pinyin": "nǐ hǎo", "meaning": "xin chào", "example": "你好！"}],
    "grammarPoints": [{"pattern": "Cấu trúc", "explanation": "Giải thích", "examples": ["Ví dụ 1"]}],
    "examples": [{"zh": "Câu tiếng Trung", "pinyin": "Pinyin", "vi": "Nghĩa tiếng Việt"}],
    "teachingFlow": [{"stage": "Khởi động", "durationMinutes": 10, "teacherActivity": "GV...", "studentActivity": "HS..."}],
    "practiceActivities": [{"title": "Hoạt động", "instructions": "Hướng dẫn"}],
    "reviewQuestions": [{"question": "Câu hỏi", "answer": "Đáp án"}],
    "summary": "Tổng kết",
    "notesAndReferences": "Ghi chú & tài liệu tham khảo",
    "customSections": []
  }
}
""";

        var userPrompt = $"Chủ đề: {dto.Topic}\nTrình độ: {dto.HskLevelId}\nThời lượng: {dto.DurationMinutes} phút\nMục tiêu: {dto.Objectives ?? "Theo chuẩn HSK"}\nKiến thức cần củng cố: {dto.WeakAreasToReinforce ?? "Không"}\nĐối tượng: {dto.TargetAudience ?? "Học viên HSK"}\nYêu cầu riêng: {dto.CustomInstructions ?? "Không"}";

        AIProviderResponse? response = null;
        try
        {
            response = await _aiProvider.GenerateContentAsync(new AIProviderRequest
            {
                Feature = "teacher_lesson_generation",
                SystemInstruction = systemPrompt,
                UserPrompt = userPrompt,
                ExpectJson = true,
                Temperature = 0.4,
                MaxOutputTokens = 2400
            }, cancellationToken);

            var cleanJson = ExtractJsonObject(response.RawText);
            if (cleanJson.Length > 100_000)
            {
                await _aiUsageLogger.LogAsync(userId, "teacher_lesson_generation", response, false, "OUTPUT_TOO_LARGE", cancellationToken);
                throw new ArgumentException("Nội dung AI trả về vượt quá kích thước cho phép.");
            }

            using var doc = JsonDocument.Parse(cleanJson);
            var root = doc.RootElement;
            var title = root.TryGetProperty("title", out var tEl) && !string.IsNullOrWhiteSpace(tEl.GetString())
                ? tEl.GetString()!.Trim()
                : $"Bài giảng: {dto.Topic}";

            TeacherLessonSectionsDto? sections = null;
            if (root.TryGetProperty("sections", out var sEl))
            {
                sections = JsonSerializer.Deserialize<TeacherLessonSectionsDto>(sEl.GetRawText(), JsonOpts);
            }
            else
            {
                sections = JsonSerializer.Deserialize<TeacherLessonSectionsDto>(cleanJson, JsonOpts);
            }

            if (sections == null || (string.IsNullOrWhiteSpace(sections.Objectives) && sections.Vocabularies.Count == 0 && sections.TeachingFlow.Count == 0))
            {
                await _aiUsageLogger.LogAsync(userId, "teacher_lesson_generation", response, false, "INVALID_SCHEMA", cancellationToken);
                throw new ArgumentException("Dữ liệu AI trả về không đúng khung bài giảng.");
            }

            await _aiUsageLogger.LogAsync(userId, "teacher_lesson_generation", response, true, null, cancellationToken);

            return new GenerateAILessonResponseDto
            {
                Title = title,
                HskLevelId = dto.HskLevelId,
                Topic = dto.Topic,
                DurationMinutes = dto.DurationMinutes,
                Sections = sections,
                Provider = response.Provider,
                Model = response.Model,
                LatencyMs = response.LatencyMs
            };
        }
        catch (JsonException)
        {
            await _aiUsageLogger.LogAsync(userId, "teacher_lesson_generation", response, false, "INVALID_JSON", cancellationToken);
            throw new ArgumentException("AI Provider trả về JSON không hợp lệ. Vui lòng thử lại.");
        }
        catch (AITutorException ex)
        {
            await _aiUsageLogger.LogAsync(userId, "teacher_lesson_generation", response, false, ex.Title, cancellationToken);
            throw new InvalidOperationException(ex.Message);
        }
    }

    public async Task<RegenerateLessonSectionResponseDto> RegenerateSectionWithAIAsync(
        RegenerateLessonSectionRequestDto dto,
        CancellationToken cancellationToken = default)
    {
        var (userId, _) = GetCurrentUserInfo();
        await _aiUsageLogger.EnsureWithinDailyBudgetAsync(userId, cancellationToken);

        var prompt = $"Hãy tạo lại phần '{dto.SectionKey}' cho bài giảng tiếng Trung chủ đề '{dto.Topic}' ({dto.HskLevelId}).\nYêu cầu chỉnh sửa: {dto.Instruction ?? "Cải thiện rõ ràng và thực tế hơn"}\nNội dung hiện tại: {dto.CurrentSectionJson ?? "(trống)"}\nTrả về JSON hợp lệ có trường \"value\" chứa đúng cấu trúc của phần '{dto.SectionKey}'.";

        AIProviderResponse? response = null;
        try
        {
            response = await _aiProvider.GenerateContentAsync(new AIProviderRequest
            {
                Feature = "teacher_lesson_generation",
                SystemInstruction = "Bạn là trợ lý soạn bài giảng HSK. Trả về JSON có đúng trường \"value\".",
                UserPrompt = prompt,
                ExpectJson = true,
                Temperature = 0.4,
                MaxOutputTokens = 1200
            }, cancellationToken);

            var cleanJson = ExtractJsonObject(response.RawText);
            using var doc = JsonDocument.Parse(cleanJson);
            object? val = doc.RootElement.TryGetProperty("value", out var vEl)
                ? JsonSerializer.Deserialize<object>(vEl.GetRawText(), JsonOpts)
                : JsonSerializer.Deserialize<object>(cleanJson, JsonOpts);

            await _aiUsageLogger.LogAsync(userId, "teacher_lesson_generation", response, true, null, cancellationToken);

            return new RegenerateLessonSectionResponseDto
            {
                SectionKey = dto.SectionKey,
                Value = val,
                Provider = response.Provider,
                Model = response.Model
            };
        }
        catch (JsonException)
        {
            await _aiUsageLogger.LogAsync(userId, "teacher_lesson_generation", response, false, "INVALID_JSON", cancellationToken);
            throw new ArgumentException("AI Provider trả về JSON không hợp lệ cho phần bài giảng.");
        }
        catch (AITutorException ex)
        {
            await _aiUsageLogger.LogAsync(userId, "teacher_lesson_generation", response, false, ex.Title, cancellationToken);
            throw new InvalidOperationException(ex.Message);
        }
    }

    private async Task<int> GetUsageCountAsync(Guid lessonId, CancellationToken cancellationToken)
    {
        var sched = await _dbContext.TeachingClassSchedules.AsNoTracking().CountAsync(s => s.LessonPlanId == lessonId, cancellationToken);
        var assign = await _dbContext.TeachingAssignments.AsNoTracking().CountAsync(a => a.TeacherLessonPlanId == lessonId, cancellationToken);
        return sched + assign;
    }

    private static string NormalizeStatus(string? status)
    {
        var s = (status ?? "DRAFT").Trim().ToUpperInvariant();
        if (s != "DRAFT" && s != "READY" && s != "ARCHIVED")
        {
            throw new ArgumentException("Trạng thái bài giảng phải là DRAFT, READY hoặc ARCHIVED.");
        }
        return s;
    }

    private static string NormalizeSourceType(string? sourceType)
    {
        var s = (sourceType ?? "MANUAL").Trim().ToUpperInvariant();
        return s is "MANUAL" or "AI" or "DUPLICATED" ? s : "MANUAL";
    }

    private static string ExtractJsonObject(string raw)
    {
        var trimmed = (raw ?? string.Empty).Trim();
        if (trimmed.StartsWith("```"))
        {
            var firstNewline = trimmed.IndexOf('\n');
            if (firstNewline >= 0) trimmed = trimmed[(firstNewline + 1)..];
            if (trimmed.EndsWith("```")) trimmed = trimmed[..^3];
            trimmed = trimmed.Trim();
        }
        return trimmed;
    }

    private static TeacherLessonSummaryDto MapToSummary(TeacherLessonPlan l, int usageCount) => new()
    {
        Id = l.Id,
        Title = l.Title,
        HskLevelId = l.HskLevelId,
        Topic = l.Topic,
        DurationMinutes = l.DurationMinutes,
        Status = l.Status,
        SourceType = l.SourceType,
        CurrentVersion = l.CurrentVersion,
        UsageCount = usageCount,
        CreatedAt = l.CreatedAt,
        UpdatedAt = l.UpdatedAt
    };

    private static TeacherLessonDetailDto MapToDetail(TeacherLessonPlan l, int usageCount)
    {
        TeacherLessonSectionsDto sections;
        try
        {
            sections = JsonSerializer.Deserialize<TeacherLessonSectionsDto>(l.SectionsJson, JsonOpts) ?? new TeacherLessonSectionsDto();
        }
        catch
        {
            sections = new TeacherLessonSectionsDto();
        }

        return new TeacherLessonDetailDto
        {
            Id = l.Id,
            Title = l.Title,
            HskLevelId = l.HskLevelId,
            Topic = l.Topic,
            DurationMinutes = l.DurationMinutes,
            Status = l.Status,
            SourceType = l.SourceType,
            AiPromptSummary = l.AiPromptSummary,
            CurrentVersion = l.CurrentVersion,
            UsageCount = usageCount,
            CreatedAt = l.CreatedAt,
            UpdatedAt = l.UpdatedAt,
            Sections = sections
        };
    }
}
