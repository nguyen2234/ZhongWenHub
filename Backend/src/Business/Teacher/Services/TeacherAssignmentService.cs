using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class TeacherAssignmentService : ITeacherAssignmentService
{
    private readonly ApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly ILogger<TeacherAssignmentService> _logger;
    private readonly INotificationService? _notificationService;
    private readonly IAIProvider? _aiProvider;
    private readonly IAIUsageLogger? _aiUsageLogger;

    public TeacherAssignmentService(
        ApplicationDbContext context,
        ICurrentUserService currentUserService,
        ILogger<TeacherAssignmentService> logger,
        INotificationService? notificationService = null,
        IAIProvider? aiProvider = null,
        IAIUsageLogger? aiUsageLogger = null)
    {
        _context = context;
        _currentUserService = currentUserService;
        _logger = logger;
        _notificationService = notificationService;
        _aiProvider = aiProvider;
        _aiUsageLogger = aiUsageLogger;
    }

    private Guid GetCurrentUserIdOrThrow()
    {
        var id = _currentUserService.UserId;
        if (!id.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }
        return id.Value;
    }

    private async Task<TeachingAssignment> GetAuthorizedAssignmentAsync(Guid assignmentId, CancellationToken cancellationToken)
    {
        var currentUserId = GetCurrentUserIdOrThrow();
        var assignment = await _context.TeachingAssignments
            .Include(a => a.Questions)
            .Include(a => a.Targets)
                .ThenInclude(t => t.TeachingClass)
            .Include(a => a.Targets)
                .ThenInclude(t => t.Student)
            .Include(a => a.Lesson)
            .FirstOrDefaultAsync(a => a.Id == assignmentId, cancellationToken);

        if (assignment == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy bài tập với mã {assignmentId}");
        }

        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);
        if (!isAdmin && assignment.TeacherId != currentUserId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền quản lý bài tập này.");
        }

        return assignment;
    }

    public async Task<PagedResponse<AssignmentSummaryDto>> GetAssignmentsAsync(
        AssignmentFilterDto filter,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = GetCurrentUserIdOrThrow();
        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);

        var query = _context.TeachingAssignments
            .Include(a => a.Questions)
            .Include(a => a.Targets)
                .ThenInclude(t => t.TeachingClass)
            .Include(a => a.Targets)
                .ThenInclude(t => t.Student)
            .Include(a => a.Submissions)
            .Include(a => a.Lesson)
            .AsNoTracking();

        if (!isAdmin)
        {
            query = query.Where(a => a.TeacherId == currentUserId);
        }

        if (filter.ClassId.HasValue)
        {
            query = query.Where(a => a.Targets.Any(t => t.ClassId == filter.ClassId.Value));
        }

        if (!string.IsNullOrWhiteSpace(filter.Status))
        {
            var statusUpper = filter.Status.Trim().ToUpperInvariant();
            query = query.Where(a => a.Status == statusUpper);
        }
        else
        {
            query = query.Where(a => a.Status != "ARCHIVED");
        }

        if (!string.IsNullOrWhiteSpace(filter.HskLevelId))
        {
            query = query.Where(a => a.HskLevelId == filter.HskLevelId.Trim());
        }

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            var search = filter.Search.Trim().ToLower();
            query = query.Where(a => a.Title.ToLower().Contains(search) || a.Description.ToLower().Contains(search));
        }

        var totalItems = await query.CountAsync(cancellationToken);
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 100);

        var assignments = await query
            .OrderByDescending(a => a.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var summaries = assignments.Select(MapToSummaryDto).ToList();

        return new PagedResponse<AssignmentSummaryDto>(summaries, totalItems, page, pageSize);
    }

    public async Task<AssignmentDetailDto> GetAssignmentByIdAsync(Guid assignmentId, CancellationToken cancellationToken = default)
    {
        var assignment = await GetAuthorizedAssignmentAsync(assignmentId, cancellationToken);
        return MapToDetailDto(assignment);
    }

    private static void ValidateStructuredQuestion(CreateAssignmentQuestionDto question)
    {
        var type = question.QuestionType?.Trim().ToUpperInvariant();
        if (type is not ("SENTENCE_ORDER" or "MATCHING")) return;
        var optionsJson = JsonSerializer.Serialize(question.Options);
        if (!AssignmentStructuredQuestions.IsValid(type, question.CorrectAnswer, optionsJson))
            throw new ArgumentException("Câu sắp xếp hoặc ghép nối thiếu dữ liệu hoặc đáp án hợp lệ.");
    }

    public async Task<AssignmentDetailDto> CreateAssignmentAsync(CreateAssignmentDto dto, CancellationToken cancellationToken = default)
    {
        var currentUserId = GetCurrentUserIdOrThrow();
        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);

        if (string.IsNullOrWhiteSpace(dto.Title))
        {
            throw new ArgumentException("Tiêu đề bài tập không được để trống.", nameof(dto.Title));
        }

        if (dto.TeacherLessonPlanId.HasValue)
        {
            await EnsureLessonPlanAccessAsync(dto.TeacherLessonPlanId.Value, currentUserId, isAdmin, cancellationToken);
        }

        var assignment = new TeachingAssignment
        {
            TeacherId = currentUserId,
            Title = dto.Title.Trim(),
            Description = dto.Description?.Trim() ?? string.Empty,
            HskLevelId = string.IsNullOrWhiteSpace(dto.HskLevelId) ? "level-hsk-1" : dto.HskLevelId.Trim(),
            LessonId = dto.LessonId,
            TeacherLessonPlanId = dto.TeacherLessonPlanId,
            CreationMode = string.IsNullOrWhiteSpace(dto.CreationMode) ? "MANUAL" : dto.CreationMode.Trim().ToUpperInvariant(),
            Status = "DRAFT",
            TimeLimitMinutes = Math.Max(0, dto.TimeLimitMinutes),
            MaxAttempts = Math.Max(1, dto.MaxAttempts),
            RetakePolicy = string.IsNullOrWhiteSpace(dto.RetakePolicy) ? "HIGHEST_SCORE" : dto.RetakePolicy.ToUpperInvariant(),
            PassingPoints = Math.Max(0, dto.PassingPoints),
            AllowLateSubmission = dto.AllowLateSubmission,
            LatePenaltyPercent = Math.Clamp(dto.LatePenaltyPercent, 0, 100),
            ShuffleQuestions = dto.ShuffleQuestions,
            ShowCorrectAnswers = dto.ShowCorrectAnswers,
        };

        var builtTargets = await BuildAndValidateTargetsAsync(
            assignment.Id,
            dto.ClassIds,
            dto.IndividualTargets,
            dto.DueDate,
            currentUserId,
            isAdmin,
            cancellationToken);

        // Add questions
        if (dto.Questions != null && dto.Questions.Count > 0)
        {
            int order = 0;
            foreach (var q in dto.Questions)
            {
                ValidateStructuredQuestion(q);
                assignment.Questions.Add(new AssignmentQuestion
                {
                    QuestionBankItemId = q.QuestionBankItemId,
                    Prompt = q.Prompt?.Trim() ?? string.Empty,
                    QuestionType = string.IsNullOrWhiteSpace(q.QuestionType) ? "SINGLE_CHOICE" : q.QuestionType.ToUpperInvariant(),
                    OptionsJson = q.Options != null ? JsonSerializer.Serialize(q.Options) : null,
                    CorrectAnswer = q.CorrectAnswer?.Trim() ?? string.Empty,
                    Explanation = q.Explanation?.Trim(),
                    Points = q.Points > 0 ? q.Points : 10.0,
                    OrderIndex = order++,
                });
            }
        }

        // Add targets
        foreach (var target in builtTargets)
        {
            assignment.Targets.Add(target);
        }

        _context.TeachingAssignments.Add(assignment);
        await _context.SaveChangesAsync(cancellationToken);

        return await GetAssignmentByIdAsync(assignment.Id, cancellationToken);
    }

    public async Task<AssignmentDetailDto> UpdateAssignmentAsync(
        Guid assignmentId,
        UpdateAssignmentDto dto,
        CancellationToken cancellationToken = default)
    {
        var assignment = await GetAuthorizedAssignmentAsync(assignmentId, cancellationToken);
        var currentUserId = GetCurrentUserIdOrThrow();
        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);

        // Check if assignment already has submissions or frozen snapshot
        var hasSubmissions = await _context.StudentAssignmentSubmissions
            .AnyAsync(s => s.AssignmentId == assignmentId, cancellationToken);
        var isFrozen = assignment.SnapshotFrozenAt.HasValue || assignment.Status != "DRAFT";

        assignment.Title = dto.Title.Trim();
        assignment.Description = dto.Description?.Trim() ?? string.Empty;

        if (!isFrozen)
        {
            if (dto.TeacherLessonPlanId.HasValue)
            {
                await EnsureLessonPlanAccessAsync(dto.TeacherLessonPlanId.Value, currentUserId, isAdmin, cancellationToken);
            }

            assignment.HskLevelId = string.IsNullOrWhiteSpace(dto.HskLevelId) ? "level-hsk-1" : dto.HskLevelId.Trim();
            assignment.LessonId = dto.LessonId;
            assignment.TeacherLessonPlanId = dto.TeacherLessonPlanId;
            assignment.TimeLimitMinutes = Math.Max(0, dto.TimeLimitMinutes);
            assignment.MaxAttempts = Math.Max(1, dto.MaxAttempts);
            assignment.RetakePolicy = string.IsNullOrWhiteSpace(dto.RetakePolicy) ? "HIGHEST_SCORE" : dto.RetakePolicy.ToUpperInvariant();
            assignment.PassingPoints = Math.Max(0, dto.PassingPoints);
            assignment.AllowLateSubmission = dto.AllowLateSubmission;
            assignment.LatePenaltyPercent = Math.Clamp(dto.LatePenaltyPercent, 0, 100);
            assignment.ShuffleQuestions = dto.ShuffleQuestions;
            assignment.ShowCorrectAnswers = dto.ShowCorrectAnswers;
        }

        // Draft associations are reconciled in place so unchanged rows retain their
        // identities and newly constructed GUID-keyed rows are tracked as Added.
        if (!hasSubmissions && !isFrozen)
        {
            var unmatchedQuestions = assignment.Questions.ToList();
            var order = 0;
            foreach (var q in dto.Questions ?? new List<CreateAssignmentQuestionDto>())
            {
                ValidateStructuredQuestion(q);
                var question = q.QuestionBankItemId.HasValue
                    ? unmatchedQuestions.FirstOrDefault(existing => existing.QuestionBankItemId == q.QuestionBankItemId)
                    : unmatchedQuestions.FirstOrDefault(existing => !existing.QuestionBankItemId.HasValue && existing.OrderIndex == order);

                if (question != null)
                {
                    unmatchedQuestions.Remove(question);
                    question.Prompt = q.Prompt?.Trim() ?? string.Empty;
                    question.QuestionType = string.IsNullOrWhiteSpace(q.QuestionType) ? "SINGLE_CHOICE" : q.QuestionType.ToUpperInvariant();
                    question.OptionsJson = q.Options != null ? JsonSerializer.Serialize(q.Options) : null;
                    question.CorrectAnswer = q.CorrectAnswer?.Trim() ?? string.Empty;
                    question.Explanation = q.Explanation?.Trim();
                    question.Points = q.Points > 0 ? q.Points : 10.0;
                    question.OrderIndex = order++;
                    continue;
                }

                var addedQuestion = new AssignmentQuestion
                {
                    AssignmentId = assignment.Id,
                    QuestionBankItemId = q.QuestionBankItemId,
                    Prompt = q.Prompt?.Trim() ?? string.Empty,
                    QuestionType = string.IsNullOrWhiteSpace(q.QuestionType) ? "SINGLE_CHOICE" : q.QuestionType.ToUpperInvariant(),
                    OptionsJson = q.Options != null ? JsonSerializer.Serialize(q.Options) : null,
                    CorrectAnswer = q.CorrectAnswer?.Trim() ?? string.Empty,
                    Explanation = q.Explanation?.Trim(),
                    Points = q.Points > 0 ? q.Points : 10.0,
                    OrderIndex = order++,
                };
                assignment.Questions.Add(addedQuestion);
                _context.AssignmentQuestions.Add(addedQuestion);
            }

            foreach (var removedQuestion in unmatchedQuestions)
            {
                assignment.Questions.Remove(removedQuestion);
                _context.AssignmentQuestions.Remove(removedQuestion);
            }

            var unmatchedTargets = assignment.Targets.ToList();
            var builtTargets = await BuildAndValidateTargetsAsync(
                assignment.Id,
                dto.ClassIds,
                dto.IndividualTargets,
                dto.DueDate,
                currentUserId,
                isAdmin,
                cancellationToken);

            foreach (var target in builtTargets)
            {
                var existingTarget = unmatchedTargets.FirstOrDefault(existing =>
                    existing.ClassId == target.ClassId && existing.StudentId == target.StudentId);
                if (existingTarget != null)
                {
                    unmatchedTargets.Remove(existingTarget);
                    existingTarget.DueDate = target.DueDate;
                    continue;
                }

                assignment.Targets.Add(target);
                _context.AssignmentTargets.Add(target);
            }

            foreach (var removedTarget in unmatchedTargets)
            {
                assignment.Targets.Remove(removedTarget);
                _context.AssignmentTargets.Remove(removedTarget);
            }
        }
        else
        {
            // If has submissions, update due date for existing targets only
            if (dto.DueDate.HasValue)
            {
                foreach (var t in assignment.Targets)
                {
                    t.DueDate = dto.DueDate;
                }
            }
        }

        await _context.SaveChangesAsync(cancellationToken);
        return await GetAssignmentByIdAsync(assignment.Id, cancellationToken);
    }

    public async Task<bool> DeleteAssignmentAsync(Guid assignmentId, CancellationToken cancellationToken = default)
    {
        var assignment = await GetAuthorizedAssignmentAsync(assignmentId, cancellationToken);

        var hasSubmissions = await _context.StudentAssignmentSubmissions
            .AnyAsync(s => s.AssignmentId == assignmentId, cancellationToken);

        if (hasSubmissions || assignment.Status == "PUBLISHED" || assignment.PublishedAt.HasValue)
        {
            // Safe archive
            assignment.Status = "ARCHIVED";
        }
        else
        {
            _context.TeachingAssignments.Remove(assignment);
        }

        await _context.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<AssignmentDetailDto> PublishAssignmentAsync(Guid assignmentId, CancellationToken cancellationToken = default)
    {
        var assignment = await GetAuthorizedAssignmentAsync(assignmentId, cancellationToken);

        // Idempotent publish: already published -> return without re-notifying or mutating PublishedAt
        if (assignment.Status == "PUBLISHED")
        {
            return await GetAssignmentByIdAsync(assignment.Id, cancellationToken);
        }

        if (assignment.Status == "CLOSED" || assignment.Status == "ARCHIVED")
        {
            throw new InvalidOperationException("Không thể xuất bản lại bài tập đã đóng hoặc đã lưu trữ.");
        }

        if (assignment.Questions.Count == 0)
        {
            throw new InvalidOperationException("Bài tập phải có ít nhất 1 câu hỏi trước khi xuất bản.");
        }

        if (assignment.Targets.Count == 0)
        {
            throw new InvalidOperationException("Bài tập phải được giao cho ít nhất 1 lớp học trước khi xuất bản.");
        }

        // Freeze immutable TeacherLessonSnapshot if linked to a TeacherLessonPlan
        if (assignment.TeacherLessonPlanId.HasValue && !assignment.TeacherLessonSnapshotId.HasValue)
        {
            var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);
            var lesson = await _context.TeacherLessonPlans
                .AsNoTracking()
                .FirstOrDefaultAsync(l => l.Id == assignment.TeacherLessonPlanId.Value && !l.IsDeleted, cancellationToken);

            if (lesson != null)
            {
                if (!isAdmin && lesson.TeacherId != assignment.TeacherId)
                {
                    throw new UnauthorizedAccessException("Bạn không có quyền sử dụng giáo án này cho bài tập.");
                }
                var snapshot = new TeacherLessonSnapshot
                {
                    Id = Guid.NewGuid(),
                    LessonPlanId = lesson.Id,
                    Version = lesson.CurrentVersion,
                    Title = lesson.Title,
                    HskLevelId = lesson.HskLevelId,
                    Topic = lesson.Topic,
                    DurationMinutes = lesson.DurationMinutes,
                    SectionsJson = lesson.SectionsJson,
                    CreatedByTeacherId = assignment.TeacherId,
                    CreatedAt = DateTime.UtcNow
                };
                _context.TeacherLessonSnapshots.Add(snapshot);
                assignment.TeacherLessonSnapshotId = snapshot.Id;
            }
        }

        assignment.Status = "PUBLISHED";
        assignment.PublishedAt = DateTime.UtcNow;
        assignment.SnapshotFrozenAt = DateTime.UtcNow;

        await _context.SaveChangesAsync(cancellationToken);

        if (_notificationService != null)
        {
            var classIds = assignment.Targets.Select(t => t.ClassId).Distinct().ToList();
            var studentIds = await _context.TeachingClassMembers
                .AsNoTracking()
                .Where(m => classIds.Contains(m.ClassId) && m.Status == "ACTIVE")
                .Select(m => m.StudentId)
                .Distinct()
                .ToListAsync(cancellationToken);

            foreach (var sid in studentIds)
            {
                await _notificationService.CreateNotificationAsync(
                    sid,
                    "Bài tập mới được giao",
                    $"Giảng viên vừa giao bài tập \"{assignment.Title}\".",
                    "INFO",
                    "/homework",
                    cancellationToken);
            }
        }

        return await GetAssignmentByIdAsync(assignment.Id, cancellationToken);
    }

    public async Task<AssignmentDetailDto> CloseAssignmentAsync(Guid assignmentId, CancellationToken cancellationToken = default)
    {
        var assignment = await GetAuthorizedAssignmentAsync(assignmentId, cancellationToken);

        assignment.Status = "CLOSED";
        assignment.ClosedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync(cancellationToken);
        return await GetAssignmentByIdAsync(assignment.Id, cancellationToken);
    }

    public async Task<AssignmentDetailDto> DuplicateAssignmentAsync(Guid assignmentId, CancellationToken cancellationToken = default)
    {
        var source = await GetAuthorizedAssignmentAsync(assignmentId, cancellationToken);
        var currentUserId = GetCurrentUserIdOrThrow();

        var clone = new TeachingAssignment
        {
            Id = Guid.NewGuid(),
            TeacherId = currentUserId,
            Title = $"{source.Title} (Bản sao)",
            Description = source.Description,
            HskLevelId = source.HskLevelId,
            LessonId = source.LessonId,
            TeacherLessonPlanId = source.TeacherLessonPlanId,
            CreationMode = "DUPLICATE",
            SourceAssignmentId = source.Id,
            Status = "DRAFT",
            TimeLimitMinutes = source.TimeLimitMinutes,
            MaxAttempts = source.MaxAttempts,
            RetakePolicy = source.RetakePolicy,
            PassingPoints = source.PassingPoints,
            AllowLateSubmission = source.AllowLateSubmission,
            LatePenaltyPercent = source.LatePenaltyPercent,
            ShuffleQuestions = source.ShuffleQuestions,
            ShowCorrectAnswers = source.ShowCorrectAnswers,
            CreatedAt = DateTime.UtcNow
        };

        foreach (var q in source.Questions.OrderBy(x => x.OrderIndex))
        {
            clone.Questions.Add(new AssignmentQuestion
            {
                Id = Guid.NewGuid(),
                AssignmentId = clone.Id,
                QuestionBankItemId = q.QuestionBankItemId,
                Prompt = q.Prompt,
                QuestionType = q.QuestionType,
                OptionsJson = q.OptionsJson,
                CorrectAnswer = q.CorrectAnswer,
                Explanation = q.Explanation,
                Points = q.Points,
                OrderIndex = q.OrderIndex
            });
        }

        _context.TeachingAssignments.Add(clone);
        await _context.SaveChangesAsync(cancellationToken);
        return await GetAssignmentByIdAsync(clone.Id, cancellationToken);
    }

    public async Task<GenerateAssignmentQuestionsResponseDto> GenerateQuestionsFromLessonAsync(
        GenerateAssignmentFromLessonDto dto,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = GetCurrentUserIdOrThrow();
        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);

        var lesson = await _context.TeacherLessonPlans
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == dto.LessonPlanId && !l.IsDeleted, cancellationToken);

        if (lesson == null)
        {
            throw new KeyNotFoundException("Không tìm thấy bài giảng nguồn.");
        }

        if (!isAdmin && lesson.TeacherId != currentUserId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền sử dụng bài giảng này.");
        }

        if (_aiProvider == null || _aiUsageLogger == null)
        {
            throw new InvalidOperationException("AI Provider chưa được cấu hình trên hệ thống.");
        }

        await _aiUsageLogger.EnsureWithinDailyBudgetAsync(currentUserId, cancellationToken);

        var allowedTypes = new[] { "SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "FILL_BLANK", "ESSAY" };
        var requestedTypes = dto.QuestionTypes?.Where(t => allowedTypes.Contains(t.Trim().ToUpperInvariant())).ToList();
        if (requestedTypes == null || requestedTypes.Count == 0)
        {
            requestedTypes = new List<string> { "SINGLE_CHOICE", "FILL_BLANK" };
        }

        var systemPrompt = """
Bạn là chuyên gia ra đề tiếng Trung HSK. Hãy tạo các câu hỏi bám sát nội dung bài giảng được cung cấp.
Trả về JSON hợp lệ theo đúng cấu trúc sau (không trả về markdown):
{
  "questions": [
    {
      "prompt": "Nội dung câu hỏi",
      "questionType": "SINGLE_CHOICE",
      "options": ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"],
      "correctAnswer": "Đáp án A",
      "explanation": "Giải thích ngắn gọn",
      "points": 10
    }
  ]
}
Chỉ dùng questionType trong: SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE, FILL_BLANK, ESSAY.
""";

        var userPrompt = $"Bài giảng: {lesson.Title} ({lesson.HskLevelId}, chủ đề: {lesson.Topic})\nSố câu hỏi: {dto.QuestionCount}\nDạng câu hỏi: {string.Join(", ", requestedTypes)}\nĐộ khó: {dto.Difficulty}\nCác phần ưu tiên: {(dto.Sections != null && dto.Sections.Count > 0 ? string.Join(", ", dto.Sections) : "Toàn bài")}\nYêu cầu riêng: {dto.CustomInstructions ?? "Không"}\nNội dung bài giảng JSON:\n{lesson.SectionsJson}";

        AIProviderResponse? response = null;
        try
        {
            response = await _aiProvider.GenerateContentAsync(new AIProviderRequest
            {
                Feature = "teacher_assignment_generation",
                SystemInstruction = systemPrompt,
                UserPrompt = userPrompt,
                ExpectJson = true,
                Temperature = 0.4,
                MaxOutputTokens = 2400
            }, cancellationToken);

            var cleanJson = response.RawText.Trim();
            if (cleanJson.StartsWith("```"))
            {
                var nl = cleanJson.IndexOf('\n');
                if (nl >= 0) cleanJson = cleanJson[(nl + 1)..];
                if (cleanJson.EndsWith("```")) cleanJson = cleanJson[..^3];
                cleanJson = cleanJson.Trim();
            }

            using var doc = JsonDocument.Parse(cleanJson);
            if (!doc.RootElement.TryGetProperty("questions", out var qArr) || qArr.ValueKind != JsonValueKind.Array)
            {
                await _aiUsageLogger.LogAsync(currentUserId, "teacher_assignment_generation", response, false, "INVALID_SCHEMA", cancellationToken);
                throw new ArgumentException("AI Provider trả về thiếu danh sách câu hỏi.");
            }

            var questions = new List<CreateAssignmentQuestionDto>();
            int idx = 0;
            foreach (var item in qArr.EnumerateArray())
            {
                var prompt = item.TryGetProperty("prompt", out var pEl) ? pEl.GetString()?.Trim() : null;
                var qType = item.TryGetProperty("questionType", out var tEl) ? tEl.GetString()?.Trim().ToUpperInvariant() : "SINGLE_CHOICE";
                if (string.IsNullOrWhiteSpace(prompt)) continue;
                if (string.IsNullOrWhiteSpace(qType) || !allowedTypes.Contains(qType)) qType = "SINGLE_CHOICE";

                List<string>? options = null;
                if (item.TryGetProperty("options", out var oEl) && oEl.ValueKind == JsonValueKind.Array)
                {
                    options = oEl.EnumerateArray().Select(x => x.GetString() ?? string.Empty).Where(x => !string.IsNullOrWhiteSpace(x)).ToList();
                }

                var correct = item.TryGetProperty("correctAnswer", out var cEl) ? cEl.GetString()?.Trim() ?? string.Empty : string.Empty;
                var expl = item.TryGetProperty("explanation", out var eEl) ? eEl.GetString()?.Trim() : null;
                var pts = item.TryGetProperty("points", out var ptEl) && ptEl.TryGetDouble(out var pVal) && pVal > 0 ? pVal : 10.0;

                questions.Add(new CreateAssignmentQuestionDto
                {
                    Prompt = prompt,
                    QuestionType = qType,
                    Options = options,
                    CorrectAnswer = correct,
                    Explanation = expl,
                    Points = pts,
                    OrderIndex = idx++
                });
            }

            if (questions.Count == 0)
            {
                await _aiUsageLogger.LogAsync(currentUserId, "teacher_assignment_generation", response, false, "EMPTY_QUESTIONS", cancellationToken);
                throw new ArgumentException("Không trích xuất được câu hỏi hợp lệ từ AI Provider.");
            }

            await _aiUsageLogger.LogAsync(currentUserId, "teacher_assignment_generation", response, true, null, cancellationToken);

            return new GenerateAssignmentQuestionsResponseDto
            {
                LessonPlanId = lesson.Id,
                LessonTitle = lesson.Title,
                Questions = questions,
                Provider = response.Provider,
                Model = response.Model
            };
        }
        catch (JsonException)
        {
            await _aiUsageLogger.LogAsync(currentUserId, "teacher_assignment_generation", response, false, "INVALID_JSON", cancellationToken);
            throw new ArgumentException("AI Provider trả về JSON không hợp lệ.");
        }
        catch (AITutorException ex)
        {
            await _aiUsageLogger.LogAsync(currentUserId, "teacher_assignment_generation", response, false, ex.Title, cancellationToken);
            throw new InvalidOperationException(ex.Message);
        }
    }

    public async Task<IReadOnlyList<TeacherSubmissionItemDto>> GetSubmissionsAsync(
        Guid assignmentId,
        string? status = null,
        CancellationToken cancellationToken = default)
    {
        await GetAuthorizedAssignmentAsync(assignmentId, cancellationToken);

        var query = _context.StudentAssignmentSubmissions
            .Include(s => s.Student)
            .Include(s => s.TeachingClass)
            .Include(s => s.Assignment)
            .Where(s => s.AssignmentId == assignmentId);

        if (!string.IsNullOrWhiteSpace(status))
        {
            var stUpper = status.Trim().ToUpperInvariant();
            query = query.Where(s => s.Status == stUpper);
        }

        var submissions = await query
            .OrderByDescending(s => s.SubmittedAt ?? s.StartedAt)
            .Select(s => new TeacherSubmissionItemDto
            {
                Id = s.Id,
                AssignmentId = s.AssignmentId,
                AssignmentTitle = s.Assignment.Title,
                StudentId = s.StudentId,
                StudentName = s.Student.DisplayName,
                StudentEmail = s.Student.Email ?? string.Empty,
                StudentAvatarUrl = s.Student.AvatarUrl,
                ClassId = s.ClassId,
                ClassName = s.TeachingClass.Name,
                AttemptNumber = s.AttemptNumber,
                StartedAt = s.StartedAt,
                SubmittedAt = s.SubmittedAt,
                Status = s.Status,
                Score = s.Score,
                MaxScore = s.MaxScore,
                IsPassed = s.IsPassed,
                TimeSpentSeconds = s.TimeSpentSeconds,
                FeedbackNote = s.FeedbackNote,
                GradedAt = s.GradedAt,
            })
            .ToListAsync(cancellationToken);

        return submissions;
    }

    public async Task<TeacherSubmissionDetailDto> GetSubmissionDetailAsync(
        Guid submissionId,
        CancellationToken cancellationToken = default)
    {
        var submission = await _context.StudentAssignmentSubmissions
            .Include(s => s.Student)
            .Include(s => s.TeachingClass)
            .Include(s => s.Assignment)
                .ThenInclude(a => a.Questions)
            .FirstOrDefaultAsync(s => s.Id == submissionId, cancellationToken);

        if (submission == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy bài nộp với mã {submissionId}");
        }

        // Authorize teacher ownership
        var currentUserId = GetCurrentUserIdOrThrow();
        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);
        if (!isAdmin && submission.Assignment.TeacherId != currentUserId && submission.TeachingClass.TeacherId != currentUserId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem bài nộp này.");
        }

        // Parse student answers
        List<StudentAnswerItemDto> answers = new();
        try
        {
            answers = JsonSerializer.Deserialize<List<StudentAnswerItemDto>>(submission.StudentAnswersJson) ?? new();
        }
        catch
        {
            // fallback
        }

        var answerMap = answers.ToDictionary(a => a.QuestionId, a => a);
        var savedQuestionGrades = new Dictionary<Guid, QuestionGradeInputDto>();
        if (!string.IsNullOrWhiteSpace(submission.QuestionGradesJson))
        {
            try
            {
                var parsedGrades = JsonSerializer.Deserialize<List<QuestionGradeInputDto>>(submission.QuestionGradesJson);
                if (parsedGrades != null)
                {
                    foreach (var qg in parsedGrades)
                    {
                        savedQuestionGrades[qg.QuestionId] = qg;
                    }
                }
            }
            catch
            {
                // fallback to auto-graded points
            }
        }

        var reviewList = new List<QuestionReviewItemDto>();

        foreach (var q in submission.Assignment.Questions.OrderBy(q => q.OrderIndex))
        {
            answerMap.TryGetValue(q.Id, out var ans);
            var studentAns = ans?.SelectedOption ?? ans?.TextAnswer;
            var isCorrect = AssignmentAnswerEvaluator.IsCorrect(q.QuestionType, q.CorrectAnswer, q.OptionsJson, studentAns);

            List<string>? opts = null;
            if (!string.IsNullOrWhiteSpace(q.OptionsJson))
            {
                try { opts = JsonSerializer.Deserialize<List<string>>(q.OptionsJson); } catch { }
            }
            var reviewCorrectAnswer = q.CorrectAnswer;
            if (q.QuestionType.Equals("TRUE_FALSE", StringComparison.OrdinalIgnoreCase))
            {
                var valid = AssignmentAnswerEvaluator.TryTrueFalseChoices(q.CorrectAnswer, q.OptionsJson, out var choices, out var letter);
                opts = valid ? choices : [];
                if (valid) reviewCorrectAnswer = letter;
            }

            var pointsEarned = savedQuestionGrades.TryGetValue(q.Id, out var savedGrade)
                ? savedGrade.PointsEarned
                : (isCorrect ? q.Points : 0);

            reviewList.Add(new QuestionReviewItemDto
            {
                QuestionId = q.Id,
                Prompt = q.Prompt,
                QuestionType = q.QuestionType,
                Options = opts,
                StudentAnswer = studentAns,
                CorrectAnswer = reviewCorrectAnswer,
                Explanation = q.Explanation,
                PointsEarned = pointsEarned,
                MaxPoints = q.Points,
                IsCorrect = isCorrect,
            });
        }

        return new TeacherSubmissionDetailDto
        {
            Id = submission.Id,
            AssignmentId = submission.AssignmentId,
            AssignmentTitle = submission.Assignment.Title,
            StudentId = submission.StudentId,
            StudentName = submission.Student.DisplayName,
            StudentEmail = submission.Student.Email ?? string.Empty,
            StudentAvatarUrl = submission.Student.AvatarUrl,
            ClassId = submission.ClassId,
            ClassName = submission.TeachingClass.Name,
            AttemptNumber = submission.AttemptNumber,
            StartedAt = submission.StartedAt,
            SubmittedAt = submission.SubmittedAt,
            Status = submission.Status,
            Score = submission.Score,
            MaxScore = submission.MaxScore,
            IsPassed = submission.IsPassed,
            TimeSpentSeconds = submission.TimeSpentSeconds,
            FeedbackNote = submission.FeedbackNote,
            GradedAt = submission.GradedAt,
            IsResultPublished = submission.IsResultPublished,
            PublishedAt = submission.PublishedAt,
            RetakeRequested = submission.RetakeRequested,
            Answers = reviewList,
        };
    }

    public async Task<TeacherSubmissionDetailDto> GradeSubmissionAsync(
        Guid submissionId,
        GradeSubmissionDto dto,
        CancellationToken cancellationToken = default)
    {
        var submission = await _context.StudentAssignmentSubmissions
            .Include(s => s.Assignment)
                .ThenInclude(a => a.Questions)
            .Include(s => s.TeachingClass)
            .FirstOrDefaultAsync(s => s.Id == submissionId, cancellationToken);

        if (submission == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy bài nộp với mã {submissionId}");
        }

        var currentUserId = GetCurrentUserIdOrThrow();
        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);
        if (!isAdmin && submission.Assignment.TeacherId != currentUserId && submission.TeachingClass.TeacherId != currentUserId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền chấm bài nộp này.");
        }

        if (dto.QuestionGrades != null && dto.QuestionGrades.Count > 0)
        {
            submission.QuestionGradesJson = JsonSerializer.Serialize(dto.QuestionGrades);
            if (!dto.CustomScore.HasValue)
            {
                var totalQuestionPts = submission.Assignment.Questions.Sum(q => q.Points);
                var summed = dto.QuestionGrades.Sum(q => Math.Max(0, q.PointsEarned));
                var normalized = totalQuestionPts > 0
                    ? (summed / totalQuestionPts) * submission.MaxScore
                    : summed;
                submission.Score = Math.Round(Math.Clamp(normalized, 0, submission.MaxScore), 2);
            }
        }

        if (dto.CustomScore.HasValue)
        {
            submission.Score = Math.Clamp(dto.CustomScore.Value, 0, submission.MaxScore);
        }

        submission.FeedbackNote = dto.FeedbackNote?.Trim();
        submission.GradedByTeacherId = currentUserId;
        submission.GradedAt = DateTime.UtcNow;
        submission.IsPassed = submission.Score >= submission.Assignment.PassingPoints;

        if (dto.RequestRetake)
        {
            submission.RetakeRequested = true;
        }

        var wasAlreadyPublished = submission.IsResultPublished;
        if (dto.PublishImmediately)
        {
            submission.Status = "GRADED";
            submission.IsResultPublished = true;
            submission.PublishedAt ??= DateTime.UtcNow;
        }
        else
        {
            submission.Status = "GRADING";
            submission.IsResultPublished = false;
        }

        // Increment CompletedAssignmentsCount on ClassMember
        var member = await _context.TeachingClassMembers
            .FirstOrDefaultAsync(m => m.ClassId == submission.ClassId && m.StudentId == submission.StudentId, cancellationToken);

        if (member != null)
        {
            var completedCount = await _context.StudentAssignmentSubmissions
                .CountAsync(s => s.ClassId == submission.ClassId && s.StudentId == submission.StudentId && (s.Status == "SUBMITTED" || s.Status == "GRADING" || s.Status == "GRADED" || s.Status == "LATE"), cancellationToken);
            member.CompletedAssignmentsCount = completedCount;
        }

        await _context.SaveChangesAsync(cancellationToken);

        if (_notificationService != null && dto.PublishImmediately && !wasAlreadyPublished)
        {
            await _notificationService.CreateIdempotentNotificationAsync(
                submission.StudentId,
                $"grade-published:{submission.Id}",
                "Bài tập đã được chấm điểm",
                $"Bài \"{submission.Assignment.Title}\" đạt {submission.Score:0.#}/{submission.MaxScore:0.#} điểm.",
                "SUCCESS",
                "/homework",
                cancellationToken);
        }
        else if (_notificationService != null && dto.RequestRetake)
        {
            await _notificationService.CreateNotificationAsync(
                submission.StudentId,
                "Yêu cầu làm lại bài tập",
                $"Giảng viên yêu cầu bạn làm lại bài \"{submission.Assignment.Title}\".",
                "WARNING",
                "/homework",
                cancellationToken);
        }

        return await GetSubmissionDetailAsync(submissionId, cancellationToken);
    }

    public async Task<PagedResponse<TeacherGradingQueueItemDto>> GetGradingQueueAsync(
        TeacherGradingFilterDto filter,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = GetCurrentUserIdOrThrow();
        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);

        var page = filter.Page < 1 ? 1 : filter.Page;
        var pageSize = filter.PageSize < 1 ? 20 : (filter.PageSize > 100 ? 100 : filter.PageSize);
        var statusUpper = (filter.Status ?? "ALL").Trim().ToUpperInvariant();

        if (statusUpper == "NOT_SUBMITTED")
        {
            IQueryable<AssignmentTarget> targetQuery = _context.AssignmentTargets
                .AsNoTracking()
                .Include(t => t.Assignment)
                .Include(t => t.TeachingClass)
                .Where(t => t.Assignment.Status == "PUBLISHED");

            if (!isAdmin) targetQuery = targetQuery.Where(t => t.Assignment.TeacherId == currentUserId);
            if (filter.ClassId.HasValue) targetQuery = targetQuery.Where(t => t.ClassId == filter.ClassId.Value);
            if (filter.AssignmentId.HasValue) targetQuery = targetQuery.Where(t => t.AssignmentId == filter.AssignmentId.Value);

            var targets = await targetQuery.ToListAsync(cancellationToken);
            var targetClassIds = targets.Select(t => t.ClassId).Distinct().ToList();
            var targetAssignmentIds = targets.Select(t => t.AssignmentId).Distinct().ToList();

            var members = await _context.TeachingClassMembers
                .AsNoTracking()
                .Include(m => m.Student)
                .Where(m => targetClassIds.Contains(m.ClassId) && m.Status == "ACTIVE")
                .ToListAsync(cancellationToken);

            var existingSubs = await _context.StudentAssignmentSubmissions
                .AsNoTracking()
                .Where(s => targetAssignmentIds.Contains(s.AssignmentId) && s.Status != "IN_PROGRESS")
                .Select(s => new { s.AssignmentId, s.StudentId, s.ClassId })
                .ToListAsync(cancellationToken);

            var subSet = new HashSet<string>(existingSubs.Select(s => $"{s.AssignmentId}:{s.StudentId}:{s.ClassId}"));
            var missing = new List<TeacherGradingQueueItemDto>();

            foreach (var t in targets)
            {
                foreach (var m in members.Where(x => x.ClassId == t.ClassId))
                {
                    if (filter.StudentId.HasValue && m.StudentId != filter.StudentId.Value) continue;
                    if (subSet.Contains($"{t.AssignmentId}:{m.StudentId}:{t.ClassId}")) continue;

                    missing.Add(new TeacherGradingQueueItemDto
                    {
                        SubmissionId = null,
                        AssignmentId = t.AssignmentId,
                        AssignmentTitle = t.Assignment.Title,
                        ClassId = t.ClassId,
                        ClassName = t.TeachingClass?.Name ?? "Lớp học",
                        StudentId = m.StudentId,
                        StudentName = string.IsNullOrWhiteSpace(m.Student?.DisplayName) ? (m.Student?.UserName ?? "Học viên") : m.Student.DisplayName,
                        Status = "NOT_SUBMITTED",
                        MaxScore = 100
                    });
                }
            }

            var totalMissing = missing.Count;
            return new PagedResponse<TeacherGradingQueueItemDto>(missing.Skip((page - 1) * pageSize).Take(pageSize).ToList(), totalMissing, page, pageSize);
        }

        IQueryable<StudentAssignmentSubmission> query = _context.StudentAssignmentSubmissions
            .AsNoTracking()
            .Include(s => s.Assignment)
            .Include(s => s.TeachingClass)
            .Include(s => s.Student)
            .Where(s => s.Status != "IN_PROGRESS");

        if (!isAdmin) query = query.Where(s => s.Assignment.TeacherId == currentUserId);
        if (filter.ClassId.HasValue) query = query.Where(s => s.ClassId == filter.ClassId.Value);
        if (filter.AssignmentId.HasValue) query = query.Where(s => s.AssignmentId == filter.AssignmentId.Value);
        if (filter.StudentId.HasValue) query = query.Where(s => s.StudentId == filter.StudentId.Value);

        if (statusUpper == "PUBLISHED")
        {
            query = query.Where(s => s.IsResultPublished);
        }
        else if (statusUpper != "ALL")
        {
            query = query.Where(s => s.Status == statusUpper);
        }

        var totalItems = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(s => s.SubmittedAt ?? s.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new TeacherGradingQueueItemDto
            {
                SubmissionId = s.Id,
                AssignmentId = s.AssignmentId,
                AssignmentTitle = s.Assignment.Title,
                ClassId = s.ClassId,
                ClassName = s.TeachingClass.Name,
                StudentId = s.StudentId,
                StudentName = string.IsNullOrWhiteSpace(s.Student.DisplayName) ? (s.Student.UserName ?? "Học viên") : s.Student.DisplayName,
                Status = s.Status,
                Score = s.Score,
                MaxScore = s.MaxScore,
                IsResultPublished = s.IsResultPublished,
                RetakeRequested = s.RetakeRequested,
                SubmittedAt = s.SubmittedAt,
                GradedAt = s.GradedAt
            })
            .ToListAsync(cancellationToken);

        return new PagedResponse<TeacherGradingQueueItemDto>(items, totalItems, page, pageSize);
    }

    public async Task<TeacherSubmissionDetailDto> PublishSubmissionGradeAsync(
        Guid submissionId,
        CancellationToken cancellationToken = default)
    {
        var submission = await _context.StudentAssignmentSubmissions
            .Include(s => s.Assignment)
                .ThenInclude(a => a.Questions)
            .Include(s => s.TeachingClass)
            .FirstOrDefaultAsync(s => s.Id == submissionId, cancellationToken);

        if (submission == null) throw new KeyNotFoundException("Không tìm thấy bài nộp.");

        var currentUserId = GetCurrentUserIdOrThrow();
        var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);
        if (!isAdmin && submission.Assignment.TeacherId != currentUserId && submission.TeachingClass.TeacherId != currentUserId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền công bố điểm bài nộp này.");
        }

        if (submission.IsResultPublished)
        {
            return await GetSubmissionDetailAsync(submissionId, cancellationToken);
        }

        if (submission.Status == "IN_PROGRESS" || !submission.SubmittedAt.HasValue)
        {
            throw new InvalidOperationException("Không thể công bố điểm cho bài làm chưa được học sinh nộp.");
        }

        if (submission.Status == "GRADING" && !submission.GradedAt.HasValue)
        {
            throw new InvalidOperationException("Bài nộp chưa được giáo viên chấm điểm nên chưa thể công bố kết quả.");
        }

        submission.Status = "GRADED";
        submission.IsResultPublished = true;
        submission.PublishedAt = DateTime.UtcNow;
        submission.GradedByTeacherId ??= currentUserId;
        submission.GradedAt ??= DateTime.UtcNow;
        submission.IsPassed = submission.Score >= submission.Assignment.PassingPoints;

        await _context.SaveChangesAsync(cancellationToken);

        if (_notificationService != null)
        {
            await _notificationService.CreateIdempotentNotificationAsync(
                submission.StudentId,
                $"grade-published:{submission.Id}",
                "Kết quả bài tập đã được công bố",
                $"Bài \"{submission.Assignment.Title}\" đạt {submission.Score:0.#}/{submission.MaxScore:0.#} điểm.",
                "SUCCESS",
                "/homework",
                cancellationToken);
        }

        return await GetSubmissionDetailAsync(submissionId, cancellationToken);
    }

    public async Task<AIGradingAssistResponseDto> GetAIGradingAssistAsync(
        Guid submissionId,
        CancellationToken cancellationToken = default)
    {
        var detail = await GetSubmissionDetailAsync(submissionId, cancellationToken);
        var currentUserId = GetCurrentUserIdOrThrow();

        if (_aiProvider == null || _aiUsageLogger == null)
        {
            throw new InvalidOperationException("AI Provider chưa được cấu hình trên hệ thống.");
        }

        await _aiUsageLogger.EnsureWithinDailyBudgetAsync(currentUserId, cancellationToken);

        var qaSummary = string.Join("\n", detail.Answers.Select((a, idx) =>
            $"Câu {idx + 1} ({a.QuestionType}, tối đa {a.MaxPoints}đ): {a.Prompt}\nBài làm học viên: {a.StudentAnswer ?? "(bỏ trống)"}\nĐáp án chuẩn: {a.CorrectAnswer}"));

        var systemPrompt = """
Bạn là trợ lý chấm bài tiếng Trung HSK. Hãy phân tích bài làm (không chứa thông tin cá nhân) và đề xuất điểm, phân tích lỗi, nhận xét và chủ đề cần ôn tập.
Trả về JSON hợp lệ (không markdown):
{
  "suggestedScore": 0,
  "errorAnalysis": "Phân tích chi tiết lỗi sai...",
  "suggestedFeedback": "Nhận xét mang tính xây dựng cho học viên...",
  "reviewTopics": ["Từ vựng...", "Ngữ pháp..."]
}
""";

        var userPrompt = $"Bài tập: {detail.AssignmentTitle} (Thang điểm tối đa: {detail.MaxScore})\n{qaSummary}";

        AIProviderResponse? response = null;
        try
        {
            response = await _aiProvider.GenerateContentAsync(new AIProviderRequest
            {
                Feature = "teacher_grading_assist",
                SystemInstruction = systemPrompt,
                UserPrompt = userPrompt,
                ExpectJson = true,
                Temperature = 0.3,
                MaxOutputTokens = 1200
            }, cancellationToken);

            var cleanJson = response.RawText.Trim();
            if (cleanJson.StartsWith("```"))
            {
                var nl = cleanJson.IndexOf('\n');
                if (nl >= 0) cleanJson = cleanJson[(nl + 1)..];
                if (cleanJson.EndsWith("```")) cleanJson = cleanJson[..^3];
                cleanJson = cleanJson.Trim();
            }

            using var doc = JsonDocument.Parse(cleanJson);
            var root = doc.RootElement;
            var suggested = root.TryGetProperty("suggestedScore", out var sEl) && sEl.TryGetDouble(out var sv)
                ? Math.Clamp(sv, 0, detail.MaxScore)
                : detail.Score;
            var errAnalysis = root.TryGetProperty("errorAnalysis", out var eEl) ? eEl.GetString() ?? string.Empty : string.Empty;
            var feedback = root.TryGetProperty("suggestedFeedback", out var fEl) ? fEl.GetString() ?? string.Empty : string.Empty;
            var topics = new List<string>();
            if (root.TryGetProperty("reviewTopics", out var tEl) && tEl.ValueKind == JsonValueKind.Array)
            {
                topics = tEl.EnumerateArray().Select(x => x.GetString() ?? string.Empty).Where(x => !string.IsNullOrWhiteSpace(x)).ToList();
            }

            await _aiUsageLogger.LogAsync(currentUserId, "teacher_grading_assist", response, true, null, cancellationToken);

            return new AIGradingAssistResponseDto
            {
                SuggestedScore = Math.Round(suggested, 1),
                MaxScore = detail.MaxScore,
                ErrorAnalysis = errAnalysis,
                SuggestedFeedback = feedback,
                ReviewTopics = topics,
                Provider = response.Provider,
                Model = response.Model
            };
        }
        catch (JsonException)
        {
            await _aiUsageLogger.LogAsync(currentUserId, "teacher_grading_assist", response, false, "INVALID_JSON", cancellationToken);
            throw new ArgumentException("AI Provider trả về JSON không hợp lệ.");
        }
        catch (AITutorException ex)
        {
            await _aiUsageLogger.LogAsync(currentUserId, "teacher_grading_assist", response, false, ex.Title, cancellationToken);
            throw new InvalidOperationException(ex.Message);
        }
    }

    private static AssignmentSummaryDto MapToSummaryDto(TeachingAssignment a)
    {
        var totalPoints = a.Questions.Sum(q => q.Points);
        var targetClasses = a.Targets.Select(t => t.TeachingClass?.Name ?? string.Empty).Where(n => !string.IsNullOrEmpty(n)).ToList();
        var targetClassIds = a.Targets.Select(t => t.ClassId).ToList();
        var dueDate = a.Targets.Select(t => t.DueDate).Where(d => d.HasValue).OrderBy(d => d).FirstOrDefault();

        return new AssignmentSummaryDto
        {
            Id = a.Id,
            TeacherId = a.TeacherId,
            Title = a.Title,
            Description = a.Description,
            HskLevelId = a.HskLevelId,
            LessonId = a.LessonId,
            LessonTitle = a.Lesson != null ? (string.IsNullOrWhiteSpace(a.Lesson.TitleVi) ? a.Lesson.TitleZh : $"{a.Lesson.TitleZh} - {a.Lesson.TitleVi}") : null,
            TeacherLessonPlanId = a.TeacherLessonPlanId,
            TeacherLessonSnapshotId = a.TeacherLessonSnapshotId,
            CreationMode = a.CreationMode,
            SnapshotFrozenAt = a.SnapshotFrozenAt,
            Status = a.Status,
            TimeLimitMinutes = a.TimeLimitMinutes,
            MaxAttempts = a.MaxAttempts,
            RetakePolicy = a.RetakePolicy,
            PassingPoints = a.PassingPoints,
            AllowLateSubmission = a.AllowLateSubmission,
            QuestionsCount = a.Questions.Count,
            TotalPoints = totalPoints,
            AssignedClassNames = targetClasses,
            AssignedClassIds = targetClassIds,
            DueDate = dueDate,
            SubmissionsCount = a.Submissions.Count,
            PendingGradingCount = a.Submissions.Count(s => s.Status == "SUBMITTED" || s.Status == "GRADING"),
            CreatedAt = a.CreatedAt,
            PublishedAt = a.PublishedAt,
        };
    }

    private static AssignmentDetailDto MapToDetailDto(TeachingAssignment a)
    {
        var summary = MapToSummaryDto(a);
        return new AssignmentDetailDto
        {
            Id = summary.Id,
            TeacherId = summary.TeacherId,
            Title = summary.Title,
            Description = summary.Description,
            HskLevelId = summary.HskLevelId,
            LessonId = summary.LessonId,
            LessonTitle = summary.LessonTitle,
            TeacherLessonPlanId = summary.TeacherLessonPlanId,
            TeacherLessonSnapshotId = summary.TeacherLessonSnapshotId,
            CreationMode = summary.CreationMode,
            SnapshotFrozenAt = summary.SnapshotFrozenAt,
            Status = summary.Status,
            TimeLimitMinutes = summary.TimeLimitMinutes,
            MaxAttempts = summary.MaxAttempts,
            RetakePolicy = summary.RetakePolicy,
            PassingPoints = summary.PassingPoints,
            AllowLateSubmission = summary.AllowLateSubmission,
            QuestionsCount = summary.QuestionsCount,
            TotalPoints = summary.TotalPoints,
            AssignedClassNames = summary.AssignedClassNames,
            AssignedClassIds = summary.AssignedClassIds,
            DueDate = summary.DueDate,
            SubmissionsCount = summary.SubmissionsCount,
            PendingGradingCount = summary.PendingGradingCount,
            CreatedAt = summary.CreatedAt,
            PublishedAt = summary.PublishedAt,
            LatePenaltyPercent = a.LatePenaltyPercent,
            ShuffleQuestions = a.ShuffleQuestions,
            ShowCorrectAnswers = a.ShowCorrectAnswers,
            Questions = a.Questions.OrderBy(q => q.OrderIndex).Select(q =>
            {
                List<string>? opts = null;
                if (!string.IsNullOrWhiteSpace(q.OptionsJson))
                {
                    try { opts = JsonSerializer.Deserialize<List<string>>(q.OptionsJson); } catch { }
                }
                return new AssignmentQuestionDto
                {
                    Id = q.Id,
                    AssignmentId = q.AssignmentId,
                    QuestionBankItemId = q.QuestionBankItemId,
                    Prompt = q.Prompt,
                    QuestionType = q.QuestionType,
                    Options = opts,
                    CorrectAnswer = q.CorrectAnswer,
                    Explanation = q.Explanation,
                    Points = q.Points,
                    OrderIndex = q.OrderIndex,
                };
            }).ToList(),
            Targets = a.Targets.Select(t => new AssignmentTargetDto
            {
                Id = t.Id,
                ClassId = t.ClassId,
                ClassName = t.TeachingClass?.Name ?? string.Empty,
                ClassCode = t.TeachingClass?.Code ?? string.Empty,
                StudentId = t.StudentId,
                StudentName = t.Student != null
                    ? (string.IsNullOrWhiteSpace(t.Student.DisplayName) ? t.Student.UserName : t.Student.DisplayName)
                    : null,
                DueDate = t.DueDate,
                AssignedAt = t.AssignedAt,
            }).ToList(),
        };
    }

    private async Task<List<AssignmentTarget>> BuildAndValidateTargetsAsync(
        Guid assignmentId,
        List<Guid>? classIds,
        List<IndividualAssignmentTargetInputDto>? individualTargets,
        DateTime? defaultDueDate,
        Guid currentUserId,
        bool isAdmin,
        CancellationToken cancellationToken)
    {
        var result = new List<AssignmentTarget>();
        var distinctClassIds = classIds?.Distinct().ToList() ?? new List<Guid>();
        var distinctIndividual = individualTargets?
            .GroupBy(i => (i.ClassId, i.StudentId))
            .Select(g => g.First())
            .ToList() ?? new List<IndividualAssignmentTargetInputDto>();

        var allClassIds = distinctClassIds
            .Concat(distinctIndividual.Select(i => i.ClassId))
            .Distinct()
            .ToList();

        if (allClassIds.Count == 0)
        {
            return result;
        }

        var classes = await _context.TeachingClasses
            .AsNoTracking()
            .Where(c => allClassIds.Contains(c.Id) && !c.IsArchived)
            .ToListAsync(cancellationToken);

        if (classes.Count != allClassIds.Count)
        {
            throw new KeyNotFoundException("Một hoặc nhiều lớp học được chọn không tồn tại hoặc đã lưu trữ.");
        }

        if (!isAdmin && classes.Any(c => c.TeacherId != currentUserId))
        {
            throw new UnauthorizedAccessException("Bạn chỉ được giao bài tập cho các lớp học do bạn phụ trách.");
        }

        var now = DateTime.UtcNow;
        foreach (var classId in distinctClassIds)
        {
            result.Add(new AssignmentTarget
            {
                AssignmentId = assignmentId,
                ClassId = classId,
                StudentId = null,
                DueDate = defaultDueDate,
                AssignedAt = now,
            });
        }

        if (distinctIndividual.Count > 0)
        {
            var indClassIds = distinctIndividual.Select(i => i.ClassId).Distinct().ToList();
            var indStudentIds = distinctIndividual.Select(i => i.StudentId).Distinct().ToList();

            var activeMemberships = await _context.TeachingClassMembers
                .AsNoTracking()
                .Where(m => indClassIds.Contains(m.ClassId) && indStudentIds.Contains(m.StudentId) && m.Status == "ACTIVE")
                .Select(m => new { m.ClassId, m.StudentId })
                .ToListAsync(cancellationToken);

            var memberPairs = activeMemberships.Select(m => (m.ClassId, m.StudentId)).ToHashSet();
            foreach (var ind in distinctIndividual)
            {
                if (!memberPairs.Contains((ind.ClassId, ind.StudentId)))
                {
                    throw new ArgumentException($"Học viên {ind.StudentId} không thuộc lớp {ind.ClassId} hoặc không ở trạng thái đang theo học.");
                }

                result.Add(new AssignmentTarget
                {
                    AssignmentId = assignmentId,
                    ClassId = ind.ClassId,
                    StudentId = ind.StudentId,
                    DueDate = ind.DueDate ?? defaultDueDate,
                    AssignedAt = now,
                });
            }
        }

        return result;
    }

    private async Task EnsureLessonPlanAccessAsync(
        Guid lessonPlanId,
        Guid currentUserId,
        bool isAdmin,
        CancellationToken cancellationToken)
    {
        var lessonPlan = await _context.TeacherLessonPlans
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == lessonPlanId && !l.IsDeleted, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy giáo án được liên kết.");

        if (!isAdmin && lessonPlan.TeacherId != currentUserId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền liên kết giáo án của giáo viên khác.");
        }
    }
}
