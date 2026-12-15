using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.AILearning.Services.Competency;
using ZhongWenHub.Business.QuestionBank.Helpers;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Content;

public sealed record LessonPracticeSubmission(Guid? AttemptId, int? SelectedIndex);
public sealed record LessonPracticeResult(Guid AttemptId, bool IsCorrect, int CorrectOptionIndex, string? Explanation);

public interface ILessonPracticeGradingService
{
    Task<LessonPracticeResult> SubmitAsync(Guid userId, Guid lessonId, Guid exerciseId,
        LessonPracticeSubmission submission, CancellationToken cancellationToken = default);
}

/// <summary>Grades a published, lesson-linked choice using the stored answer key.</summary>
public sealed class LessonPracticeGradingService(ApplicationDbContext db) : ILessonPracticeGradingService
{
    public async Task<LessonPracticeResult> SubmitAsync(Guid userId, Guid lessonId, Guid exerciseId,
        LessonPracticeSubmission submission, CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty || lessonId == Guid.Empty || exerciseId == Guid.Empty ||
            !submission.AttemptId.HasValue || submission.AttemptId.Value == Guid.Empty ||
            !submission.SelectedIndex.HasValue)
            throw new ArgumentException("Thiếu thông tin lượt luyện tập.");

        var attemptId = submission.AttemptId.Value;
        var selectedIndex = submission.SelectedIndex.Value;
        var exercise = await db.Exercises.AsNoTracking()
            .Include(e => e.Lesson).ThenInclude(l => l!.Course)
            .Include(e => e.Lesson).ThenInclude(l => l!.Unit)
            .FirstOrDefaultAsync(e => e.Id == exerciseId && e.LessonId == lessonId &&
                e.Status == "PUBLISHED" && e.Lesson != null && e.Lesson.Status == "PUBLISHED" &&
                e.Lesson.Course != null && e.Lesson.Course.Status == "PUBLISHED" &&
                (e.Lesson.Unit == null || e.Lesson.Unit.Status == "PUBLISHED"), cancellationToken);
        if (exercise == null) throw new KeyNotFoundException("Không tìm thấy câu hỏi đã phát hành trong bài học.");

        // Explicitly allow choice types only. NormalizeType otherwise defaults unknown types to choice.
        var type = exercise.Type?.Trim().ToLowerInvariant();
        if (type is not ("multiple-choice" or "mcq" or "meaning" or "choice" or "reading_comprehension"))
            throw new ArgumentException("Dạng câu hỏi này chưa hỗ trợ chấm tự động.");
        var options = QuestionValidationHelper.ParseOptions(exercise.OptionsJson);
        if (options.Count < 2 || !exercise.CorrectOptionIndex.HasValue ||
            exercise.CorrectOptionIndex.Value < 0 || exercise.CorrectOptionIndex.Value >= options.Count ||
            selectedIndex < 0 || selectedIndex >= options.Count)
            throw new ArgumentException("Lựa chọn hoặc đáp án câu hỏi không hợp lệ.");

        var category = CompetencyProfileService.NormalizeSkill(exercise.Skill);
        if (category is not ("vocabulary" or "grammar" or "reading" or "listening" or "hanzi" or "pinyin"))
            throw new ArgumentException("Kỹ năng câu hỏi chưa hỗ trợ chấm trong bài học.");

        // The caller's nonce is scoped to the authenticated user. The primary key enforces
        // idempotency even when two requests arrive together.
        var rowId = CreateAttemptRowId(userId, attemptId);
        var lessonKey = $"lesson:{lessonId:D}";
        var questionKey = exerciseId.ToString("D");
        var answer = selectedIndex.ToString(CultureInfo.InvariantCulture);
        var existing = await db.StudentPracticeAttempts.AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == rowId, cancellationToken);
        if (existing != null) return ReadExisting(existing, exercise.CorrectOptionIndex.Value, exercise.Explanation);

        var row = new StudentPracticeAttempt
        {
            Id = rowId,
            UserId = userId,
            ExerciseId = lessonKey,
            QuestionId = questionKey,
            KnowledgePointId = exercise.GrammarPointId?.ToString("D") ??
                exercise.VocabularyId?.ToString("D") ?? $"skill:{category}:hsk{exercise.HskLevel}",
            TopicTitle = string.IsNullOrWhiteSpace(exercise.Title) ? "Luyện tập bài học" :
                exercise.Title[..Math.Min(exercise.Title.Length, 200)],
            Category = category,
            HskLevel = Math.Clamp(exercise.HskLevel, 1, 6),
            UserAnswer = answer,
            IsCorrect = selectedIndex == exercise.CorrectOptionIndex.Value,
            AttemptedAt = DateTime.UtcNow,
        };
        db.StudentPracticeAttempts.Add(row);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // A simultaneous submission may have inserted the same primary key.
            db.Entry(row).State = EntityState.Detached;
            existing = await db.StudentPracticeAttempts.AsNoTracking()
                .FirstOrDefaultAsync(a => a.Id == rowId, cancellationToken);
            if (existing == null) throw;
            return ReadExisting(existing, exercise.CorrectOptionIndex.Value, exercise.Explanation);
        }
        return new LessonPracticeResult(attemptId, row.IsCorrect, exercise.CorrectOptionIndex.Value, exercise.Explanation);

        LessonPracticeResult ReadExisting(StudentPracticeAttempt saved, int correctOptionIndex, string? explanation)
        {
            if (saved.UserId != userId || saved.ExerciseId != lessonKey ||
                saved.QuestionId != questionKey || saved.UserAnswer != answer)
                throw new InvalidOperationException("Mã lượt luyện tập đã được dùng cho câu trả lời khác.");
            return new LessonPracticeResult(attemptId, saved.IsCorrect, correctOptionIndex, explanation);
        }
    }

    private static Guid CreateAttemptRowId(Guid userId, Guid attemptId)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes($"lesson-practice:{userId:D}:{attemptId:D}"));
        return new Guid(bytes.AsSpan(0, 16));
    }
}
