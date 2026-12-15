using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.AILearning.Services.Companion;

public sealed class AILearningCompanionService : IAILearningCompanionService
{
    private readonly ApplicationDbContext _dbContext;
    private readonly IAIProvider? _aiProvider;
    private readonly GeminiOptions _geminiOptions;
    private readonly IConfiguration _configuration;

    public AILearningCompanionService(
        ApplicationDbContext dbContext,
        IOptions<GeminiOptions> geminiOptions,
        IConfiguration configuration,
        IAIProvider? aiProvider = null)
    {
        _dbContext = dbContext;
        _geminiOptions = geminiOptions.Value;
        _configuration = configuration;
        _aiProvider = aiProvider;
    }

    public async Task<LearningCompanionResponseDto> GetRecommendationsAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        var todayStr = now.ToString("yyyy-MM-dd");

        var user = await _dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.DisplayName })
            .FirstOrDefaultAsync(cancellationToken);

        var profile = await _dbContext.StudentLearningProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

        var todayActivity = await _dbContext.StudentDailyActivities
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.UserId == userId && a.ActivityDate == todayStr, cancellationToken);

        var inProgressLesson = await (
            from lp in _dbContext.StudentLessonProgresses.AsNoTracking()
            join l in _dbContext.Lessons.AsNoTracking() on lp.LessonId equals l.Id.ToString()
            where lp.UserId == userId && lp.Status == "IN_PROGRESS" && l.Status == "PUBLISHED"
            orderby lp.UpdatedAt descending
            select new { l.Id, l.TitleVi, l.TitleZh }
        ).FirstOrDefaultAsync(cancellationToken);

        var dueSrsCount = await _dbContext.StudentVocabularyProgresses
            .AsNoTracking()
            .CountAsync(v => v.UserId == userId && v.NextReviewAt <= now, cancellationToken);

        var upcomingHomework = await (
            from m in _dbContext.TeachingClassMembers.AsNoTracking()
            join t in _dbContext.AssignmentTargets.AsNoTracking() on m.ClassId equals t.ClassId
            join a in _dbContext.TeachingAssignments.AsNoTracking() on t.AssignmentId equals a.Id
            where m.StudentId == userId && m.Status == "ACTIVE" && !m.TeachingClass.IsArchived
                  && (t.StudentId == null || t.StudentId == userId)
                  && a.Status == "PUBLISHED"
                  && t.DueDate.HasValue && t.DueDate.Value >= now
                  && !_dbContext.StudentAssignmentSubmissions.Any(s => s.AssignmentId == a.Id && s.StudentId == userId &&
                      (s.Status == "SUBMITTED" || s.Status == "GRADING" || s.Status == "GRADED" || s.Status == "LATE"))
            orderby t.DueDate ascending
            select new { a.Id, a.Title, DueAt = t.DueDate!.Value }
        ).FirstOrDefaultAsync(cancellationToken);

        var upcomingClass = await (
            from m in _dbContext.TeachingClassMembers.AsNoTracking()
            join s in _dbContext.TeachingClassSchedules.AsNoTracking() on m.ClassId equals s.ClassId
            join c in _dbContext.TeachingClasses.AsNoTracking() on m.ClassId equals c.Id
            where m.StudentId == userId && m.Status == "ACTIVE" && !c.IsArchived &&
                  s.Status == "SCHEDULED" && s.SessionDate >= now.Date
            orderby s.SessionDate ascending, s.StartTime ascending
            select new { c.Name, s.SessionDate, s.StartTime }
        ).FirstOrDefaultAsync(cancellationToken);

        var latestExam = await _dbContext.StudentExamAttempts
            .AsNoTracking()
            .Where(e => e.UserId == userId && e.Status == "SUBMITTED")
            .OrderByDescending(e => e.SubmittedAt)
            .Select(e => new { e.Score, e.MaxScore })
            .FirstOrDefaultAsync(cancellationToken);

        var candidates = new List<LearningCompanionRecommendationItemDto>();

        if (upcomingHomework != null)
        {
            candidates.Add(new LearningCompanionRecommendationItemDto(
                $"hw-{upcomingHomework.Id}",
                1,
                "HOMEWORK",
                $"Hoàn thành bài tập: {upcomingHomework.Title}",
                $"Hạn nộp vào {upcomingHomework.DueAt:dd/MM HH:mm} UTC.",
                "/homework"
            ));
        }

        if (dueSrsCount > 0)
        {
            candidates.Add(new LearningCompanionRecommendationItemDto(
                "srs-due",
                2,
                "VOCABULARY_SRS",
                $"Ôn tập {dueSrsCount} từ vựng đến hạn SRS",
                $"Bạn có {dueSrsCount} thẻ từ vựng cần ôn để giữ trí nhớ dài hạn.",
                "/vocabulary?mode=flashcard"
            ));
        }

        if (inProgressLesson != null)
        {
            candidates.Add(new LearningCompanionRecommendationItemDto(
                $"lesson-{inProgressLesson.Id}",
                3,
                "LESSON",
                $"Học tiếp bài: {inProgressLesson.TitleVi}",
                $"Bài {inProgressLesson.TitleZh} đang học dở.",
                $"/lesson/focus?id={inProgressLesson.Id}"
            ));
        }

        if (upcomingClass != null)
        {
            candidates.Add(new LearningCompanionRecommendationItemDto(
                "class-schedule",
                4,
                "CLASS_SCHEDULE",
                $"Chuẩn bị buổi học: {upcomingClass.Name}",
                $"Lịch học vào {upcomingClass.SessionDate:dd/MM} lúc {upcomingClass.StartTime:hh\\:mm}.",
                "/my-classes"
            ));
        }

        if (latestExam != null && latestExam.MaxScore > 0 && (double)latestExam.Score / latestExam.MaxScore < 0.7)
        {
            candidates.Add(new LearningCompanionRecommendationItemDto(
                "exam-review",
                5,
                "MOCK_EXAM",
                "Luyện lại đề thi thử HSK",
                $"Điểm bài thi gần nhất của bạn là {latestExam.Score}/{latestExam.MaxScore}.",
                "/mock-exams"
            ));
        }

        var dailyGoal = profile?.TargetDailyMinutes ?? 30;
        var todayMinutes = todayActivity?.Minutes ?? 0;
        if (candidates.Count < 3 && todayMinutes < dailyGoal)
        {
            candidates.Add(new LearningCompanionRecommendationItemDto(
                "daily-goal",
                6,
                "DAILY_GOAL",
                $"Hoàn thành mục tiêu {dailyGoal} phút hôm nay",
                $"Bạn đã học {todayMinutes}/{dailyGoal} phút trong ngày.",
                "/learning-path"
            ));
        }

        if (candidates.Count == 0)
        {
            candidates.Add(new LearningCompanionRecommendationItemDto(
                "explore-path",
                1,
                "CURRICULUM",
                "Khám phá lộ trình HSK",
                "Tiếp tục duy trì nhịp học đều đặn mỗi ngày.",
                "/learning-path"
            ));
        }

        var top3 = candidates
            .OrderBy(c => c.Priority)
            .Take(3)
            .ToList();

        var displayName = string.IsNullOrWhiteSpace(user?.DisplayName) ? "bạn" : user.DisplayName.Trim();
        var ruleGreeting = $"Chào {displayName}, hôm nay bạn đã học {todayMinutes}/{dailyGoal} phút.";
        var ruleAdvice = top3.Count > 0
            ? $"Ưu tiên hàng đầu: {top3[0].Title} ({top3[0].Reason})"
            : "Hãy duy trì thói quen học tiếng Trung mỗi ngày.";

        var (source, aiEnhanced, unavailableReason, greeting, advice) =
            await TryEnhanceWithRealAiAsync(ruleGreeting, ruleAdvice, top3, cancellationToken);

        return new LearningCompanionResponseDto(
            source,
            aiEnhanced,
            unavailableReason,
            greeting,
            advice,
            now,
            top3
        );
    }

    private async Task<(string Source, bool AiEnhanced, string? UnavailableReason, string Greeting, string Advice)>
        TryEnhanceWithRealAiAsync(
            string ruleGreeting,
            string ruleAdvice,
            IReadOnlyList<LearningCompanionRecommendationItemDto> top3,
            CancellationToken cancellationToken)
    {
        if (_aiProvider == null)
        {
            return ("RULE_BASED", false, "AI_PROVIDER_NOT_REGISTERED", ruleGreeting, ruleAdvice);
        }

        var configuredProvider = (_geminiOptions.Provider ?? "Gemini").Trim();
        if (string.Equals(configuredProvider, "Mock", StringComparison.OrdinalIgnoreCase))
        {
            // Never fall back to Mock provider for learning companion
            return ("RULE_BASED", false, "MOCK_PROVIDER_DISALLOWED", ruleGreeting, ruleAdvice);
        }

        var hasKey = !string.IsNullOrWhiteSpace(_geminiOptions.ApiKey)
                     || !string.IsNullOrWhiteSpace(_configuration["Gemini:ApiKey"])
                     || !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("GEMINI_API_KEY"));

        if (!hasKey && string.Equals(configuredProvider, "Gemini", StringComparison.OrdinalIgnoreCase))
        {
            return ("RULE_BASED", false, "AI_PROVIDER_KEY_MISSING", ruleGreeting, ruleAdvice);
        }

        try
        {
            var summaryContext = string.Join("; ", top3.Select(t => $"{t.Title} - {t.Reason}"));
            var response = await _aiProvider.GenerateContentAsync(new AIProviderRequest
            {
                Feature = "AI_COMPANION",
                SystemInstruction = "Bạn là trợ lý học tiếng Trung thân thiện. Chỉ diễn đạt lại lời chào và lời khuyên ngắn gọn bằng tiếng Việt dựa trên dữ liệu đã cung cấp; tuyệt đối không tự bịa điểm số hoặc thành tích.",
                UserPrompt = $"Dữ liệu thật: {ruleGreeting}. Gợi ý: {summaryContext}. Trả về JSON {{\"greeting\":\"...\",\"advice\":\"...\"}}.",
                ExpectJson = true,
                Temperature = 0.3,
                MaxOutputTokens = 200
            }, cancellationToken);

            if (!response.IsMock && !string.IsNullOrWhiteSpace(response.RawText))
            {
                using var doc = JsonDocument.Parse(response.RawText);
                var root = doc.RootElement;
                var aiGreeting = root.TryGetProperty("greeting", out var g) && !string.IsNullOrWhiteSpace(g.GetString())
                    ? g.GetString()!.Trim()
                    : ruleGreeting;
                var aiAdvice = root.TryGetProperty("advice", out var a) && !string.IsNullOrWhiteSpace(a.GetString())
                    ? a.GetString()!.Trim()
                    : ruleAdvice;
                return ("AI_ENHANCED", true, null, aiGreeting, aiAdvice);
            }
        }
        catch
        {
            // Fall back cleanly to rule-based recommendations
        }

        return ("RULE_BASED", false, "AI_PROVIDER_UNAVAILABLE", ruleGreeting, ruleAdvice);
    }
}
