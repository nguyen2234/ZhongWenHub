using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class StudentHomeworkService : IStudentHomeworkService
{
    private readonly ApplicationDbContext _context;
    private readonly ICurrentUserService _currentUserService;
    private readonly ILogger<StudentHomeworkService> _logger;
    private readonly INotificationService? _notificationService;

    public StudentHomeworkService(
        ApplicationDbContext context,
        ICurrentUserService currentUserService,
        ILogger<StudentHomeworkService> logger,
        INotificationService? notificationService = null)
    {
        _context = context;
        _currentUserService = currentUserService;
        _logger = logger;
        _notificationService = notificationService;
    }

    private Guid GetCurrentStudentIdOrThrow()
    {
        var id = _currentUserService.UserId;
        if (!id.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }
        return id.Value;
    }

    private async Task EnsureActiveClassMembershipAsync(Guid studentId, Guid classId, CancellationToken cancellationToken)
    {
        var isActive = await _context.TeachingClassMembers
            .AnyAsync(m => m.StudentId == studentId && m.ClassId == classId && m.Status == "ACTIVE", cancellationToken);
        if (!isActive)
        {
            throw new UnauthorizedAccessException("Bạn không còn quyền truy cập bài tập của lớp học này.");
        }
    }

    public async Task<IReadOnlyList<StudentHomeworkSummaryDto>> GetMyHomeworkListAsync(
        string? status = null,
        CancellationToken cancellationToken = default)
    {
        var studentId = GetCurrentStudentIdOrThrow();

        // Find classes where student is enrolled
        var enrolledClassIds = await _context.TeachingClassMembers
            .Where(m => m.StudentId == studentId && m.Status == "ACTIVE")
            .Select(m => m.ClassId)
            .ToListAsync(cancellationToken);

        if (enrolledClassIds.Count == 0)
        {
            return Array.Empty<StudentHomeworkSummaryDto>();
        }

        // Find assignment targets for these classes (class-wide or specifically targeted to this student)
        var targets = await _context.AssignmentTargets
            .Include(t => t.TeachingClass)
            .Include(t => t.Assignment)
                .ThenInclude(a => a.Questions)
            .Where(t => enrolledClassIds.Contains(t.ClassId) &&
                        (t.StudentId == null || t.StudentId == studentId) &&
                        (t.Assignment.Status == "PUBLISHED" || t.Assignment.Status == "CLOSED"))
            .ToListAsync(cancellationToken);

        // Deduplicate per assignment: prefer individual target (StudentId == studentId) over class-wide target
        var effectiveTargets = targets
            .GroupBy(t => t.AssignmentId)
            .Select(g => g.FirstOrDefault(t => t.StudentId == studentId) ?? g.First())
            .ToList();

        // Fetch student's submissions for these assignments
        var assignmentIds = effectiveTargets.Select(t => t.AssignmentId).Distinct().ToList();
        var submissions = await _context.StudentAssignmentSubmissions
            .Where(s => s.StudentId == studentId && assignmentIds.Contains(s.AssignmentId))
            .ToListAsync(cancellationToken);

        var list = new List<StudentHomeworkSummaryDto>();

        foreach (var target in effectiveTargets)
        {
            var assignment = target.Assignment;
            var asgnSubmissions = submissions.Where(s => s.AssignmentId == assignment.Id).ToList();
            var attemptsUsed = asgnSubmissions.Count;
            var maxScore = assignment.Questions.Sum(q => q.Points);

            string st = "NOT_STARTED";
            double? bestScore = null;
            bool? isPassed = null;
            Guid? lastSubId = null;

            if (asgnSubmissions.Count > 0)
            {
                var latest = asgnSubmissions.OrderByDescending(s => s.AttemptNumber).First();
                lastSubId = latest.Id;
                st = latest.Status;

                var publishedSubmissions = asgnSubmissions.Where(s => s.IsResultPublished).ToList();
                if (publishedSubmissions.Count > 0)
                {
                    bestScore = publishedSubmissions.Max(s => s.Score);
                    isPassed = bestScore >= assignment.PassingPoints;
                }
            }

            if (!string.IsNullOrWhiteSpace(status) && !string.Equals(st, status.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var retakeBonus = asgnSubmissions.Count(s => s.RetakeRequested);
            var effectiveMaxAttempts = assignment.MaxAttempts + retakeBonus;

            list.Add(new StudentHomeworkSummaryDto
            {
                AssignmentId = assignment.Id,
                Title = assignment.Title,
                Description = assignment.Description,
                HskLevelId = assignment.HskLevelId,
                ClassId = target.ClassId,
                ClassName = target.TeachingClass?.Name ?? string.Empty,
                DueDate = target.DueDate,
                TimeLimitMinutes = assignment.TimeLimitMinutes,
                MaxAttempts = effectiveMaxAttempts,
                AttemptsUsed = attemptsUsed,
                Status = st,
                BestScore = bestScore,
                MaxScore = maxScore,
                IsPassed = isPassed,
                LastSubmissionId = lastSubId,
            });
        }

        return list.OrderByDescending(h => h.DueDate ?? DateTime.MaxValue).ToList();
    }

    public async Task<StudentAssignmentTakingDto> StartHomeworkAttemptAsync(
        Guid assignmentId,
        CancellationToken cancellationToken = default)
    {
        var studentId = GetCurrentStudentIdOrThrow();

        // 1. Fetch assignment and targets
        var assignment = await _context.TeachingAssignments
            .Include(a => a.Questions)
            .Include(a => a.Targets)
            .FirstOrDefaultAsync(a => a.Id == assignmentId, cancellationToken);

        if (assignment == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy bài tập với mã {assignmentId}");
        }

        if (assignment.Status != "PUBLISHED")
        {
            throw new InvalidOperationException("Bài tập này hiện không mở để làm.");
        }

        // 2. Check student enrollment & target eligibility (class-wide or individual)
        var eligibleTargets = assignment.Targets
            .Where(t => t.StudentId == null || t.StudentId == studentId)
            .ToList();
        var targetClassIds = eligibleTargets.Select(t => t.ClassId).Distinct().ToList();
        var enrolledClassMember = await _context.TeachingClassMembers
            .FirstOrDefaultAsync(m => m.StudentId == studentId && m.Status == "ACTIVE" && targetClassIds.Contains(m.ClassId), cancellationToken);

        if (enrolledClassMember == null)
        {
            throw new UnauthorizedAccessException("Bạn không thuộc lớp học được giao bài tập này.");
        }

        var classId = enrolledClassMember.ClassId;
        var effectiveTarget = eligibleTargets.FirstOrDefault(t => t.ClassId == classId && t.StudentId == studentId)
            ?? eligibleTargets.FirstOrDefault(t => t.ClassId == classId && t.StudentId == null);

        if (effectiveTarget?.DueDate.HasValue == true && DateTime.UtcNow >= effectiveTarget.DueDate.Value)
        {
            throw new InvalidOperationException("Bài tập đã quá hạn nộp, không thể bắt đầu hoặc tiếp tục làm bài.");
        }

        // 3. Wrap active lookup + attempt creation in execution strategy & transaction
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = _context.Database.IsRelational()
                ? await _context.Database.BeginTransactionAsync(cancellationToken)
                : null;

            var inProgress = await _context.StudentAssignmentSubmissions
                .FirstOrDefaultAsync(s => s.AssignmentId == assignmentId && s.StudentId == studentId && s.Status == "IN_PROGRESS", cancellationToken);

            if (inProgress != null)
            {
                if (transaction != null) await transaction.CommitAsync(cancellationToken);
                return MapToTakingDto(assignment, inProgress);
            }

            // 4. Check attempts (including any teacher-granted retake bonus)
            var completedAttempts = await _context.StudentAssignmentSubmissions
                .CountAsync(s => s.AssignmentId == assignmentId && s.StudentId == studentId && s.Status != "IN_PROGRESS", cancellationToken);

            var retakeBonus = await _context.StudentAssignmentSubmissions
                .CountAsync(s => s.AssignmentId == assignmentId && s.StudentId == studentId && s.RetakeRequested, cancellationToken);

            var effectiveMaxAttempts = assignment.MaxAttempts + retakeBonus;
            if (completedAttempts >= effectiveMaxAttempts)
            {
                throw new InvalidOperationException($"Bạn đã hoàn thành tối đa {effectiveMaxAttempts} lượt làm bài cho phép.");
            }

            // 5. Create new submission
            var submission = new StudentAssignmentSubmission
            {
                AssignmentId = assignmentId,
                StudentId = studentId,
                ClassId = classId,
                AttemptNumber = completedAttempts + 1,
                StartedAt = DateTime.UtcNow,
                Status = "IN_PROGRESS",
                Score = 0,
                MaxScore = assignment.Questions.Sum(q => q.Points),
                StudentAnswersJson = "[]",
                DraftVersion = 0,
            };

            _context.StudentAssignmentSubmissions.Add(submission);
            try
            {
                await _context.SaveChangesAsync(cancellationToken);
                if (transaction != null) await transaction.CommitAsync(cancellationToken);
                return MapToTakingDto(assignment, submission);
            }
            catch (DbUpdateException)
            {
                // Concurrent start race condition caught by filtered unique index
                _context.Entry(submission).State = EntityState.Detached;
                var existing = await _context.StudentAssignmentSubmissions
                    .AsNoTracking()
                    .FirstOrDefaultAsync(s => s.AssignmentId == assignmentId && s.StudentId == studentId && s.Status == "IN_PROGRESS", cancellationToken);
                if (existing != null)
                {
                    if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                    return MapToTakingDto(assignment, existing);
                }
                throw;
            }
        });
    }

    public async Task<SaveHomeworkDraftResponseDto> SaveHomeworkDraftAsync(
        Guid submissionId,
        SaveHomeworkDraftDto dto,
        CancellationToken cancellationToken = default)
    {
        var studentId = GetCurrentStudentIdOrThrow();

        var submission = await _context.StudentAssignmentSubmissions
            .Include(s => s.Assignment)
                .ThenInclude(a => a.Questions)
            .Include(s => s.Assignment)
                .ThenInclude(a => a.Targets)
            .FirstOrDefaultAsync(s => s.Id == submissionId, cancellationToken);

        if (submission == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy phiên làm bài {submissionId}");
        }

        if (submission.StudentId != studentId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền lưu bản nháp cho bài làm này.");
        }

        await EnsureActiveClassMembershipAsync(studentId, submission.ClassId, cancellationToken);

        if (submission.Status != "IN_PROGRESS")
        {
            throw new InvalidOperationException("Bài tập này đã được nộp trước đó, không thể lưu bản nháp.");
        }

        var assignment = submission.Assignment;
        var effectiveTarget = assignment.Targets.FirstOrDefault(t => t.ClassId == submission.ClassId && t.StudentId == studentId)
            ?? assignment.Targets.FirstOrDefault(t => t.ClassId == submission.ClassId && t.StudentId == null);
        var nowUtc = DateTime.UtcNow;

        if (effectiveTarget?.DueDate.HasValue == true && nowUtc >= effectiveTarget.DueDate.Value)
        {
            throw new InvalidOperationException("Bài tập đã quá hạn nộp, không thể lưu bản nháp.");
        }

        if (dto.ClientSequence < submission.DraftVersion || (dto.ClientSequence == submission.DraftVersion && submission.DraftVersion > 0))
        {
            return new SaveHomeworkDraftResponseDto
            {
                SubmissionId = submission.Id,
                DraftVersion = submission.DraftVersion,
                SavedAt = submission.UpdatedAt ?? submission.StartedAt,
                StaleIgnored = true,
            };
        }

        var validQuestionIds = assignment.Questions.Select(q => q.Id).ToHashSet();
        var sanitizedAnswers = (dto.Answers ?? new List<StudentAnswerItemDto>())
            .Where(a => validQuestionIds.Contains(a.QuestionId))
            .GroupBy(a => a.QuestionId)
            .Select(g => g.Last())
            .ToList();

        submission.StudentAnswersJson = JsonSerializer.Serialize(sanitizedAnswers);
        submission.TimeSpentSeconds = Math.Max(submission.TimeSpentSeconds, Math.Max(0, dto.TimeSpentSeconds));
        submission.DraftVersion = Math.Max(submission.DraftVersion + 1, dto.ClientSequence);
        submission.UpdatedAt = nowUtc;

        try
        {
            await _context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            _context.ChangeTracker.Clear();
            var latest = await _context.StudentAssignmentSubmissions
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == submissionId && s.StudentId == studentId, cancellationToken);

            if (latest == null)
            {
                throw new KeyNotFoundException($"Không tìm thấy phiên làm bài {submissionId}");
            }

            if (latest.Status != "IN_PROGRESS")
            {
                throw new DbUpdateConcurrencyException("Bài tập đã được nộp ở một phiên khác, không thể lưu thêm bản nháp.");
            }

            if (dto.ClientSequence <= latest.DraftVersion)
            {
                return new SaveHomeworkDraftResponseDto
                {
                    SubmissionId = latest.Id,
                    DraftVersion = latest.DraftVersion,
                    SavedAt = latest.UpdatedAt ?? latest.StartedAt,
                    StaleIgnored = true,
                };
            }

            throw new DbUpdateConcurrencyException("Bản nháp vừa được cập nhật từ một tab hoặc thiết bị khác. Vui lòng thử lại.");
        }

        return new SaveHomeworkDraftResponseDto
        {
            SubmissionId = submission.Id,
            DraftVersion = submission.DraftVersion,
            SavedAt = nowUtc,
            StaleIgnored = false,
        };
    }

    public async Task<StudentHomeworkResultDto> SubmitHomeworkAsync(
        Guid submissionId,
        SubmitHomeworkDto dto,
        CancellationToken cancellationToken = default)
    {
        var studentId = GetCurrentStudentIdOrThrow();
        var strategy = _context.Database.CreateExecutionStrategy();

        var submittedSubmissionId = await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = _context.Database.IsRelational()
                ? await _context.Database.BeginTransactionAsync(cancellationToken)
                : null;

            var submission = await _context.StudentAssignmentSubmissions
                .Include(s => s.Assignment)
                    .ThenInclude(a => a.Questions)
                .Include(s => s.Assignment)
                    .ThenInclude(a => a.Targets)
                .FirstOrDefaultAsync(s => s.Id == submissionId, cancellationToken);

            if (submission == null)
            {
                throw new KeyNotFoundException($"Không tìm thấy phiên làm bài {submissionId}");
            }

            if (submission.StudentId != studentId)
            {
                throw new UnauthorizedAccessException("Bạn không có quyền nộp bài này.");
            }

            await EnsureActiveClassMembershipAsync(studentId, submission.ClassId, cancellationToken);

            // Idempotent retry: already submitted/graded -> return existing result without re-grading, double-counting, or re-notifying
            if (submission.Status != "IN_PROGRESS")
            {
                if (transaction != null) await transaction.CommitAsync(cancellationToken);
                return (SubmissionId: submission.Id, NewlySubmitted: false, Assignment: submission.Assignment);
            }

            var assignment = submission.Assignment;
            var effectiveTarget = assignment.Targets.FirstOrDefault(t => t.ClassId == submission.ClassId && t.StudentId == studentId)
                ?? assignment.Targets.FirstOrDefault(t => t.ClassId == submission.ClassId && t.StudentId == null);
            var nowUtc = DateTime.UtcNow;

            if (effectiveTarget?.DueDate.HasValue == true && nowUtc >= effectiveTarget.DueDate.Value)
            {
                throw new InvalidOperationException("Bài tập đã quá hạn nộp, hệ thống không chấp nhận nộp bài sau thời hạn.");
            }

            var validQuestionIds = assignment.Questions.Select(q => q.Id).ToHashSet();
            var sanitizedAnswers = (dto.Answers ?? new List<StudentAnswerItemDto>())
                .Where(a => validQuestionIds.Contains(a.QuestionId))
                .GroupBy(a => a.QuestionId)
                .Select(g => g.Last())
                .ToList();

            submission.SubmittedAt = nowUtc;
            submission.TimeSpentSeconds = Math.Max(submission.TimeSpentSeconds, Math.Max(0, dto.TimeSpentSeconds));
            submission.StudentAnswersJson = JsonSerializer.Serialize(sanitizedAnswers);
            submission.UpdatedAt = nowUtc;

            // Auto-grade objective questions (teacher confirmation still required before publishing)
            double totalEarned = 0;
            double maxScore = 0;
            bool hasEssay = false;

            var answerMap = sanitizedAnswers.ToDictionary(a => a.QuestionId, a => a);

            foreach (var q in assignment.Questions)
            {
                maxScore += q.Points;
                answerMap.TryGetValue(q.Id, out var ans);
                var studentAns = ans?.SelectedOption ?? ans?.TextAnswer;

                if (q.QuestionType.Equals("ESSAY", StringComparison.OrdinalIgnoreCase))
                {
                    hasEssay = true;
                }
                else
                {
                    if (AssignmentAnswerEvaluator.IsCorrect(q.QuestionType, q.CorrectAnswer, q.OptionsJson, studentAns, q.Id))
                    {
                        totalEarned += q.Points;
                    }
                }
            }

            double finalScore = maxScore > 0 ? (totalEarned / maxScore) * 100.0 : 0.0;
            submission.Status = hasEssay ? "GRADING" : "GRADED";
            submission.Score = Math.Round(finalScore, 1);
            submission.MaxScore = 100.0;
            submission.IsPassed = submission.Score >= assignment.PassingPoints;

            // Update student's completed assignments count in class
            var member = await _context.TeachingClassMembers
                .FirstOrDefaultAsync(m => m.ClassId == submission.ClassId && m.StudentId == studentId, cancellationToken);

            if (member != null)
            {
                var priorCount = await _context.StudentAssignmentSubmissions
                    .CountAsync(s => s.ClassId == submission.ClassId
                        && s.StudentId == studentId
                        && s.Id != submission.Id
                        && (s.Status == "SUBMITTED" || s.Status == "GRADED" || s.Status == "GRADING"), cancellationToken);
                member.CompletedAssignmentsCount = priorCount + 1;
            }

            try
            {
                await _context.SaveChangesAsync(cancellationToken);
                if (transaction != null) await transaction.CommitAsync(cancellationToken);
                return (SubmissionId: submission.Id, NewlySubmitted: true, Assignment: assignment);
            }
            catch (DbUpdateConcurrencyException)
            {
                if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                _context.ChangeTracker.Clear();

                var winner = await _context.StudentAssignmentSubmissions
                    .AsNoTracking()
                    .FirstOrDefaultAsync(s => s.Id == submissionId && s.StudentId == studentId, cancellationToken);
                if (winner != null && winner.Status != "IN_PROGRESS")
                {
                    return (SubmissionId: winner.Id, NewlySubmitted: false, Assignment: assignment);
                }
                throw;
            }
        });

        if (submittedSubmissionId.NewlySubmitted && _notificationService != null)
        {
            await _notificationService.CreateIdempotentNotificationAsync(
                submittedSubmissionId.Assignment.TeacherId,
                $"homework-submitted:{submittedSubmissionId.SubmissionId}",
                "Học viên nộp bài tập",
                $"Học viên vừa nộp bài tập \"{submittedSubmissionId.Assignment.Title}\".",
                "INFO",
                "/management/teacher/assignments",
                cancellationToken);
        }

        return await GetHomeworkResultAsync(submittedSubmissionId.SubmissionId, cancellationToken);
    }

    public async Task<StudentHomeworkResultDto> GetHomeworkResultAsync(
        Guid submissionId,
        CancellationToken cancellationToken = default)
    {
        var studentId = GetCurrentStudentIdOrThrow();

        var submission = await _context.StudentAssignmentSubmissions
            .Include(s => s.Assignment)
                .ThenInclude(a => a.Questions)
            .FirstOrDefaultAsync(s => s.Id == submissionId, cancellationToken);

        if (submission == null)
        {
            throw new KeyNotFoundException($"Không tìm thấy bài làm với mã {submissionId}");
        }

        if (submission.StudentId != studentId)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền xem kết quả bài làm này.");
        }

        await EnsureActiveClassMembershipAsync(studentId, submission.ClassId, cancellationToken);

        var assignment = submission.Assignment;
        var isPublished = submission.IsResultPublished;
        var showReview = isPublished && assignment.ShowCorrectAnswers && (submission.Status == "GRADED" || submission.Status == "SUBMITTED");

        List<QuestionReviewItemDto>? reviewQuestions = null;

        if (showReview)
        {
            List<StudentAnswerItemDto> answers = new();
            try
            {
                answers = JsonSerializer.Deserialize<List<StudentAnswerItemDto>>(submission.StudentAnswersJson) ?? new();
            }
            catch { }

            var answerMap = answers.ToDictionary(a => a.QuestionId, a => a);
            var savedQuestionGrades = new Dictionary<Guid, double>();
            if (!string.IsNullOrWhiteSpace(submission.QuestionGradesJson))
            {
                try
                {
                    var parsed = JsonSerializer.Deserialize<List<QuestionGradeInputDto>>(submission.QuestionGradesJson);
                    if (parsed != null)
                    {
                        foreach (var qg in parsed)
                        {
                            savedQuestionGrades[qg.QuestionId] = qg.PointsEarned;
                        }
                    }
                }
                catch { }
            }

            reviewQuestions = new List<QuestionReviewItemDto>();

            foreach (var q in assignment.Questions.OrderBy(q => q.OrderIndex))
            {
                answerMap.TryGetValue(q.Id, out var ans);
                var studentAns = ans?.SelectedOption ?? ans?.TextAnswer;
                var isCorrect = AssignmentAnswerEvaluator.IsCorrect(q.QuestionType, q.CorrectAnswer, q.OptionsJson, studentAns, q.Id);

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

                var pointsEarned = savedQuestionGrades.TryGetValue(q.Id, out var savedPts)
                    ? savedPts
                    : (isCorrect ? q.Points : 0);

                reviewQuestions.Add(new QuestionReviewItemDto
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
        }

        return new StudentHomeworkResultDto
        {
            SubmissionId = submission.Id,
            AssignmentId = assignment.Id,
            AssignmentTitle = assignment.Title,
            Score = isPublished ? submission.Score : 0,
            MaxScore = submission.MaxScore,
            IsPassed = isPublished && submission.IsPassed,
            Status = submission.Status,
            TimeSpentSeconds = submission.TimeSpentSeconds,
            SubmittedAt = submission.SubmittedAt ?? submission.StartedAt,
            FeedbackNote = isPublished ? submission.FeedbackNote : null,
            ShowReview = showReview,
            ReviewQuestions = isPublished ? reviewQuestions : null,
        };
    }

    private static StudentAssignmentTakingDto MapToTakingDto(TeachingAssignment assignment, StudentAssignmentSubmission submission)
    {
        var questions = assignment.Questions.OrderBy(q => q.OrderIndex).Select(q =>
        {
            List<string>? opts = null;
            if (!string.IsNullOrWhiteSpace(q.OptionsJson))
            {
                try { opts = JsonSerializer.Deserialize<List<string>>(q.OptionsJson); } catch { }
            }
            if (q.QuestionType.Equals("TRUE_FALSE", StringComparison.OrdinalIgnoreCase))
                opts = AssignmentAnswerEvaluator.TryTrueFalseChoices(q.CorrectAnswer, q.OptionsJson, out var choices, out _) ? choices : [];
            var sentenceTokens = q.QuestionType.Equals("SENTENCE_ORDER", StringComparison.OrdinalIgnoreCase)
                ? AssignmentStructuredQuestions.SentenceTokens(q.Id, q.CorrectAnswer, q.OptionsJson) : null;
            var matchingData = q.QuestionType.Equals("MATCHING", StringComparison.OrdinalIgnoreCase)
                ? AssignmentStructuredQuestions.MatchingData(q.Id, q.CorrectAnswer, q.OptionsJson) : null;
            if (q.QuestionType.Equals("SENTENCE_ORDER", StringComparison.OrdinalIgnoreCase)
                || q.QuestionType.Equals("MATCHING", StringComparison.OrdinalIgnoreCase)) opts = null;

            return new StudentTakingQuestionDto
            {
                Id = q.Id,
                Prompt = q.Prompt,
                QuestionType = q.QuestionType,
                Options = opts,
                SentenceTokens = sentenceTokens,
                MatchingData = matchingData,
                Points = q.Points,
                OrderIndex = q.OrderIndex,
            };
        }).ToList();

        if (assignment.ShuffleQuestions)
        {
            var rng = new Random();
            questions = questions.OrderBy(_ => rng.Next()).ToList();
        }

        List<StudentAnswerItemDto> draftAnswers = new();
        if (!string.IsNullOrWhiteSpace(submission.StudentAnswersJson))
        {
            try
            {
                draftAnswers = JsonSerializer.Deserialize<List<StudentAnswerItemDto>>(submission.StudentAnswersJson) ?? new();
            }
            catch { }
        }

        return new StudentAssignmentTakingDto
        {
            SubmissionId = submission.Id,
            AssignmentId = assignment.Id,
            Title = assignment.Title,
            Description = assignment.Description,
            TimeLimitMinutes = assignment.TimeLimitMinutes,
            MaxAttempts = assignment.MaxAttempts,
            AttemptNumber = submission.AttemptNumber,
            StartedAt = DateTime.SpecifyKind(submission.StartedAt, DateTimeKind.Utc),
            TotalPoints = assignment.Questions.Sum(q => q.Points),
            DraftVersion = submission.DraftVersion,
            TimeSpentSeconds = submission.TimeSpentSeconds,
            DraftAnswers = draftAnswers,
            Questions = questions,
        };
    }
}
