using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Teacher.Services;

public class TeacherAnalyticsService : ITeacherAnalyticsService
{
    private readonly ApplicationDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;
    private readonly IAIProvider _aiProvider;
    private readonly IAIUsageLogger _aiUsageLogger;
    private readonly INotificationService? _notificationService;
    private readonly ILogger<TeacherAnalyticsService>? _logger;

    public TeacherAnalyticsService(
        ApplicationDbContext dbContext,
        ICurrentUserService currentUserService,
        IAIProvider aiProvider,
        IAIUsageLogger aiUsageLogger,
        INotificationService? notificationService = null,
        ILogger<TeacherAnalyticsService>? logger = null)
    {
        _dbContext = dbContext;
        _currentUserService = currentUserService;
        _aiProvider = aiProvider;
        _aiUsageLogger = aiUsageLogger;
        _notificationService = notificationService;
        _logger = logger;
    }

    private (Guid UserId, bool IsAdmin) GetCurrentUserInfo()
    {
        if (!_currentUserService.IsAuthenticated || !_currentUserService.UserId.HasValue)
        {
            throw new UnauthorizedAccessException("Người dùng chưa được xác thực.");
        }

        return (_currentUserService.UserId.Value, _currentUserService.Roles.Contains(RoleConstants.Admin));
    }

    public async Task<StudentLearningAnalyticsDto> GetStudentAnalyticsAsync(
        Guid studentId,
        DateTime? from = null,
        DateTime? to = null,
        bool includeAi = false,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var (fromUtc, toUtc) = ResolveWindow(from, to);

        var teacherClassQuery = _dbContext.TeachingClasses.AsNoTracking().Where(c => !c.IsArchived);
        if (!isAdmin) teacherClassQuery = teacherClassQuery.Where(c => c.TeacherId == userId);
        var teacherClassIds = await teacherClassQuery.Select(c => c.Id).ToListAsync(cancellationToken);

        var memberships = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.Student)
            .Where(m => m.StudentId == studentId && teacherClassIds.Contains(m.ClassId))
            .ToListAsync(cancellationToken);

        if (memberships.Count == 0)
        {
            throw new UnauthorizedAccessException("Bạn không có quyền phân tích học sinh này.");
        }

        var studentClassIds = memberships.Select(m => m.ClassId).Distinct().ToList();
        var studentName = string.IsNullOrWhiteSpace(memberships[0].Student?.DisplayName)
            ? (memberships[0].Student?.UserName ?? "Học viên")
            : memberships[0].Student!.DisplayName;

        var eligibleAssignmentIds = await _dbContext.AssignmentTargets
            .AsNoTracking()
            .Include(t => t.Assignment)
            .Where(t => studentClassIds.Contains(t.ClassId)
                && (t.StudentId == null || t.StudentId == studentId)
                && (t.Assignment.Status == "PUBLISHED" || t.Assignment.Status == "CLOSED")
                && t.AssignedAt <= toUtc)
            .Select(t => t.AssignmentId)
            .Distinct()
            .ToListAsync(cancellationToken);

        var assignedCount = eligibleAssignmentIds.Count;
        var eligibleSet = new HashSet<Guid>(eligibleAssignmentIds);

        var submissions = await _dbContext.StudentAssignmentSubmissions
            .AsNoTracking()
            .Include(s => s.Assignment)
            .Where(s => s.StudentId == studentId && studentClassIds.Contains(s.ClassId) && s.Status != "IN_PROGRESS")
            .Where(s => (s.SubmittedAt ?? s.CreatedAt) >= fromUtc && (s.SubmittedAt ?? s.CreatedAt) <= toUtc)
            .OrderBy(s => s.SubmittedAt ?? s.CreatedAt)
            .ToListAsync(cancellationToken);

        var graded = submissions.Where(s => s.Status == "GRADED" && s.IsResultPublished && s.MaxScore > 0).ToList();
        var distinctSubmitted = submissions.Where(s => eligibleSet.Contains(s.AssignmentId)).Select(s => s.AssignmentId).Distinct().Count();
        var completionRate = assignedCount > 0 ? Math.Min(100.0, Math.Round((double)distinctSubmitted / assignedCount * 100.0, 1)) : 0.0;

        double? avgScore = graded.Count > 0 ? Math.Round(graded.Average(s => (s.Score / s.MaxScore) * 100.0), 1) : null;
        double? passRate = graded.Count > 0 ? Math.Round((double)graded.Count(s => s.IsPassed) / graded.Count * 100.0, 1) : null;

        var attendances = await _dbContext.TeachingClassAttendances
            .AsNoTracking()
            .Where(a => a.StudentId == studentId && studentClassIds.Contains(a.ClassId) && a.AttendanceDate >= fromUtc && a.AttendanceDate <= toUtc)
            .ToListAsync(cancellationToken);

        double? attRate = attendances.Count > 0
            ? Math.Round((double)attendances.Count(a => a.Status == "PRESENT" || a.Status == "LATE" || a.Status == "EXCUSED") / attendances.Count * 100.0, 1)
            : null;

        var trend = graded.Select(s => new ScoreTrendPointDto
        {
            Date = (s.SubmittedAt ?? s.CreatedAt).ToString("yyyy-MM-dd"),
            Title = s.Assignment?.Title ?? "Bài tập",
            ScorePercent = Math.Round((s.Score / s.MaxScore) * 100.0, 1)
        }).ToList();

        var insufficient = graded.Count < 2;
        var reason = insufficient ? $"Cần ít nhất 2 bài đã chấm trong khoảng thời gian để phân tích (hiện có {graded.Count})." : null;

        var result = new StudentLearningAnalyticsDto
        {
            StudentId = studentId,
            StudentName = studentName,
            FromUtc = fromUtc,
            ToUtc = toUtc,
            AssignedCount = assignedCount,
            SubmissionCount = submissions.Count,
            GradedCount = graded.Count,
            CompletionRate = completionRate,
            AverageScorePercent = avgScore,
            PassRate = passRate,
            AttendanceRate = attRate,
            ScoreTrend = trend,
            InsufficientData = insufficient,
            InsufficientDataReason = reason,
            InterpretationStatus = insufficient ? "INSUFFICIENT_DATA" : "SKIPPED"
        };

        if (includeAi && !insufficient)
        {
            var anonymizedPrompt = $"Chỉ số học tập (đã ẩn danh):\n- Số bài giao: {assignedCount}\n- Số bài nộp: {submissions.Count} (tỷ lệ hoàn thành: {completionRate}%)\n- Số bài đã chấm: {graded.Count}\n- Điểm trung bình: {avgScore}%\n- Tỷ lệ đạt: {passRate}%\n- Chuyên cần: {(attRate.HasValue ? attRate + "%" : "Không có dữ liệu")}\n- Xu hướng điểm (%): {string.Join(", ", trend.Select(t => t.ScorePercent))}";
            await TryPopulateAIInterpretationAsync(userId, anonymizedPrompt, result, cancellationToken);
        }

        return result;
    }

    public async Task<ClassLearningAnalyticsDto> GetClassAnalyticsAsync(
        Guid classId,
        DateTime? from = null,
        DateTime? to = null,
        bool includeAi = false,
        CancellationToken cancellationToken = default)
    {
        var (userId, isAdmin) = GetCurrentUserInfo();
        var (fromUtc, toUtc) = ResolveWindow(from, to);

        var cls = await _dbContext.TeachingClasses
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == classId && !c.IsArchived, cancellationToken);

        if (cls == null) throw new KeyNotFoundException("Không tìm thấy lớp học.");
        if (!isAdmin && cls.TeacherId != userId) throw new UnauthorizedAccessException("Bạn không có quyền phân tích lớp học này.");

        var members = await _dbContext.TeachingClassMembers
            .AsNoTracking()
            .Include(m => m.Student)
            .Where(m => m.ClassId == classId && m.Status == "ACTIVE")
            .ToListAsync(cancellationToken);

        var submissions = await _dbContext.StudentAssignmentSubmissions
            .AsNoTracking()
            .Where(s => s.ClassId == classId && s.Status != "IN_PROGRESS")
            .Where(s => (s.SubmittedAt ?? s.CreatedAt) >= fromUtc && (s.SubmittedAt ?? s.CreatedAt) <= toUtc)
            .ToListAsync(cancellationToken);

        var graded = submissions.Where(s => s.Status == "GRADED" && s.IsResultPublished && s.MaxScore > 0).ToList();
        double? avgScore = graded.Count > 0 ? Math.Round(graded.Average(s => (s.Score / s.MaxScore) * 100.0), 1) : null;
        double? passRate = graded.Count > 0 ? Math.Round((double)graded.Count(s => s.IsPassed) / graded.Count * 100.0, 1) : null;

        var eligibleClassAssignmentIds = await _dbContext.AssignmentTargets
            .AsNoTracking()
            .Include(t => t.Assignment)
            .Where(t => t.ClassId == classId
                && (t.Assignment.Status == "PUBLISHED" || t.Assignment.Status == "CLOSED")
                && t.AssignedAt <= toUtc)
            .Select(t => t.AssignmentId)
            .Distinct()
            .ToListAsync(cancellationToken);

        var activeMemberIds = new HashSet<Guid>(members.Select(m => m.StudentId));
        var eligibleSet = new HashSet<Guid>(eligibleClassAssignmentIds);
        var expectedPairs = members.Count * eligibleClassAssignmentIds.Count;
        var distinctCompletedPairs = submissions
            .Where(s => activeMemberIds.Contains(s.StudentId) && eligibleSet.Contains(s.AssignmentId))
            .Select(s => new { s.StudentId, s.AssignmentId })
            .Distinct()
            .Count();
        var completionRate = expectedPairs > 0 ? Math.Min(100.0, Math.Round((double)distinctCompletedPairs / expectedPairs * 100.0, 1)) : 0.0;

        var attendances = await _dbContext.TeachingClassAttendances
            .AsNoTracking()
            .Where(a => a.ClassId == classId && a.AttendanceDate >= fromUtc && a.AttendanceDate <= toUtc)
            .ToListAsync(cancellationToken);

        double? attRate = attendances.Count > 0
            ? Math.Round((double)attendances.Count(a => a.Status == "PRESENT" || a.Status == "LATE" || a.Status == "EXCUSED") / attendances.Count * 100.0, 1)
            : null;

        var pcts = graded.Select(s => (s.Score / s.MaxScore) * 100.0).ToList();
        var distribution = new List<ScoreDistributionBucketDto>
        {
            new() { Label = "< 50%", Count = pcts.Count(p => p < 50) },
            new() { Label = "50 - 69%", Count = pcts.Count(p => p >= 50 && p < 70) },
            new() { Label = "70 - 84%", Count = pcts.Count(p => p >= 70 && p < 85) },
            new() { Label = ">= 85%", Count = pcts.Count(p => p >= 85) }
        };

        var atRisk = new List<AtRiskStudentItemDto>();
        foreach (var m in members)
        {
            var mGraded = graded.Where(s => s.StudentId == m.StudentId).ToList();
            double? mAvg = mGraded.Count > 0 ? Math.Round(mGraded.Average(s => (s.Score / s.MaxScore) * 100.0), 1) : null;
            var mAtt = attendances.Where(a => a.StudentId == m.StudentId).ToList();
            double? mAttRate = mAtt.Count >= 2 ? Math.Round((double)mAtt.Count(a => a.Status == "PRESENT" || a.Status == "LATE") / mAtt.Count * 100.0, 1) : null;

            if ((mAvg.HasValue && mAvg.Value < 60.0) || (mAttRate.HasValue && mAttRate.Value < 70.0))
            {
                atRisk.Add(new AtRiskStudentItemDto
                {
                    StudentId = m.StudentId,
                    StudentName = string.IsNullOrWhiteSpace(m.Student?.DisplayName) ? (m.Student?.UserName ?? "Học viên") : m.Student!.DisplayName,
                    ClassId = classId,
                    ClassName = cls.Name,
                    AverageScore = mAvg,
                    AttendanceRate = mAttRate,
                    Reason = mAvg.HasValue && mAvg.Value < 60.0 ? $"Điểm TB {mAvg}%" : $"Chuyên cần {mAttRate}%"
                });
            }
        }

        var insufficient = graded.Count < 3 || members.Count == 0;
        var reason = insufficient ? $"Cần ít nhất 3 bài đã chấm trong lớp để AI phân tích (hiện có {graded.Count} bài, {members.Count} học viên)." : null;

        var result = new ClassLearningAnalyticsDto
        {
            ClassId = classId,
            ClassName = cls.Name,
            FromUtc = fromUtc,
            ToUtc = toUtc,
            StudentCount = members.Count,
            SubmissionCount = submissions.Count,
            GradedCount = graded.Count,
            CompletionRate = completionRate,
            AverageScorePercent = avgScore,
            PassRate = passRate,
            AttendanceRate = attRate,
            ScoreDistribution = distribution,
            AtRiskStudents = atRisk,
            InsufficientData = insufficient,
            InsufficientDataReason = reason,
            InterpretationStatus = insufficient ? "INSUFFICIENT_DATA" : "SKIPPED"
        };

        if (includeAi && !insufficient)
        {
            var anonymizedPrompt = $"Chỉ số lớp học (đã ẩn danh, trình độ {cls.HskLevelId}):\n- Sĩ số: {members.Count}\n- Bài nộp: {submissions.Count}, đã chấm: {graded.Count}\n- Điểm TB lớp: {avgScore}%\n- Tỷ lệ đạt: {passRate}%\n- Chuyên cần: {(attRate.HasValue ? attRate + "%" : "Không có dữ liệu")}\n- Số học sinh cần hỗ trợ: {atRisk.Count}\n- Phân bố điểm: {string.Join(", ", distribution.Select(d => $"{d.Label}: {d.Count}"))}";
            await TryPopulateAIInterpretationAsync(userId, anonymizedPrompt, result, cancellationToken);
        }

        return result;
    }

    private async Task TryPopulateAIInterpretationAsync(
        Guid userId,
        string anonymizedMetricsPrompt,
        dynamic targetDto,
        CancellationToken cancellationToken)
    {
        // TA-001: Never invoke persistent AI usage logging on protected ZhongWenHub_Dev during GET analytics
        if (_dbContext.Database.IsRelational())
        {
            var connStr = _dbContext.Database.GetConnectionString();
            var dbName = DatabaseSafetyGuard.ExtractDatabaseName(connStr);
            if (string.Equals(dbName, "ZhongWenHub_Dev", StringComparison.OrdinalIgnoreCase))
            {
                targetDto.InterpretationStatus = "UNAVAILABLE";
                targetDto.InterpretationError = "Không ghi AI Usage Log trực tiếp lên ZhongWenHub_Dev từ endpoint GET.";
                return;
            }
        }

        AIProviderResponse? response = null;
        try
        {
            await _aiUsageLogger.EnsureWithinDailyBudgetAsync(userId, cancellationToken);
            response = await _aiProvider.GenerateContentAsync(new AIProviderRequest
            {
                Feature = "teacher_analytics",
                SystemInstruction = """
Bạn là chuyên gia phân tích dữ liệu học tập HSK. Chỉ diễn giải dựa trên các chỉ số định lượng được cung cấp, KHÔNG bịa số liệu, KHÔNG suy đoán tâm lý.
Trả về JSON hợp lệ (không markdown):
{
  "summary": "Tóm tắt ngắn gọn kèm số liệu dẫn chứng",
  "masteredAreas": ["Điểm mạnh dựa trên số liệu"],
  "weakAreas": ["Điểm cần củng cố dựa trên số liệu"],
  "recommendations": ["Đề xuất hành động sư phạm cụ thể"],
  "recommendedLessonTopic": "Chủ đề bài giảng gợi ý (ngắn gọn)",
  "recommendedAssignmentTopic": "Chủ đề bài tập gợi ý (ngắn gọn)"
}
""",
                UserPrompt = anonymizedMetricsPrompt,
                ExpectJson = true,
                Temperature = 0.3,
                MaxOutputTokens = 1000
            }, cancellationToken);

            var cleanJson = response.RawText.Trim();
            if (cleanJson.StartsWith("```"))
            {
                var nl = cleanJson.IndexOf('\n');
                if (nl >= 0) cleanJson = cleanJson[(nl + 1)..];
                if (cleanJson.EndsWith("```")) cleanJson = cleanJson[..^3];
                cleanJson = cleanJson.Trim();
            }

            var interp = JsonSerializer.Deserialize<AIAnalyticsInterpretationDto>(cleanJson, new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            if (interp == null || string.IsNullOrWhiteSpace(interp.Summary))
            {
                await _aiUsageLogger.LogAsync(userId, "teacher_analytics", response, false, "INVALID_SCHEMA", cancellationToken);
                targetDto.InterpretationStatus = "UNAVAILABLE";
                targetDto.InterpretationErrorCode = "AI_UNAVAILABLE";
                targetDto.InterpretationError = "AI_UNAVAILABLE";
                await NotifyAdminAiFailureAsync("INVALID_SCHEMA", cancellationToken);
                return;
            }

            interp.Provider = response.Provider;
            interp.Model = response.Model;
            targetDto.Interpretation = interp;
            targetDto.InterpretationStatus = "READY";
            await _aiUsageLogger.LogAsync(userId, "teacher_analytics", response, true, null, cancellationToken);
        }
        catch (JsonException ex)
        {
            _logger?.LogWarning(ex, "AI Analytics returned malformed JSON for teacher {TeacherId}", userId);
            await _aiUsageLogger.LogAsync(userId, "teacher_analytics", response, false, "MALFORMED_JSON", cancellationToken);
            targetDto.InterpretationStatus = "UNAVAILABLE";
            targetDto.InterpretationErrorCode = "AI_UNAVAILABLE";
            targetDto.InterpretationError = "AI_UNAVAILABLE";
            await NotifyAdminAiFailureAsync("MALFORMED_JSON", cancellationToken);
        }
        catch (Exception ex)
        {
            var errorTag = ex is TimeoutException || ex is TaskCanceledException ? "PROVIDER_TIMEOUT" : "PROVIDER_ERROR";
            _logger?.LogWarning(ex, "AI Analytics provider failure ({ErrorTag}) for teacher {TeacherId}", errorTag, userId);
            await _aiUsageLogger.LogAsync(userId, "teacher_analytics", response, false, errorTag, cancellationToken);
            targetDto.InterpretationStatus = "UNAVAILABLE";
            targetDto.InterpretationErrorCode = "AI_UNAVAILABLE";
            targetDto.InterpretationError = "AI_UNAVAILABLE";
            await NotifyAdminAiFailureAsync(errorTag, cancellationToken);
        }
    }

    private async Task NotifyAdminAiFailureAsync(string errorTag, CancellationToken cancellationToken)
    {
        if (_notificationService == null) return;
        try
        {
            var hourBucket = DateTime.UtcNow.ToString("yyyyMMddHH");
            await _notificationService.CreateIdempotentNotificationsForRoleAsync(
                RoleConstants.Admin,
                $"ai-analytics-error:{errorTag}:{hourBucket}",
                "Cảnh báo lỗi dịch vụ AI Analytics",
                $"Dịch vụ AI Analytics gặp sự cố ({errorTag}). Vui lòng kiểm tra cấu hình hoặc trạng thái nhà cung cấp AI.",
                "WARNING",
                "/management/admin/ai",
                cancellationToken);
        }
        catch (Exception notifyEx)
        {
            _logger?.LogWarning(notifyEx, "Failed to send AI Analytics error notification to Admin");
        }
    }

    private static (DateTime FromUtc, DateTime ToUtc) ResolveWindow(DateTime? from, DateTime? to)
    {
        var toUtc = to?.ToUniversalTime() ?? DateTime.UtcNow;
        var fromUtc = from?.ToUniversalTime() ?? toUtc.AddDays(-90);
        if (fromUtc > toUtc) fromUtc = toUtc.AddDays(-30);
        return (fromUtc, toUtc);
    }
}
