using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Exams.DTOs;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Exams;

public class ExamService : IExamService
{
    private static readonly HashSet<string> ValidExamTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "MOCK", "PRACTICE", "PLACEMENT", "MIDTERM", "FINAL"
    };

    private static readonly HashSet<string> ValidStatuses = new(StringComparer.OrdinalIgnoreCase)
    {
        "DRAFT", "PENDING_REVIEW", "PUBLISHED", "ARCHIVED"
    };

    private static readonly HashSet<string> ValidSections = new(StringComparer.OrdinalIgnoreCase)
    {
        "Nghe hiểu", "Đọc hiểu", "Viết"
    };

    private readonly ApplicationDbContext _dbContext;
    private readonly ISubscriptionService? _subscriptionService;

    public ExamService(ApplicationDbContext dbContext, ISubscriptionService? subscriptionService = null)
    {
        _dbContext = dbContext;
        _subscriptionService = subscriptionService;
    }

    public async Task<PagedResponse<ExamDto>> GetExamsAsync(
        int? hskLevel,
        string? examType,
        string? status,
        string? search,
        int page,
        int pageSize,
        bool publishedOnly,
        CancellationToken cancellationToken = default)
    {
        var query = _dbContext.Exams.AsNoTracking().Where(e => !e.IsDeleted);

        if (publishedOnly)
        {
            query = query.Where(e => e.Status == "PUBLISHED");
        }
        else if (!string.IsNullOrWhiteSpace(status) && !status.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var normalizedStatus = status.Trim().ToUpperInvariant();
            query = query.Where(e => e.Status == normalizedStatus);
        }

        if (hskLevel.HasValue && hskLevel.Value > 0)
        {
            query = query.Where(e => e.HskLevel == hskLevel.Value);
        }

        if (!string.IsNullOrWhiteSpace(examType) && !examType.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var normalizedType = examType.Trim().ToUpperInvariant();
            query = query.Where(e => e.ExamType == normalizedType);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var keyword = search.Trim();
            query = query.Where(e =>
                e.Code.Contains(keyword) ||
                e.Title.Contains(keyword) ||
                (e.Description != null && e.Description.Contains(keyword)));
        }

        var safePage = Math.Max(1, page);
        var safeSize = Math.Clamp(pageSize, 1, 100);
        var totalCount = await query.CountAsync(cancellationToken);

        var pageExams = await query
            .OrderBy(e => e.HskLevel)
            .ThenByDescending(e => e.UpdatedAt ?? e.CreatedAt)
            .ThenBy(e => e.Id)
            .Skip((safePage - 1) * safeSize)
            .Take(safeSize)
            .Select(e => new
            {
                Exam = e,
                QuestionCount = e.Questions.Count,
            })
            .ToListAsync(cancellationToken);

        var examIds = pageExams.Select(x => x.Exam.Id).ToList();
        var attemptCounts = examIds.Count == 0
            ? new Dictionary<Guid, int>()
            : await _dbContext.StudentExamAttempts
                .AsNoTracking()
                .Where(a => examIds.Contains(a.ExamId))
                .GroupBy(a => a.ExamId)
                .Select(g => new { g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.Key, x => x.Count, cancellationToken);

        var items = pageExams.Select(x => MapToSummaryDto(
            x.Exam,
            x.QuestionCount,
            attemptCounts.GetValueOrDefault(x.Exam.Id, 0))).ToList();

        return new PagedResponse<ExamDto>(items, totalCount, safePage, safeSize);
    }

    public async Task<ExamStatsDto> GetExamStatsAsync(CancellationToken cancellationToken = default)
    {
        var activeExams = await _dbContext.Exams
            .AsNoTracking()
            .Where(e => !e.IsDeleted)
            .Select(e => new { e.Status, e.HskLevel })
            .ToListAsync(cancellationToken);

        var byHsk = Enumerable.Range(1, 6).ToDictionary(lvl => lvl, _ => 0);
        foreach (var e in activeExams)
        {
            if (byHsk.ContainsKey(e.HskLevel))
            {
                byHsk[e.HskLevel]++;
            }
        }

        return new ExamStatsDto
        {
            Total = activeExams.Count,
            Published = activeExams.Count(e => e.Status == "PUBLISHED"),
            Draft = activeExams.Count(e => e.Status == "DRAFT"),
            Pending = activeExams.Count(e => e.Status == "PENDING_REVIEW"),
            Archived = activeExams.Count(e => e.Status == "ARCHIVED"),
            ByHsk = byHsk,
        };
    }

    public async Task<ExamDetailDto?> GetExamByIdAsync(Guid id, bool publishedOnly, CancellationToken cancellationToken = default)
    {
        var exam = await _dbContext.Exams
            .AsNoTracking()
            .Where(e => e.Id == id && !e.IsDeleted && (!publishedOnly || e.Status == "PUBLISHED"))
            .Include(e => e.Questions.OrderBy(q => q.OrderIndex))
            .ThenInclude(q => q.Exercise)
            .FirstOrDefaultAsync(cancellationToken);

        if (exam == null) return null;

        var attemptCount = await _dbContext.StudentExamAttempts
            .AsNoTracking()
            .CountAsync(a => a.ExamId == id, cancellationToken);

        return MapToDetailDto(exam, attemptCount, includeAnswerKey: !publishedOnly);
    }

    public async Task<ExamDetailDto> CreateExamAsync(CreateExamDto dto, Guid? currentUserId, CancellationToken cancellationToken = default)
    {
        ValidateExamMetadata(dto.Code, dto.Title, dto.HskLevel, dto.ExamType, dto.DurationMinutes, dto.PassingScore);

        var normalizedCode = dto.Code.Trim().ToUpperInvariant();
        var duplicateCode = await _dbContext.Exams
            .AnyAsync(e => !e.IsDeleted && e.Code == normalizedCode, cancellationToken);
        if (duplicateCode)
        {
            throw new InvalidOperationException($"Mã đề thi '{normalizedCode}' đã tồn tại trong Kho đề thi.");
        }

        var initialStatus = NormalizeStatus(dto.Status);
        if (initialStatus == "PUBLISHED")
        {
            throw new InvalidOperationException("Không thể tạo đề thi trực tiếp ở trạng thái PUBLISHED. Vui lòng tạo DRAFT và gửi kiểm duyệt.");
        }

        var questionInputs = dto.Questions ?? new List<UpsertExamQuestionDto>();
        await ValidateExercisesExistAsync(questionInputs, cancellationToken);

        var exam = new ExamEntity
        {
            Code = normalizedCode,
            Title = dto.Title.Trim(),
            HskLevel = dto.HskLevel,
            ExamType = dto.ExamType.Trim().ToUpperInvariant(),
            Description = dto.Description?.Trim(),
            Instructions = dto.Instructions?.Trim(),
            DurationMinutes = dto.DurationMinutes,
            PassingScore = dto.PassingScore,
            TotalPoints = questionInputs.Sum(q => q.Points),
            Status = initialStatus == "PENDING_REVIEW" ? "PENDING_REVIEW" : "DRAFT",
            CreatedByUserId = currentUserId,
            UpdatedByUserId = currentUserId,
        };

        var orderCounter = 1;
        foreach (var q in questionInputs.OrderBy(x => x.OrderIndex))
        {
            exam.Questions.Add(new ExamQuestionEntity
            {
                ExamId = exam.Id,
                ExerciseId = q.ExerciseId,
                SectionName = NormalizeSectionName(q.SectionName),
                OrderIndex = orderCounter++,
                Points = q.Points > 0 ? q.Points : 10,
            });
        }

        exam.TotalPoints = exam.Questions.Sum(q => q.Points);

        _dbContext.Exams.Add(exam);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return (await GetExamByIdAsync(exam.Id, publishedOnly: false, cancellationToken))!;
    }

    public async Task<ExamDetailDto?> UpdateExamAsync(Guid id, UpdateExamDto dto, Guid? currentUserId, CancellationToken cancellationToken = default)
    {
        ValidateExamMetadata(dto.Code, dto.Title, dto.HskLevel, dto.ExamType, dto.DurationMinutes, dto.PassingScore);

        var exam = await _dbContext.Exams
            .Include(e => e.Questions)
            .FirstOrDefaultAsync(e => e.Id == id && !e.IsDeleted, cancellationToken);
        if (exam == null) return null;

        var totalPoints = exam.Questions.Sum(q => q.Points);
        if (exam.Questions.Count > 0 && totalPoints > 0 && dto.PassingScore > totalPoints)
        {
            throw new ArgumentException($"Điểm đạt ({dto.PassingScore}) không được lớn hơn tổng điểm đề thi ({totalPoints}).");
        }

        var now = DateTime.UtcNow;
        var hasActiveAttempt = await _dbContext.StudentExamAttempts
            .AsNoTracking()
            .AnyAsync(a => a.ExamId == id && a.Status == "IN_PROGRESS" && a.ExpiresAt > now, cancellationToken);
        if (hasActiveAttempt)
        {
            throw new InvalidOperationException("Không thể chỉnh sửa đề thi khi đang có học viên làm bài.");
        }

        var normalizedCode = dto.Code.Trim().ToUpperInvariant();
        var duplicateCode = await _dbContext.Exams
            .AnyAsync(e => e.Id != id && !e.IsDeleted && e.Code == normalizedCode, cancellationToken);
        if (duplicateCode)
        {
            throw new InvalidOperationException($"Mã đề thi '{normalizedCode}' đã được sử dụng cho đề thi khác.");
        }

        exam.Code = normalizedCode;
        exam.Title = dto.Title.Trim();
        exam.HskLevel = dto.HskLevel;
        exam.ExamType = dto.ExamType.Trim().ToUpperInvariant();
        exam.Description = dto.Description?.Trim();
        exam.Instructions = dto.Instructions?.Trim();
        exam.DurationMinutes = dto.DurationMinutes;
        exam.PassingScore = dto.PassingScore;
        exam.UpdatedByUserId = currentUserId;

        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetExamByIdAsync(exam.Id, publishedOnly: false, cancellationToken);
    }

    public async Task<ExamDetailDto?> SetExamQuestionsAsync(Guid id, SetExamQuestionsDto dto, Guid? currentUserId, CancellationToken cancellationToken = default)
    {
        var exam = await _dbContext.Exams
            .Include(e => e.Questions)
            .FirstOrDefaultAsync(e => e.Id == id && !e.IsDeleted, cancellationToken);
        if (exam == null) return null;

        var now = DateTime.UtcNow;
        var hasActiveAttempt = await _dbContext.StudentExamAttempts
            .AsNoTracking()
            .AnyAsync(a => a.ExamId == id && a.Status == "IN_PROGRESS" && a.ExpiresAt > now, cancellationToken);
        if (hasActiveAttempt)
        {
            throw new InvalidOperationException("Không thể thay đổi câu hỏi đề thi khi đang có học viên làm bài.");
        }

        var inputs = dto.Questions ?? new List<UpsertExamQuestionDto>();
        await ValidateExercisesExistAsync(inputs, cancellationToken);

        if (exam.Questions.Count > 0)
        {
            _dbContext.ExamQuestions.RemoveRange(exam.Questions);
            exam.Questions.Clear();
        }

        var orderCounter = 1;
        foreach (var q in inputs.OrderBy(x => x.OrderIndex))
        {
            var questionEntity = new ExamQuestionEntity
            {
                ExamId = exam.Id,
                ExerciseId = q.ExerciseId,
                SectionName = NormalizeSectionName(q.SectionName),
                OrderIndex = orderCounter++,
                Points = q.Points > 0 ? q.Points : 10,
            };
            _dbContext.ExamQuestions.Add(questionEntity);
            exam.Questions.Add(questionEntity);
        }

        exam.TotalPoints = exam.Questions.Sum(q => q.Points);
        exam.UpdatedByUserId = currentUserId;

        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetExamByIdAsync(exam.Id, publishedOnly: false, cancellationToken);
    }

    public async Task<ExamDetailDto?> ReviewExamAsync(Guid id, ReviewExamDto dto, Guid? currentUserId, CancellationToken cancellationToken = default)
    {
        var targetStatus = NormalizeStatus(dto.Status);
        var exam = await _dbContext.Exams
            .Include(e => e.Questions)
            .FirstOrDefaultAsync(e => e.Id == id && !e.IsDeleted, cancellationToken);

        if (exam == null) return null;

        if (targetStatus == "PUBLISHED")
        {
            ValidateCanPublishExam(exam.Status, exam.UpdatedByUserId, currentUserId, exam.Questions.Count);
            var totalPoints = exam.Questions.Sum(q => q.Points);
            if (totalPoints > 0 && exam.PassingScore > totalPoints)
            {
                throw new InvalidOperationException($"Điểm đạt ({exam.PassingScore}) không được lớn hơn tổng điểm đề thi ({totalPoints}).");
            }

            exam.Status = "PUBLISHED";
            exam.ReviewedByUserId = currentUserId;
            exam.ReviewedAt = DateTime.UtcNow;
            exam.ReviewNotes = dto.ReviewNotes?.Trim();
        }
        else if (targetStatus == "PENDING_REVIEW")
        {
            if (exam.Questions.Count == 0)
            {
                throw new InvalidOperationException("Đề thi cần có ít nhất 1 câu hỏi trước khi gửi kiểm duyệt.");
            }

            exam.Status = "PENDING_REVIEW";
            exam.UpdatedByUserId = currentUserId;
            exam.ReviewNotes = dto.ReviewNotes?.Trim();
        }
        else if (targetStatus == "ARCHIVED" || targetStatus == "DRAFT")
        {
            exam.Status = targetStatus;
            exam.ReviewNotes = dto.ReviewNotes?.Trim();
            exam.ReviewedByUserId = currentUserId;
            exam.ReviewedAt = DateTime.UtcNow;
        }
        else
        {
            throw new ArgumentException($"Trạng thái đề thi '{targetStatus}' không hợp lệ.");
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetExamByIdAsync(exam.Id, publishedOnly: false, cancellationToken);
    }

    public async Task<bool> DeleteExamAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var exam = await _dbContext.Exams
            .Include(e => e.Questions)
            .FirstOrDefaultAsync(e => e.Id == id && !e.IsDeleted, cancellationToken);

        if (exam == null) return false;

        var hasAttempts = await _dbContext.StudentExamAttempts
            .AnyAsync(a => a.ExamId == id, cancellationToken);

        ValidateDeleteAllowed(exam.Status, hasAttempts);

        if (exam.Questions.Count > 0)
        {
            _dbContext.ExamQuestions.RemoveRange(exam.Questions);
        }

        _dbContext.Exams.Remove(exam);
        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    private async Task ValidateExercisesExistAsync(List<UpsertExamQuestionDto> questionInputs, CancellationToken cancellationToken)
    {
        if (questionInputs.Count == 0) return;

        var requestedIds = questionInputs.Select(q => q.ExerciseId).ToList();
        if (requestedIds.Distinct().Count() != requestedIds.Count)
        {
            throw new ArgumentException("Danh sách câu hỏi trong đề thi không được chứa câu hỏi trùng lặp.");
        }

        var existingCount = await _dbContext.Exercises
            .CountAsync(e => requestedIds.Contains(e.Id), cancellationToken);
        if (existingCount != requestedIds.Count)
        {
            throw new ArgumentException("Một hoặc nhiều câu hỏi được chọn không tồn tại trong Ngân hàng câu hỏi.");
        }
    }

    public static void ValidateCanPublishExam(string currentStatus, Guid? updatedByUserId, Guid? reviewerUserId, int questionCount)
    {
        if (currentStatus != "DRAFT" && currentStatus != "PENDING_REVIEW" && currentStatus != "PUBLISHED" && currentStatus != "ARCHIVED")
        {
            throw new InvalidOperationException($"Trạng thái '{currentStatus}' không hợp lệ để xuất bản đề thi.");
        }

        if (reviewerUserId == null || reviewerUserId == Guid.Empty)
        {
            throw new InvalidOperationException("Yêu cầu danh tính người xuất bản hợp lệ để xuất bản đề thi.");
        }

        if (questionCount <= 0)
        {
            throw new InvalidOperationException("Không thể xuất bản đề thi chưa có câu hỏi nào từ Ngân hàng câu hỏi.");
        }
    }

    public static void ValidateDeleteAllowed(string currentStatus, bool hasAttempts)
    {
        if (hasAttempts)
        {
            throw new InvalidOperationException("Không thể xóa vĩnh viễn đề thi đã có lịch sử làm bài của học viên. Vui lòng chuyển sang trạng thái ARCHIVED.");
        }

        if (currentStatus == "PUBLISHED")
        {
            throw new InvalidOperationException("Không thể xóa trực tiếp đề thi đang ở trạng thái PUBLISHED. Vui lòng lưu trữ (ARCHIVED) trước.");
        }
    }

    public static void ValidateExamMetadata(string code, string title, int hskLevel, string examType, int durationMinutes, int passingScore)
    {
        if (string.IsNullOrWhiteSpace(code))
            throw new ArgumentException("Mã đề thi không được để trống.");

        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("Tên đề thi không được để trống.");

        if (hskLevel < 1 || hskLevel > 6)
            throw new ArgumentException("Hệ thống chỉ hỗ trợ cấp độ HSK 2.0 từ HSK 1 đến HSK 6.");

        var normalizedType = (examType ?? string.Empty).Trim().ToUpperInvariant();
        if (!ValidExamTypes.Contains(normalizedType))
            throw new ArgumentException($"Loại đề thi '{examType}' không hợp lệ.");

        if (durationMinutes < 1 || durationMinutes > 240)
            throw new ArgumentException("Thời gian làm bài phải từ 1 đến 240 phút.");

        if (passingScore < 0)
            throw new ArgumentException("Điểm đạt không thể âm.");
    }

    private static string NormalizeStatus(string? status)
    {
        var normalized = (status ?? "DRAFT").Trim().ToUpperInvariant();
        if (!ValidStatuses.Contains(normalized))
        {
            throw new ArgumentException($"Trạng thái '{status}' không hợp lệ. Chỉ chấp nhận: DRAFT, PENDING_REVIEW, PUBLISHED, ARCHIVED.");
        }
        return normalized;
    }

    private static string NormalizeSectionName(string? sectionName)
    {
        if (string.IsNullOrWhiteSpace(sectionName)) return "Đọc hiểu";
        var trimmed = sectionName.Trim();
        var match = ValidSections.FirstOrDefault(s => s.Equals(trimmed, StringComparison.OrdinalIgnoreCase));
        return match ?? trimmed;
    }

    private static ExamDto MapToSummaryDto(ExamEntity e, int questionCount, int attemptCount)
    {
        return new ExamDto
        {
            Id = e.Id,
            Code = e.Code,
            Title = e.Title,
            HskLevel = e.HskLevel,
            ExamType = e.ExamType,
            Description = e.Description,
            Instructions = e.Instructions,
            DurationMinutes = e.DurationMinutes,
            PassingScore = e.PassingScore,
            TotalPoints = e.TotalPoints,
            QuestionCount = questionCount,
            AttemptCount = attemptCount,
            Status = e.Status,
            CreatedByUserId = e.CreatedByUserId,
            UpdatedByUserId = e.UpdatedByUserId,
            ReviewedByUserId = e.ReviewedByUserId,
            ReviewedAt = e.ReviewedAt,
            ReviewNotes = e.ReviewNotes,
            CreatedAt = e.CreatedAt,
            UpdatedAt = e.UpdatedAt,
        };
    }

    private static ExamDetailDto MapToDetailDto(ExamEntity e, int attemptCount, bool includeAnswerKey)
    {
        var orderedQuestions = e.Questions
            .OrderBy(q => q.OrderIndex)
            .Select(q => new ExamQuestionItemDto
            {
                Id = q.Id,
                ExamId = q.ExamId,
                ExerciseId = q.ExerciseId,
                SectionName = q.SectionName,
                OrderIndex = q.OrderIndex,
                Points = q.Points,
                ExerciseTitle = q.Exercise?.Title ?? string.Empty,
                ExerciseType = q.Exercise?.Type ?? string.Empty,
                ExerciseSkill = q.Exercise?.Skill ?? string.Empty,
                HskLevel = q.Exercise?.HskLevel ?? e.HskLevel,
                PromptHanzi = q.Exercise?.PromptHanzi,
                PromptPinyin = q.Exercise?.PromptPinyin,
                PromptVietnamese = q.Exercise?.PromptVietnamese,
                AudioUrl = string.IsNullOrWhiteSpace(q.Exercise?.AudioUrl) ? null : q.Exercise.AudioUrl.Trim(),
                OptionsJson = q.Exercise?.OptionsJson,
                CorrectOptionIndex = includeAnswerKey ? q.Exercise?.CorrectOptionIndex : null,
                CorrectAnswer = includeAnswerKey ? q.Exercise?.CorrectAnswer : null,
                Explanation = includeAnswerKey ? q.Exercise?.Explanation : null,
            })
            .ToList();

        return new ExamDetailDto
        {
            Id = e.Id,
            Code = e.Code,
            Title = e.Title,
            HskLevel = e.HskLevel,
            ExamType = e.ExamType,
            Description = e.Description,
            Instructions = e.Instructions,
            DurationMinutes = e.DurationMinutes,
            PassingScore = e.PassingScore,
            TotalPoints = e.TotalPoints,
            QuestionCount = orderedQuestions.Count,
            AttemptCount = attemptCount,
            Status = e.Status,
            CreatedByUserId = e.CreatedByUserId,
            UpdatedByUserId = e.UpdatedByUserId,
            ReviewedByUserId = e.ReviewedByUserId,
            ReviewedAt = e.ReviewedAt,
            ReviewNotes = e.ReviewNotes,
            CreatedAt = e.CreatedAt,
            UpdatedAt = e.UpdatedAt,
            Questions = orderedQuestions,
        };
    }

    public async Task<StudentExamAttemptDto> StartOrResumeAttemptAsync(Guid examId, Guid userId, CancellationToken cancellationToken = default)
    {
        var exam = await LoadPublishedExamWithQuestionsAsync(examId, cancellationToken);
        if (exam == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy đề thi đã xuất bản với ID {examId}.");
        }
        if (exam.Questions.Count == 0)
        {
            throw new InvalidOperationException("Đề thi chưa có câu hỏi nào để bắt đầu làm bài.");
        }

        var contentVersion = ComputeExamContentVersion(exam);
        var strategy = _dbContext.Database.CreateExecutionStrategy();

        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = _dbContext.Database.IsRelational()
                ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
                : null;

            var now = DateTime.UtcNow;
            var active = await _dbContext.StudentExamAttempts
                .FirstOrDefaultAsync(a => a.UserId == userId && a.ExamId == examId && a.Status == "IN_PROGRESS", cancellationToken);

            if (active != null)
            {
                if (now <= active.ExpiresAt && active.ExamContentVersion == contentVersion)
                {
                    if (transaction != null) await transaction.CommitAsync(cancellationToken);
                    return MapToAttemptDto(active, exam, now);
                }

                // Expired or stale content version -> finalize the old attempt before starting a new one
                await FinalizeAttemptInternalAsync(active, exam, null, now > active.ExpiresAt ? active.ExpiresAt : now, isExpired: true, cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }

            if (string.Equals(exam.ExamType, "MOCK", StringComparison.OrdinalIgnoreCase) && _subscriptionService is not null)
            {
                var entitlements = await _subscriptionService.GetEntitlementsAsync(userId, cancellationToken);
                if (entitlements.MockExamMonthlyLimit >= 0)
                {
                    var monthStartUtc = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
                    var attemptsThisMonth = await _dbContext.StudentExamAttempts
                        .AsNoTracking()
                        .CountAsync(a => a.UserId == userId && a.StartedAt >= monthStartUtc && a.Exam != null && a.Exam.ExamType == "MOCK", cancellationToken);
                    if (attemptsThisMonth >= entitlements.MockExamMonthlyLimit)
                        throw AITutorException.PlanLimitExceeded();
                }
            }

            var created = new StudentExamAttempt
            {
                UserId = userId,
                ExamId = examId,
                MaxScore = exam.Questions.Sum(q => q.Points),
                Status = "IN_PROGRESS",
                ExamContentVersion = contentVersion,
                Version = 0,
                CurrentQuestionIndex = 0,
                AnswersJson = "{}",
                FlaggedQuestionIdsJson = "[]",
                StartedAt = now,
                ExpiresAt = now.AddMinutes(exam.DurationMinutes),
                CreatedAt = now,
            };

            _dbContext.StudentExamAttempts.Add(created);
            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
                if (transaction != null) await transaction.CommitAsync(cancellationToken);
                return MapToAttemptDto(created, exam, now);
            }
            catch (DbUpdateException)
            {
                // Concurrent start race condition caught by filtered unique index
                _dbContext.Entry(created).State = EntityState.Detached;
                var existing = await _dbContext.StudentExamAttempts
                    .AsNoTracking()
                    .FirstOrDefaultAsync(a => a.UserId == userId && a.ExamId == examId && a.Status == "IN_PROGRESS", cancellationToken);
                if (existing != null)
                {
                    if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                    return MapToAttemptDto(existing, exam, DateTime.UtcNow);
                }
                throw;
            }
        });
    }

    public async Task<StudentExamAttemptDto?> GetAttemptAsync(Guid attemptId, Guid userId, CancellationToken cancellationToken = default)
    {
        var attempt = await _dbContext.StudentExamAttempts
            .FirstOrDefaultAsync(a => a.Id == attemptId && a.UserId == userId, cancellationToken);
        if (attempt == null) return null;

        var exam = await LoadExamWithQuestionsForAttemptAsync(attempt.ExamId, cancellationToken);
        if (exam == null) return null;

        var now = DateTime.UtcNow;
        if (attempt.Status == "IN_PROGRESS")
        {
            var currentVersion = ComputeExamContentVersion(exam);
            if (!string.IsNullOrEmpty(attempt.ExamContentVersion) && attempt.ExamContentVersion != currentVersion)
            {
                throw new InvalidOperationException("Nội dung hoặc đáp án đề thi đã thay đổi trong lúc bạn đang làm bài. Vui lòng bắt đầu lượt thi mới.");
            }

            if (now > attempt.ExpiresAt)
            {
                await FinalizeAttemptInternalAsync(attempt, exam, null, attempt.ExpiresAt, isExpired: true, cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
        }

        return MapToAttemptDto(attempt, exam, now);
    }

    public async Task<SaveExamAnswersResponseDto> SaveAttemptAnswersAsync(Guid attemptId, Guid userId, SaveExamAnswersRequestDto dto, CancellationToken cancellationToken = default)
    {
        var attempt = await _dbContext.StudentExamAttempts
            .FirstOrDefaultAsync(a => a.Id == attemptId && a.UserId == userId, cancellationToken);
        if (attempt == null)
        {
            throw new KeyNotFoundException("Không tìm thấy lượt thi hợp lệ.");
        }

        var exam = await LoadExamWithQuestionsForAttemptAsync(attempt.ExamId, cancellationToken);
        if (exam == null)
        {
            throw new KeyNotFoundException("Không tìm thấy đề thi tương ứng.");
        }

        if (attempt.Status != "IN_PROGRESS")
        {
            throw new InvalidOperationException("Lượt thi này đã kết thúc, không thể lưu thêm đáp án.");
        }

        var currentVersion = ComputeExamContentVersion(exam);
        if (!string.IsNullOrEmpty(attempt.ExamContentVersion) && attempt.ExamContentVersion != currentVersion)
        {
            throw new InvalidOperationException("Nội dung hoặc đáp án đề thi đã thay đổi trong lúc bạn đang làm bài. Vui lòng bắt đầu lượt thi mới.");
        }

        var now = DateTime.UtcNow;
        if (now > attempt.ExpiresAt)
        {
            await FinalizeAttemptInternalAsync(attempt, exam, null, attempt.ExpiresAt, isExpired: true, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            throw new InvalidOperationException("Đã hết thời gian làm bài. Hệ thống đã chốt bài theo đáp án đã lưu.");
        }

        if (dto.ClientSequence < attempt.Version)
        {
            return new SaveExamAnswersResponseDto
            {
                AttemptId = attempt.Id,
                Version = attempt.Version,
                Status = attempt.Status,
                ExpiresAt = EnsureUtc(attempt.ExpiresAt),
                ServerNow = EnsureUtc(now),
                RemainingSeconds = Math.Max(0, (int)Math.Ceiling((attempt.ExpiresAt - now).TotalSeconds)),
                StaleIgnored = true,
            };
        }

        var validQuestionIds = exam.Questions.Select(q => q.Id).ToHashSet();
        var sanitizedAnswers = SanitizeAnswers(dto.Answers, validQuestionIds);
        var sanitizedFlags = (dto.FlaggedQuestionIds ?? new List<Guid>())
            .Where(validQuestionIds.Contains)
            .Distinct()
            .ToList();

        attempt.AnswersJson = JsonSerializer.Serialize(sanitizedAnswers);
        attempt.FlaggedQuestionIdsJson = JsonSerializer.Serialize(sanitizedFlags);
        attempt.CurrentQuestionIndex = Math.Clamp(dto.CurrentQuestionIndex, 0, Math.Max(0, exam.Questions.Count - 1));
        attempt.Version = Math.Max(attempt.Version + 1, dto.ClientSequence);
        attempt.UpdatedAt = now;

        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new InvalidOperationException("Phiên làm bài vừa được cập nhật ở một yêu cầu khác. Vui lòng thử lại.");
        }

        return new SaveExamAnswersResponseDto
        {
            AttemptId = attempt.Id,
            Version = attempt.Version,
            Status = attempt.Status,
            ExpiresAt = EnsureUtc(attempt.ExpiresAt),
            ServerNow = EnsureUtc(now),
            RemainingSeconds = Math.Max(0, (int)Math.Ceiling((attempt.ExpiresAt - now).TotalSeconds)),
            StaleIgnored = false,
        };
    }

    public async Task<StudentExamResultDto> SubmitAttemptAsync(Guid attemptId, Guid userId, SubmitExamAttemptRequestDto? dto, CancellationToken cancellationToken = default)
    {
        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = _dbContext.Database.IsRelational()
                ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
                : null;

            var attempt = await _dbContext.StudentExamAttempts
                .FirstOrDefaultAsync(a => a.Id == attemptId && a.UserId == userId, cancellationToken);
            if (attempt == null)
            {
                throw new KeyNotFoundException("Không tìm thấy lượt thi hợp lệ.");
            }

            var exam = await LoadExamWithQuestionsForAttemptAsync(attempt.ExamId, cancellationToken);
            if (exam == null)
            {
                throw new KeyNotFoundException("Không tìm thấy đề thi tương ứng.");
            }

            // Idempotent submission: if already finalized, return existing official result
            if (attempt.Status != "IN_PROGRESS" && attempt.SubmittedAt.HasValue)
            {
                if (transaction != null) await transaction.CommitAsync(cancellationToken);
                return BuildResultDto(attempt, exam, xpAwarded: 0);
            }

            var currentVersion = ComputeExamContentVersion(exam);
            if (!string.IsNullOrEmpty(attempt.ExamContentVersion) && attempt.ExamContentVersion != currentVersion)
            {
                throw new InvalidOperationException("Nội dung hoặc đáp án đề thi đã thay đổi trong lúc bạn đang làm bài. Vui lòng bắt đầu lượt thi mới.");
            }

            var now = DateTime.UtcNow;
            var isExpired = now > attempt.ExpiresAt;
            var effectiveSubmitTime = isExpired ? attempt.ExpiresAt : now;

            // Only accept client answers if still within server-side deadline
            var overrideAnswers = !isExpired ? dto?.Answers : null;
            if (!isExpired && dto?.FlaggedQuestionIds != null)
            {
                var validIds = exam.Questions.Select(q => q.Id).ToHashSet();
                attempt.FlaggedQuestionIdsJson = JsonSerializer.Serialize(dto.FlaggedQuestionIds.Where(validIds.Contains).Distinct().ToList());
            }

            var xpAwarded = await FinalizeAttemptInternalAsync(attempt, exam, overrideAnswers, effectiveSubmitTime, isExpired, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction != null) await transaction.CommitAsync(cancellationToken);

            return BuildResultDto(attempt, exam, xpAwarded);
        });
    }

    public async Task<StudentExamResultDto?> GetAttemptResultAsync(Guid attemptId, Guid userId, CancellationToken cancellationToken = default)
    {
        var attempt = await _dbContext.StudentExamAttempts
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == attemptId && a.UserId == userId, cancellationToken);
        if (attempt == null) return null;

        var exam = await LoadExamWithQuestionsForAttemptAsync(attempt.ExamId, cancellationToken);
        if (exam == null) return null;

        if (attempt.Status == "IN_PROGRESS")
        {
            if (DateTime.UtcNow > attempt.ExpiresAt)
            {
                // Auto-finalize expired attempt when student opens result
                return await SubmitAttemptAsync(attemptId, userId, null, cancellationToken);
            }
            throw new InvalidOperationException("Bạn cần nộp bài trước khi xem kết quả và đáp án chi tiết.");
        }

        return BuildResultDto(attempt, exam, xpAwarded: 0);
    }

    public async Task<PagedResponse<StudentExamHistoryItemDto>> GetMyAttemptsAsync(Guid userId, int page = 1, int pageSize = 20, CancellationToken cancellationToken = default)
    {
        var safePage = Math.Max(1, page);
        var safeSize = Math.Clamp(pageSize, 1, 100);

        var query = _dbContext.StudentExamAttempts
            .AsNoTracking()
            .Include(a => a.Exam)
            .Where(a => a.UserId == userId);

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(a => a.StartedAt)
            .Skip((safePage - 1) * safeSize)
            .Take(safeSize)
            .Select(a => new StudentExamHistoryItemDto
            {
                AttemptId = a.Id,
                ExamId = a.ExamId,
                ExamCode = a.Exam != null ? a.Exam.Code : string.Empty,
                ExamTitle = a.Exam != null ? a.Exam.Title : string.Empty,
                HskLevel = a.Exam != null ? a.Exam.HskLevel : 1,
                ExamType = a.Exam != null ? a.Exam.ExamType : "MOCK",
                Status = a.Status,
                Score = a.Score,
                MaxScore = a.MaxScore,
                PassingScore = a.Exam != null ? a.Exam.PassingScore : 0,
                IsPassed = a.IsPassed,
                TimeSpentSeconds = a.TimeSpentSeconds,
                CorrectCount = a.CorrectCount,
                IncorrectCount = a.IncorrectCount,
                UnansweredCount = a.UnansweredCount,
                StartedAt = EnsureUtc(a.StartedAt),
                ExpiresAt = EnsureUtc(a.ExpiresAt),
                SubmittedAt = EnsureUtc(a.SubmittedAt),
            })
            .ToListAsync(cancellationToken);

        return new PagedResponse<StudentExamHistoryItemDto>(items, totalCount, safePage, safeSize);
    }

    public async Task<string?> GetAuthorizedAttemptQuestionAudioUrlAsync(Guid attemptId, Guid questionId, Guid userId, CancellationToken cancellationToken = default)
    {
        var attempt = await _dbContext.StudentExamAttempts
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == attemptId && a.UserId == userId, cancellationToken);
        if (attempt == null) return null;

        var audioUrl = await _dbContext.ExamQuestions
            .AsNoTracking()
            .Where(q => q.Id == questionId && q.ExamId == attempt.ExamId)
            .Select(q => q.Exercise != null ? q.Exercise.AudioUrl : null)
            .FirstOrDefaultAsync(cancellationToken);

        return string.IsNullOrWhiteSpace(audioUrl) ? null : audioUrl.Trim();
    }

    private async Task<ExamEntity?> LoadPublishedExamWithQuestionsAsync(Guid examId, CancellationToken cancellationToken)
    {
        return await _dbContext.Exams
            .AsNoTracking()
            .Where(e => e.Id == examId && !e.IsDeleted && e.Status == "PUBLISHED")
            .Include(e => e.Questions.OrderBy(q => q.OrderIndex))
            .ThenInclude(q => q.Exercise)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private async Task<ExamEntity?> LoadExamWithQuestionsForAttemptAsync(Guid examId, CancellationToken cancellationToken)
    {
        return await _dbContext.Exams
            .AsNoTracking()
            .Where(e => e.Id == examId && !e.IsDeleted)
            .Include(e => e.Questions.OrderBy(q => q.OrderIndex))
            .ThenInclude(q => q.Exercise)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private static string ComputeExamContentVersion(ExamEntity exam)
    {
        var sb = new StringBuilder();
        sb.Append(exam.DurationMinutes).Append('|').Append(exam.PassingScore).Append('|');
        foreach (var q in exam.Questions.OrderBy(x => x.OrderIndex).ThenBy(x => x.Id))
        {
            sb.Append(q.Id).Append(':')
              .Append(q.ExerciseId).Append(':')
              .Append(q.Points).Append(':')
              .Append(q.Exercise?.Type).Append(':')
              .Append(q.Exercise?.OptionsJson).Append(':')
              .Append(q.Exercise?.CorrectOptionIndex).Append(':')
              .Append(q.Exercise?.CorrectAnswer).Append(':')
              .Append(q.Exercise?.AudioUrl).Append(';');
        }
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(sb.ToString()));
        return Convert.ToHexString(bytes);
    }

    private static Dictionary<string, StudentExamAnswerDto> SanitizeAnswers(
        Dictionary<string, StudentExamAnswerDto>? rawAnswers,
        HashSet<Guid> validQuestionIds)
    {
        var result = new Dictionary<string, StudentExamAnswerDto>();
        if (rawAnswers == null) return result;

        foreach (var kvp in rawAnswers)
        {
            if (!Guid.TryParse(kvp.Key, out var qId) || !validQuestionIds.Contains(qId) || kvp.Value == null)
            {
                continue;
            }
            var kind = string.Equals(kvp.Value.Kind, "text", StringComparison.OrdinalIgnoreCase) ? "text" : "option";
            result[qId.ToString()] = new StudentExamAnswerDto
            {
                Kind = kind,
                OptionIndex = kind == "option" ? kvp.Value.OptionIndex : null,
                TextValue = kind == "text" ? kvp.Value.TextValue?.Trim() : null,
            };
        }
        return result;
    }

    private static Dictionary<string, StudentExamAnswerDto> DeserializeAnswers(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new();
        try
        {
            return JsonSerializer.Deserialize<Dictionary<string, StudentExamAnswerDto>>(json) ?? new();
        }
        catch
        {
            return new();
        }
    }

    private static List<Guid> DeserializeFlags(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return new();
        try
        {
            return JsonSerializer.Deserialize<List<Guid>>(json) ?? new();
        }
        catch
        {
            return new();
        }
    }

    private static List<string> ParseOptions(string? optionsJson)
    {
        if (string.IsNullOrWhiteSpace(optionsJson)) return new();
        try
        {
            using var doc = JsonDocument.Parse(optionsJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Array) return new();
            var list = new List<string>();
            foreach (var item in doc.RootElement.EnumerateArray())
            {
                if (item.ValueKind == JsonValueKind.String)
                {
                    var val = item.GetString();
                    if (!string.IsNullOrEmpty(val)) list.Add(val);
                }
                else if (item.ValueKind == JsonValueKind.Number)
                {
                    list.Add(item.ToString());
                }
                else if (item.ValueKind == JsonValueKind.Object)
                {
                    if (item.TryGetProperty("text", out var textProp) || item.TryGetProperty("label", out textProp) || item.TryGetProperty("value", out textProp))
                    {
                        var val = textProp.ToString();
                        if (!string.IsNullOrEmpty(val)) list.Add(val);
                    }
                }
            }
            return list;
        }
        catch
        {
            return new();
        }
    }

    private static string NormalizeAnswerText(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        return string.Join(' ', value.Trim().ToLowerInvariant().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
    }

    private async Task<int> FinalizeAttemptInternalAsync(
        StudentExamAttempt attempt,
        ExamEntity exam,
        Dictionary<string, StudentExamAnswerDto>? overrideAnswers,
        DateTime submitTime,
        bool isExpired,
        CancellationToken cancellationToken)
    {
        var validQuestionIds = exam.Questions.Select(q => q.Id).ToHashSet();
        var answers = overrideAnswers != null && overrideAnswers.Count > 0
            ? SanitizeAnswers(overrideAnswers, validQuestionIds)
            : DeserializeAnswers(attempt.AnswersJson);

        attempt.AnswersJson = JsonSerializer.Serialize(answers);

        var orderedQuestions = exam.Questions.OrderBy(q => q.OrderIndex).ToList();
        var questionResults = new List<StudentExamQuestionResultDto>(orderedQuestions.Count);
        var totalScore = 0;
        var maxScore = 0;
        var correctCount = 0;
        var incorrectCount = 0;
        var unansweredCount = 0;

        foreach (var q in orderedQuestions)
        {
            maxScore += q.Points;
            var ex = q.Exercise;
            var options = ParseOptions(ex?.OptionsJson);
            answers.TryGetValue(q.Id.ToString(), out var studentAnswer);

            var type = (ex?.Type ?? string.Empty).Trim().ToLowerInvariant().Replace('_', '-');
            var isChoice = options.Count > 0 && (type == "multiple-choice" || type.StartsWith("listen") || ex?.CorrectOptionIndex != null);

            var studentLabel = string.Empty;
            if (studentAnswer != null)
            {
                if (studentAnswer.Kind == "option" && studentAnswer.OptionIndex.HasValue && studentAnswer.OptionIndex.Value >= 0 && studentAnswer.OptionIndex.Value < options.Count)
                {
                    studentLabel = options[studentAnswer.OptionIndex.Value];
                }
                else if (studentAnswer.Kind == "text")
                {
                    studentLabel = studentAnswer.TextValue?.Trim() ?? string.Empty;
                }
            }

            var correctLabel = isChoice && ex?.CorrectOptionIndex is int cIdx && cIdx >= 0 && cIdx < options.Count
                ? options[cIdx]
                : (ex?.CorrectAnswer?.Trim() ?? string.Empty);

            var isAnswered = !string.IsNullOrEmpty(studentLabel);
            bool isCorrect;
            if (!isAnswered)
            {
                isCorrect = false;
                unansweredCount++;
            }
            else if (isChoice)
            {
                isCorrect = studentAnswer?.Kind == "option" && studentAnswer.OptionIndex == ex?.CorrectOptionIndex;
            }
            else
            {
                isCorrect = studentAnswer?.Kind == "text"
                    && !string.IsNullOrWhiteSpace(ex?.CorrectAnswer)
                    && NormalizeAnswerText(studentAnswer.TextValue) == NormalizeAnswerText(ex.CorrectAnswer);
            }

            var earned = isCorrect ? q.Points : 0;
            if (isAnswered)
            {
                if (isCorrect) correctCount++;
                else incorrectCount++;
            }
            totalScore += earned;

            questionResults.Add(new StudentExamQuestionResultDto
            {
                QuestionId = q.Id,
                SectionName = q.SectionName,
                OrderIndex = q.OrderIndex,
                Points = q.Points,
                EarnedPoints = earned,
                Status = !isAnswered ? "unanswered" : (isCorrect ? "correct" : "incorrect"),
                ExerciseTitle = ex?.Title ?? string.Empty,
                ExerciseType = ex?.Type ?? string.Empty,
                PromptHanzi = ex?.PromptHanzi,
                PromptPinyin = ex?.PromptPinyin,
                PromptVietnamese = ex?.PromptVietnamese,
                AudioUrl = string.IsNullOrWhiteSpace(ex?.AudioUrl) ? null : ex.AudioUrl.Trim(),
                StudentAnswerLabel = studentLabel,
                CorrectOptionIndex = ex?.CorrectOptionIndex,
                CorrectAnswer = ex?.CorrectAnswer,
                CorrectAnswerLabel = correctLabel,
                Explanation = ex?.Explanation,
            });
        }

        attempt.Score = totalScore;
        attempt.MaxScore = maxScore;
        attempt.IsPassed = totalScore >= exam.PassingScore;
        attempt.CorrectCount = correctCount;
        attempt.IncorrectCount = incorrectCount;
        attempt.UnansweredCount = unansweredCount;
        attempt.TimeSpentSeconds = Math.Clamp((int)(submitTime - attempt.StartedAt).TotalSeconds, 0, Math.Max(60, exam.DurationMinutes * 60));
        attempt.Status = isExpired ? "EXPIRED" : "SUBMITTED";
        attempt.SubmittedAt = submitTime;
        attempt.UpdatedAt = DateTime.UtcNow;
        attempt.ResultSnapshotJson = JsonSerializer.Serialize(questionResults);

        return await SyncExamProgressAsync(attempt, exam, cancellationToken);
    }

    private async Task<int> SyncExamProgressAsync(StudentExamAttempt attempt, ExamEntity exam, CancellationToken cancellationToken)
    {
        var eventId = $"exam-attempt:{attempt.Id}";
        var alreadyAwarded = await _dbContext.StudentXpTransactions
            .AsNoTracking()
            .AnyAsync(e => e.UserId == attempt.UserId && e.EventId == eventId, cancellationToken);
        if (alreadyAwarded) return 0;

        var profile = await _dbContext.StudentLearningProfiles
            .FirstOrDefaultAsync(p => p.UserId == attempt.UserId, cancellationToken);
        if (profile == null)
        {
            profile = new StudentLearningProfile
            {
                UserId = attempt.UserId,
                CurrentLessonId = "lesson-1",
                XpTotal = 0,
                StreakDays = 0,
                LastActivityDate = string.Empty,
                TargetDailyMinutes = 30,
                TargetDailyXp = 50,
            };
            _dbContext.StudentLearningProfiles.Add(profile);
        }

        var xpAmount = attempt.IsPassed ? 50 : 20;
        var today = DateTime.UtcNow.ToString("yyyy-MM-dd");
        var yesterday = DateTime.UtcNow.AddDays(-1).ToString("yyyy-MM-dd");

        _dbContext.StudentXpTransactions.Add(new StudentXpTransaction
        {
            UserId = attempt.UserId,
            EventId = eventId,
            Amount = xpAmount,
            Source = "HSK_EXAM",
            Description = $"Hoàn thành đề thi {exam.Code}",
        });

        profile.XpTotal += xpAmount;
        if (profile.StreakDays == 0 || string.IsNullOrEmpty(profile.LastActivityDate))
        {
            profile.StreakDays = 1;
            profile.LastActivityDate = today;
        }
        else if (profile.LastActivityDate == yesterday)
        {
            profile.StreakDays += 1;
            profile.LastActivityDate = today;
        }
        else if (profile.LastActivityDate != today)
        {
            profile.StreakDays = 1;
            profile.LastActivityDate = today;
        }

        var daily = await _dbContext.StudentDailyActivities
            .FirstOrDefaultAsync(d => d.UserId == attempt.UserId && d.ActivityDate == today, cancellationToken);
        if (daily == null)
        {
            daily = new StudentDailyActivity
            {
                UserId = attempt.UserId,
                ActivityDate = today,
            };
            _dbContext.StudentDailyActivities.Add(daily);
        }
        daily.ExercisesCompleted += Math.Max(1, exam.Questions.Count);
        daily.Minutes += Math.Max(1, attempt.TimeSpentSeconds / 60);
        daily.XpEarned += xpAmount;

        return xpAmount;
    }

    private static DateTime EnsureUtc(DateTime value)
        => value.Kind == DateTimeKind.Utc ? value : DateTime.SpecifyKind(value, DateTimeKind.Utc);

    private static DateTime? EnsureUtc(DateTime? value)
        => value.HasValue ? EnsureUtc(value.Value) : null;

    private static StudentExamAttemptDto MapToAttemptDto(StudentExamAttempt attempt, ExamEntity exam, DateTime serverNow)
    {
        var remaining = attempt.Status == "IN_PROGRESS"
            ? Math.Max(0, (int)Math.Ceiling((attempt.ExpiresAt - serverNow).TotalSeconds))
            : 0;

        var runnerQuestions = exam.Questions
            .OrderBy(q => q.OrderIndex)
            .Select(q => new ExamRunnerQuestionDto
            {
                Id = q.Id,
                ExamId = q.ExamId,
                ExerciseId = q.ExerciseId,
                SectionName = q.SectionName,
                OrderIndex = q.OrderIndex,
                Points = q.Points,
                ExerciseTitle = q.Exercise?.Title ?? string.Empty,
                ExerciseType = q.Exercise?.Type ?? string.Empty,
                ExerciseSkill = q.Exercise?.Skill ?? string.Empty,
                HskLevel = q.Exercise?.HskLevel ?? exam.HskLevel,
                PromptHanzi = q.Exercise?.PromptHanzi,
                PromptPinyin = q.Exercise?.PromptPinyin,
                PromptVietnamese = q.Exercise?.PromptVietnamese,
                AudioUrl = string.IsNullOrWhiteSpace(q.Exercise?.AudioUrl) ? null : q.Exercise.AudioUrl.Trim(),
                OptionsJson = q.Exercise?.OptionsJson,
            })
            .ToList();

        return new StudentExamAttemptDto
        {
            AttemptId = attempt.Id,
            ExamId = exam.Id,
            ExamCode = exam.Code,
            ExamTitle = exam.Title,
            HskLevel = exam.HskLevel,
            ExamType = exam.ExamType,
            Description = exam.Description,
            Instructions = exam.Instructions,
            DurationMinutes = exam.DurationMinutes,
            PassingScore = exam.PassingScore,
            TotalPoints = exam.Questions.Sum(q => q.Points),
            Status = attempt.Status,
            ExamContentVersion = attempt.ExamContentVersion,
            Version = attempt.Version,
            StartedAt = EnsureUtc(attempt.StartedAt),
            ExpiresAt = EnsureUtc(attempt.ExpiresAt),
            ServerNow = EnsureUtc(serverNow),
            RemainingSeconds = remaining,
            SubmittedAt = EnsureUtc(attempt.SubmittedAt),
            CurrentQuestionIndex = attempt.CurrentQuestionIndex,
            FlaggedQuestionIds = DeserializeFlags(attempt.FlaggedQuestionIdsJson),
            Answers = DeserializeAnswers(attempt.AnswersJson),
            Questions = runnerQuestions,
        };
    }

    private static StudentExamResultDto BuildResultDto(StudentExamAttempt attempt, ExamEntity exam, int xpAwarded)
    {
        List<StudentExamQuestionResultDto> questions;
        if (!string.IsNullOrWhiteSpace(attempt.ResultSnapshotJson))
        {
            try
            {
                questions = JsonSerializer.Deserialize<List<StudentExamQuestionResultDto>>(attempt.ResultSnapshotJson) ?? new();
            }
            catch
            {
                questions = new();
            }
        }
        else
        {
            questions = new();
        }

        return new StudentExamResultDto
        {
            AttemptId = attempt.Id,
            ExamId = exam.Id,
            ExamCode = exam.Code,
            ExamTitle = exam.Title,
            HskLevel = exam.HskLevel,
            Status = attempt.Status,
            Score = attempt.Score,
            MaxScore = attempt.MaxScore,
            PassingScore = exam.PassingScore,
            IsPassed = attempt.IsPassed,
            TimeSpentSeconds = attempt.TimeSpentSeconds,
            CorrectCount = attempt.CorrectCount,
            IncorrectCount = attempt.IncorrectCount,
            UnansweredCount = attempt.UnansweredCount,
            StartedAt = EnsureUtc(attempt.StartedAt),
            ExpiresAt = EnsureUtc(attempt.ExpiresAt),
            SubmittedAt = EnsureUtc(attempt.SubmittedAt ?? attempt.ExpiresAt),
            XpAwarded = xpAwarded,
            Questions = questions,
        };
    }
}
