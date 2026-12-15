using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using ZhongWenHub.Business.Admin.DTOs;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;
using ZhongWenHub.Business.Support;

namespace ZhongWenHub.Business.Admin;

public class AdminOperationsService : IAdminOperationsService
{
    private readonly ApplicationDbContext _dbContext;
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ILogger<AdminOperationsService> _logger;
    private readonly System.Net.Http.HttpMessageHandler? _httpMessageHandler;
    private readonly Func<string, CancellationToken, Task<System.Net.IPAddress[]>>? _dnsResolver;
    private readonly ZhongWenHub.Business.AITutor.GeminiOptions? _geminiOptions;
    private readonly IAdminSupportEmailSender? _supportEmailSender;
    private readonly IHostEnvironment? _hostEnvironment;
    private readonly IDataProtectionProvider? _dataProtectionProvider;
    private static readonly SemaphoreSlim _settingsLock = new(1, 1);
    private static readonly string SettingsFilePath = Path.Combine(AppContext.BaseDirectory, "system-settings.json");

    public AdminOperationsService(
        ApplicationDbContext dbContext,
        UserManager<ApplicationUser> userManager,
        ILogger<AdminOperationsService> logger,
        System.Net.Http.HttpMessageHandler? httpMessageHandler = null,
        Func<string, CancellationToken, Task<System.Net.IPAddress[]>>? dnsResolver = null,
        Microsoft.Extensions.Options.IOptions<ZhongWenHub.Business.AITutor.GeminiOptions>? geminiOptions = null,
        IAdminSupportEmailSender? supportEmailSender = null,
        IHostEnvironment? hostEnvironment = null,
        IDataProtectionProvider? dataProtectionProvider = null)
    {
        _dbContext = dbContext;
        _userManager = userManager;
        _logger = logger;
        _httpMessageHandler = httpMessageHandler;
        _dnsResolver = dnsResolver;
        _geminiOptions = geminiOptions?.Value;
        _supportEmailSender = supportEmailSender;
        _hostEnvironment = hostEnvironment;
        _dataProtectionProvider = dataProtectionProvider;
    }

    public async Task<IReadOnlyList<AdminSupportRequestDto>> GetAdminSupportRequestsAsync(string? status, string? search, CancellationToken cancellationToken = default)
    {
        var query = _dbContext.SupportTickets.AsNoTracking().AsQueryable();
        if (string.Equals(status, "NEW", StringComparison.OrdinalIgnoreCase))
            query = query.Where(t => t.Status != "RESOLVED" && t.Status != "CLOSED");
        else if (!string.IsNullOrWhiteSpace(status) && !status.Equals("ALL", StringComparison.OrdinalIgnoreCase))
            query = query.Where(t => t.Status == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(t => t.TicketCode.Contains(term) || t.Subject.Contains(term) || t.StudentEmail.Contains(term) || t.StudentName.Contains(term) || t.Description.Contains(term));
        }
        return await query.OrderByDescending(t => t.CreatedAt).Select(t => new AdminSupportRequestDto(t.Id, t.TicketCode, t.StudentName, t.StudentEmail, t.Subject, t.Description, t.Category, t.Priority, t.Status, t.CreatedAt, t.AdminResponse, t.AdminResponseSentAt, t.AdminResponderName, t.ResponseDeliveryStatus)).ToListAsync(cancellationToken);
    }

    public async Task<AdminSupportRequestDto> SendAdminSupportResponseAsync(Guid ticketId, Guid adminId, string adminName, SendAdminSupportResponseDto dto, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Message) || dto.Message.Length > 4000) throw new ArgumentException("Nội dung phản hồi không hợp lệ.", nameof(dto.Message));
        var ticket = await _dbContext.SupportTickets.FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken) ?? throw new KeyNotFoundException("Không tìm thấy yêu cầu hỗ trợ.");
        if (ticket.Status == "CLOSED") throw new InvalidOperationException("Yêu cầu đã đóng và không thể gửi phản hồi.");
        if (ticket.ResponseDeliveryStatus == "SENT" || ticket.AdminResponseSentAt.HasValue) throw new InvalidOperationException("Yêu cầu này đã được phản hồi qua email.");
        try
        {
            if (_supportEmailSender is null) throw new InvalidOperationException("Dịch vụ email hỗ trợ chưa được đăng ký.");
            await _supportEmailSender.SendAsync(ticket.StudentEmail, ticket.Subject, dto.Message.Trim(), cancellationToken);
            ticket.AdminResponse = dto.Message.Trim(); ticket.AdminResponseSentAt = DateTime.UtcNow; ticket.AdminResponderId = adminId; ticket.AdminResponderName = adminName; ticket.ResponseDeliveryStatus = "SENT"; ticket.Status = "RESOLVED"; ticket.UpdatedAt = DateTime.UtcNow;
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            ticket.ResponseDeliveryStatus = "FAILED";
            await _dbContext.SaveChangesAsync(CancellationToken.None);
            throw;
        }
        return MapSupport(ticket);
    }

    public async Task<AdminSupportRequestDto> CloseAdminSupportRequestAsync(Guid ticketId, CancellationToken cancellationToken = default)
    {
        var ticket = await _dbContext.SupportTickets.FirstOrDefaultAsync(t => t.Id == ticketId, cancellationToken) ?? throw new KeyNotFoundException("Không tìm thấy yêu cầu hỗ trợ.");
        ticket.Status = "CLOSED"; ticket.ClosedAt = DateTime.UtcNow; ticket.UpdatedAt = DateTime.UtcNow; await _dbContext.SaveChangesAsync(cancellationToken); return MapSupport(ticket);
    }

    private static AdminSupportRequestDto MapSupport(SupportTicket t) => new(t.Id, t.TicketCode, t.StudentName, t.StudentEmail, t.Subject, t.Description, t.Category, t.Priority, t.Status, t.CreatedAt, t.AdminResponse, t.AdminResponseSentAt, t.AdminResponderName, t.ResponseDeliveryStatus);

    public async Task<AdminAIOperationsStatsDto> GetAIOperationsStatsAsync(CancellationToken cancellationToken = default)
    {
        // 1. Filter out mock logs to provide genuine AI telemetry
        var realLogsQuery = _dbContext.AiUsageLogs.AsNoTracking().Where(x => !x.IsMock);

        var totalRequests = await realLogsQuery.CountAsync(cancellationToken);
        int? avgLatency = totalRequests > 0
            ? (int)Math.Round(await realLogsQuery.AverageAsync(x => x.LatencyMs, cancellationToken))
            : null;

        var successCount = await realLogsQuery.CountAsync(x => x.Success, cancellationToken);
        double? successRate = totalRequests > 0
            ? Math.Round((double)successCount / totalRequests * 100, 1)
            : null;

        var totalTokens = totalRequests > 0
            ? await realLogsQuery.SumAsync(x => (int?)x.TotalTokens, cancellationToken)
            : null;

        var tutorCount = await _dbContext.AiConversationSessions.CountAsync(cancellationToken);
        var speakingCount = await _dbContext.AiSpeakingAttempts.CountAsync(cancellationToken);
        var gradingCount = await _dbContext.AiExerciseAttempts.CountAsync(cancellationToken);
        var skillStatCount = await _dbContext.LearningSkillStatistics.CountAsync(cancellationToken);
        var totalEventsSum = tutorCount + speakingCount + gradingCount + skillStatCount;

        // Query real aggregated feature logs from database (excluding mocks)
        var featureStats = await realLogsQuery
            .GroupBy(x => x.Feature)
            .Select(g => new
            {
                Feature = g.Key,
                Count = g.Count(),
                AvgLatency = (int)Math.Round(g.Average(x => x.LatencyMs)),
                SuccessRate = Math.Round((double)g.Count(x => x.Success) / g.Count() * 100, 1)
            })
            .ToListAsync(cancellationToken);

        // Check recent logs (within last 15 minutes) to determine actual live status,
        // without deducing ONLINE purely from historical data.
        var recentCutoff = DateTime.UtcNow.AddMinutes(-15);
        var recentActiveFeatures = await realLogsQuery
            .Where(x => x.CreatedAt >= recentCutoff)
            .Select(x => x.Feature)
            .Distinct()
            .ToListAsync(cancellationToken);

        int? GetFeatureLatency(string keyword)
        {
            var match = featureStats.FirstOrDefault(f => f.Feature.Contains(keyword, StringComparison.OrdinalIgnoreCase));
            return match?.AvgLatency;
        }

        double? GetFeatureSuccessRate(string keyword)
        {
            var match = featureStats.FirstOrDefault(f => f.Feature.Contains(keyword, StringComparison.OrdinalIgnoreCase));
            return match?.SuccessRate;
        }

        double? GetUsagePercent(int count)
        {
            return (totalEventsSum > 0 && count > 0) ? Math.Round((double)count / totalEventsSum * 100, 1) : null;
        }

        string ResolveServiceStatus(string keyword, int eventCount)
        {
            var hasRecentLiveActivity = recentActiveFeatures.Any(f => f.Contains(keyword, StringComparison.OrdinalIgnoreCase));
            if (hasRecentLiveActivity)
            {
                return "ONLINE";
            }

            var hasAnyHistoricalData = featureStats.Any(f => f.Feature.Contains(keyword, StringComparison.OrdinalIgnoreCase)) || eventCount > 0;
            return hasAnyHistoricalData ? "IDLE" : "UNKNOWN";
        }

        var services = new List<AdminAIServiceStatusDto>
        {
            new()
            {
                Id = "ai-tutor",
                Name = "AI Tutor (Trợ lý đối thoại)",
                Role = "Hội thoại tiếng Trung, giải đáp ngữ pháp và sửa lỗi ngữ cảnh",
                Provider = "Google Gemini 2.5 Flash",
                LatencyMs = GetFeatureLatency("TUTOR") ?? GetFeatureLatency("CONVERSATION"),
                SuccessRate = GetFeatureSuccessRate("TUTOR") ?? GetFeatureSuccessRate("CONVERSATION"),
                Uptime = null, // Do not conflate request success rate with system uptime
                UsagePercent = GetUsagePercent(tutorCount),
                Status = ResolveServiceStatus("TUTOR", tutorCount),
                Description = $"Xử lý đối thoại và ngữ pháp HSK. Tổng số phiên tích lũy: {tutorCount}.",
                TotalEvents = tutorCount
            },
            new()
            {
                Id = "ai-live",
                Name = "AI Live (Luyện phát âm & Phản xạ)",
                Role = "Nhận diện giọng nói (ASR) và đánh giá ngữ điệu Pinyin",
                Provider = "Whisper-Large-v3 & FunASR Speech",
                LatencyMs = GetFeatureLatency("SPEAKING"),
                SuccessRate = GetFeatureSuccessRate("SPEAKING"),
                Uptime = null,
                UsagePercent = GetUsagePercent(speakingCount),
                Status = ResolveServiceStatus("SPEAKING", speakingCount),
                Description = $"Chấm điểm 4 thanh điệu tiếng Trung, phát hiện lỗi phát âm. Lượt ghi nhận: {speakingCount}.",
                TotalEvents = speakingCount
            },
            new()
            {
                Id = "ai-grading",
                Name = "AI Grading (Chấm bài tập & Đoạn văn)",
                Role = "Chấm điểm tự động bài tập viết chữ Hán và dịch câu",
                Provider = "Gemini 2.5 Pro Pedagogical",
                LatencyMs = GetFeatureLatency("EXERCISE") ?? GetFeatureLatency("GRADING"),
                SuccessRate = GetFeatureSuccessRate("EXERCISE") ?? GetFeatureSuccessRate("GRADING"),
                Uptime = null,
                UsagePercent = GetUsagePercent(gradingCount),
                Status = ResolveServiceStatus("GRADING", gradingCount),
                Description = $"Hỗ trợ giáo viên chấm bài tập về nhà và gợi ý nhận xét. Bài tập đã chấm: {gradingCount}.",
                TotalEvents = gradingCount
            },
            new()
            {
                Id = "ai-analytics",
                Name = "AI Analytics (Gợi ý lộ trình thích ứng)",
                Role = "Phân tích điểm yếu kiến thức và lập lịch ôn tập ngắt quãng (SRS)",
                Provider = "ZhongWenHub Adaptive Pedagogical Engine",
                LatencyMs = GetFeatureLatency("ANALYTICS") ?? GetFeatureLatency("LEARNING"),
                SuccessRate = GetFeatureSuccessRate("ANALYTICS") ?? GetFeatureSuccessRate("LEARNING"),
                Uptime = null,
                UsagePercent = GetUsagePercent(skillStatCount),
                Status = ResolveServiceStatus("ANALYTICS", skillStatCount),
                Description = $"Cá nhân hóa danh sách từ vựng cần ôn luyện hôm nay dựa trên SRS. Kỹ năng theo dõi: {skillStatCount}.",
                TotalEvents = skillStatCount
            }
        };

        var recentErrors = await realLogsQuery
            .Where(x => !x.Success)
            .OrderByDescending(x => x.CreatedAt)
            .Take(10)
            .Select(x => new AdminAiRecentErrorDto
            {
                CreatedAt = x.CreatedAt,
                Feature = x.Feature,
                Provider = x.Provider,
                Model = x.Model,
                ErrorCode = x.ErrorCode ?? "UNKNOWN_ERROR",
                LatencyMs = x.LatencyMs
            })
            .ToListAsync(cancellationToken);

        return new AdminAIOperationsStatsDto
        {
            TotalRequests = totalRequests,
            SuccessRequests = successCount,
            FailedRequests = totalRequests - successCount,
            AverageLatencyMs = avgLatency,
            SuccessRate = successRate,
            TotalTokens = totalTokens,
            Services = services,
            RecentErrors = recentErrors
        };
    }

    public async Task<AdminAnalyticsReportDto> GetAnalyticsReportAsync(string range = "30d", CancellationToken cancellationToken = default)
    {
        var periodDays = (range?.ToLowerInvariant()) switch
        {
            "7d" => 7,
            "90d" => 90,
            "1y" or "365d" => 365,
            _ => 30
        };

        var cutoffDate = DateTime.UtcNow.AddDays(-periodDays);
        var cutoffDateStr = cutoffDate.ToString("yyyy-MM-dd");

        // 1. Role Filtering: Only include genuine students with the STUDENT role
        var studentRole = await _dbContext.Roles.AsNoTracking()
            .FirstOrDefaultAsync(r => r.Name == RoleConstants.Student, cancellationToken);
        var studentRoleId = studentRole?.Id ?? Guid.Empty;

        var studentUsersQuery = from u in _dbContext.Users.AsNoTracking()
                                join ur in _dbContext.UserRoles.AsNoTracking() on u.Id equals ur.UserId
                                where ur.RoleId == studentRoleId && !u.IsDeleted
                                select u;

        var activeStudents = await studentUsersQuery
            .CountAsync(u => u.Status == UserStatus.ACTIVE && (u.LastLoginAt >= cutoffDate || u.CreatedAt >= cutoffDate), cancellationToken);

        // 2. HSK Level Distribution from real active students in the selected period
        var hskRaw = await studentUsersQuery
            .Where(u => u.LastLoginAt >= cutoffDate || u.CreatedAt >= cutoffDate)
            .GroupBy(u => u.CurrentHskLevel ?? "HSK 1")
            .Select(g => new { Level = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        var levelColors = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "HSK 1", "#e60012" },
            { "HSK 2", "#f97316" },
            { "HSK 3", "#eab308" },
            { "HSK 4", "#22c55e" },
            { "HSK 5", "#06b6d4" },
            { "HSK 6", "#8b5cf6" }
        };

        var distribution = new List<AdminHskLevelDistributionDto>();
        for (int lvl = 1; lvl <= 6; lvl++)
        {
            var levelName = $"HSK {lvl}";
            var match = hskRaw.FirstOrDefault(x => string.Equals(x.Level, levelName, StringComparison.OrdinalIgnoreCase));
            var count = match?.Count ?? 0;
            var pct = activeStudents > 0 ? Math.Round((double)count / activeStudents * 100, 1) : 0.0;
            distribution.Add(new AdminHskLevelDistributionDto
            {
                Level = levelName,
                Count = count,
                Percentage = pct,
                Color = levelColors.GetValueOrDefault(levelName, "#64748b")
            });
        }

        // 3. Learning Hours: Calculate directly from StudentDailyActivities.Minutes
        var totalMinutes = await (
            from a in _dbContext.StudentDailyActivities.AsNoTracking()
            join ur in _dbContext.UserRoles.AsNoTracking() on a.UserId equals ur.UserId
            where ur.RoleId == studentRoleId &&
                  ((!string.IsNullOrEmpty(a.ActivityDate) && string.Compare(a.ActivityDate, cutoffDateStr) >= 0) ||
                   (string.IsNullOrEmpty(a.ActivityDate) && a.CreatedAt >= cutoffDate))
            select (int?)a.Minutes
        ).SumAsync(cancellationToken) ?? 0;

        var totalHours = (int)Math.Round((double)totalMinutes / 60.0);

        // 4. Skill Metrics: Based strictly on practice attempts generated within the period
        // (Do NOT use cumulative statistics UpdatedAt)
        var practiceAttempts = await (
            from pa in _dbContext.StudentPracticeAttempts.AsNoTracking()
            join ur in _dbContext.UserRoles.AsNoTracking() on pa.UserId equals ur.UserId
            where ur.RoleId == studentRoleId && pa.AttemptedAt >= cutoffDate &&
                  !pa.ExerciseId.StartsWith(PracticeAttemptSource.LegacyPrefix)
            group pa by pa.Category.ToLower() into g
            select new
            {
                Category = g.Key,
                TotalAttempts = g.Count(),
                CorrectCount = g.Count(x => x.IsCorrect)
            }
        ).ToListAsync(cancellationToken);

        var totalAttemptsAll = practiceAttempts.Sum(p => p.TotalAttempts);

        var skillLabels = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "vocabulary", "Từ vựng (Flashcard & Spaced Repetition)" },
            { "listening", "Luyện nghe & Nhận diện âm đọc" },
            { "speaking", "Luyện phát âm & Phản xạ câu" },
            { "grammar", "Ngữ pháp & Cấu trúc câu" },
            { "hanzi", "Tập viết & Thứ tự nét Hán tự" }
        };

        var skillMetrics = new List<AdminSkillMetricDto>();
        foreach (var kvp in skillLabels)
        {
            var matched = practiceAttempts.FirstOrDefault(s => string.Equals(s.Category, kvp.Key, StringComparison.OrdinalIgnoreCase));
            var attempts = matched?.TotalAttempts ?? 0;
            var avgScore = attempts > 0 ? (int)Math.Round((double)(matched!.CorrectCount) / attempts * 100) : 0;
            var hours = (totalAttemptsAll > 0 && totalHours > 0)
                ? (int)Math.Round((double)attempts / totalAttemptsAll * totalHours)
                : 0;

            skillMetrics.Add(new AdminSkillMetricDto
            {
                Skill = kvp.Value,
                Hours = hours,
                AvgScore = avgScore
            });
        }

        // 5. Completion Rate: Lesson progress completed in the period
        var completedLessonsCount = await (
            from p in _dbContext.StudentLessonProgresses.AsNoTracking()
            join ur in _dbContext.UserRoles.AsNoTracking() on p.UserId equals ur.UserId
            where ur.RoleId == studentRoleId && p.Status == "COMPLETED" && p.CompletedAt >= cutoffDate
            select p.Id
        ).CountAsync(cancellationToken);

        var activeLessonProgressCount = await (
            from p in _dbContext.StudentLessonProgresses.AsNoTracking()
            join ur in _dbContext.UserRoles.AsNoTracking() on p.UserId equals ur.UserId
            where ur.RoleId == studentRoleId && (p.CompletedAt >= cutoffDate || p.CreatedAt >= cutoffDate)
            select p.Id
        ).CountAsync(cancellationToken);

        var completionRate = activeLessonProgressCount > 0
            ? Math.Round((double)completedLessonsCount / activeLessonProgressCount * 100, 1)
            : 0.0;

        // 6. Cohort Retention: Proportion of active students from the previous period who returned in the current period
        var previousStart = DateTime.UtcNow.AddDays(-periodDays * 2);
        var prevStartStr = previousStart.ToString("yyyy-MM-dd");

        var prevActiveLogins = await studentUsersQuery
            .Where(u => u.LastLoginAt >= previousStart && u.LastLoginAt < cutoffDate)
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        var prevActiveDaily = await (
            from a in _dbContext.StudentDailyActivities.AsNoTracking()
            join ur in _dbContext.UserRoles.AsNoTracking() on a.UserId equals ur.UserId
            where ur.RoleId == studentRoleId &&
                  ((!string.IsNullOrEmpty(a.ActivityDate) && string.Compare(a.ActivityDate, prevStartStr) >= 0 && string.Compare(a.ActivityDate, cutoffDateStr) < 0) ||
                   (string.IsNullOrEmpty(a.ActivityDate) && a.CreatedAt >= previousStart && a.CreatedAt < cutoffDate))
            select a.UserId
        ).ToListAsync(cancellationToken);

        var prevActiveAttempts = await (
            from pa in _dbContext.StudentPracticeAttempts.AsNoTracking()
            join ur in _dbContext.UserRoles.AsNoTracking() on pa.UserId equals ur.UserId
            where ur.RoleId == studentRoleId && pa.AttemptedAt >= previousStart && pa.AttemptedAt < cutoffDate
            select pa.UserId
        ).ToListAsync(cancellationToken);

        var prevCohort = prevActiveLogins
            .Concat(prevActiveDaily)
            .Concat(prevActiveAttempts)
            .Distinct()
            .ToHashSet();

        var currActiveLogins = await studentUsersQuery
            .Where(u => u.LastLoginAt >= cutoffDate || u.CreatedAt >= cutoffDate)
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        var currActiveDaily = await (
            from a in _dbContext.StudentDailyActivities.AsNoTracking()
            join ur in _dbContext.UserRoles.AsNoTracking() on a.UserId equals ur.UserId
            where ur.RoleId == studentRoleId &&
                  ((!string.IsNullOrEmpty(a.ActivityDate) && string.Compare(a.ActivityDate, cutoffDateStr) >= 0) ||
                   (string.IsNullOrEmpty(a.ActivityDate) && a.CreatedAt >= cutoffDate))
            select a.UserId
        ).ToListAsync(cancellationToken);

        var currActiveAttempts = await (
            from pa in _dbContext.StudentPracticeAttempts.AsNoTracking()
            join ur in _dbContext.UserRoles.AsNoTracking() on pa.UserId equals ur.UserId
            where ur.RoleId == studentRoleId && pa.AttemptedAt >= cutoffDate
            select pa.UserId
        ).ToListAsync(cancellationToken);

        var currCohort = currActiveLogins
            .Concat(currActiveDaily)
            .Concat(currActiveAttempts)
            .Distinct()
            .ToHashSet();

        var retentionRate = prevCohort.Count > 0
            ? Math.Round((double)prevCohort.Count(id => currCohort.Contains(id)) / prevCohort.Count * 100, 1)
            : 0.0;

        return new AdminAnalyticsReportDto
        {
            ActiveStudents = activeStudents,
            CompletionRate = completionRate,
            LearningHours = totalHours,
            RetentionRate = retentionRate,
            HskDistribution = distribution,
            SkillMetrics = skillMetrics
        };
    }

    public async Task<AdminSystemSettingsDto> GetSystemSettingsAsync(CancellationToken cancellationToken = default)
    {
        await _settingsLock.WaitAsync(cancellationToken);
        try
        {
            if (File.Exists(SettingsFilePath))
            {
                var json = await File.ReadAllTextAsync(SettingsFilePath, cancellationToken);
                var settings = JsonSerializer.Deserialize<AdminSystemSettingsDto>(json, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });
                if (settings != null) return settings;
            }

            return new AdminSystemSettingsDto { LastUpdatedAt = default };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error reading system settings from {Path}", SettingsFilePath);
            throw;
        }
        finally
        {
            _settingsLock.Release();
        }
    }

    public async Task<AdminSystemSettingsDto> UpdateSystemSettingsAsync(AdminSystemSettingsDto dto, CancellationToken cancellationToken = default)
    {
        if (dto.Require2FA)
        {
            throw new InvalidOperationException("Chính sách xác thực 2 yếu tố (Require2FA) chưa được hỗ trợ trên hệ thống hiện tại.");
        }

        if (dto.IsMaintenanceMode)
        {
            throw new InvalidOperationException("Chế độ bảo trì (IsMaintenanceMode) hiện chưa được hỗ trợ kích hoạt động từ giao diện web để đảm bảo an toàn vận hành hạ tầng.");
        }

        if (dto.MaxLoginAttempts != 5)
        {
            throw new InvalidOperationException("Số lần đăng nhập tối đa (MaxLoginAttempts) hiện đang được cố định ở mức 5 lần theo chính sách ASP.NET Core Identity và chưa hỗ trợ thay đổi động từ web.");
        }

        if (dto.SessionTimeoutMinutes != 60)
        {
            throw new InvalidOperationException("Thời gian phiên làm việc (SessionTimeoutMinutes) hiện đang được cố định ở mức 60 phút theo chính sách bảo mật JWT và chưa hỗ trợ thay đổi động từ web.");
        }

        var allowedLangs = new[] { "vi-VN", "zh-CN", "en-US" };
        if (!allowedLangs.Contains(dto.DefaultLanguage))
        {
            throw new ArgumentException($"Ngôn ngữ mặc định '{dto.DefaultLanguage}' chưa được hỗ trợ.");
        }

        await _settingsLock.WaitAsync(cancellationToken);
        try
        {
            dto.LastUpdatedAt = DateTime.UtcNow;
            var json = JsonSerializer.Serialize(dto, new JsonSerializerOptions { WriteIndented = true });
            await File.WriteAllTextAsync(SettingsFilePath, json, cancellationToken);
            _logger.LogInformation("System settings successfully updated by Administrator.");
            return dto;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error writing system settings to {Path}", SettingsFilePath);
            throw;
        }
        finally
        {
            _settingsLock.Release();
        }
    }

    private sealed record StoredAiProviderProfile(
        string Id,
        string Name,
        string Provider,
        string BaseUrl,
        string Model,
        string ApiKey,
        string Protocol = "OpenAI-Compatible",
        string ServiceType = "LLM",
        bool IsEnabled = true,
        int TimeoutSeconds = 30,
        int DailyLimit = 0);

    private sealed record StoredAiProviderConfig(
        string Provider,
        string BaseUrl,
        string Model,
        string ApiKey,
        List<StoredAiProviderProfile>? Providers = null,
        Dictionary<string, string>? FeatureRouting = null,
        string? ConnectionStatus = null,
        DateTime? LastVerifiedAt = null);

    private static string GetDefaultBaseUrl(string? provider) =>
        (provider ?? string.Empty).Trim().ToUpperInvariant() switch
        {
            "OPENAI" => "https://api.openai.com/v1",
            "GEMINI" => "https://generativelanguage.googleapis.com/v1beta",
            _ => string.Empty
        };

    private static string NormalizeBaseUrl(string? provider, string? baseUrl)
    {
        var raw = string.IsNullOrWhiteSpace(baseUrl) ? GetDefaultBaseUrl(provider) : baseUrl.Trim();
        return raw.TrimEnd('/');
    }

    private static bool AreSameProviderEndpoint(string? providerA, string? baseUrlA, string? providerB, string? baseUrlB)
    {
        if (string.IsNullOrWhiteSpace(providerA) || string.IsNullOrWhiteSpace(providerB))
        {
            return false;
        }

        if (!string.Equals(providerA.Trim(), providerB.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        return string.Equals(
            NormalizeBaseUrl(providerA, baseUrlA),
            NormalizeBaseUrl(providerB, baseUrlB),
            StringComparison.OrdinalIgnoreCase);
    }

    private string MaskApiKey(string? key) =>
        ZhongWenHub.Business.AITutor.AiApiKeyProtector.Mask(key, _dataProtectionProvider);

    private static bool IsDisallowedIp(System.Net.IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6)
        {
            ip = ip.MapToIPv4();
        }

        if (System.Net.IPAddress.IsLoopback(ip)
            || ip.Equals(System.Net.IPAddress.Any)
            || ip.Equals(System.Net.IPAddress.IPv6Any)
            || ip.Equals(System.Net.IPAddress.None))
        {
            return true;
        }

        var bytes = ip.GetAddressBytes();
        if (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork && bytes.Length == 4)
        {
            return bytes[0] == 0
                || bytes[0] == 10
                || (bytes[0] == 100 && bytes[1] >= 64 && bytes[1] <= 127)
                || bytes[0] == 127
                || (bytes[0] == 169 && bytes[1] == 254)
                || (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31)
                || (bytes[0] == 192 && bytes[1] == 0 && bytes[2] == 0)
                || (bytes[0] == 192 && bytes[1] == 0 && bytes[2] == 2)
                || (bytes[0] == 192 && bytes[1] == 168)
                || (bytes[0] == 198 && (bytes[1] == 18 || bytes[1] == 19))
                || (bytes[0] == 198 && bytes[1] == 51 && bytes[2] == 100)
                || (bytes[0] == 203 && bytes[1] == 0 && bytes[2] == 113)
                || bytes[0] >= 224;
        }

        if (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetworkV6)
        {
            return ip.IsIPv6LinkLocal
                || ip.IsIPv6SiteLocal
                || ip.IsIPv6Multicast
                || ip.IsIPv6UniqueLocal
                || (bytes.Length >= 1 && (bytes[0] & 0xFE) == 0xFC);
        }

        return true;
    }

    private static Uri? ValidatePublicAiBaseUrl(string? baseUrl)
    {
        if (string.IsNullOrWhiteSpace(baseUrl)) return null;
        if (!Uri.TryCreate(baseUrl.Trim(), UriKind.Absolute, out var uri))
        {
            throw new ArgumentException("Base URL không hợp lệ.");
        }
        if (uri.Scheme is not ("https" or "http"))
        {
            throw new ArgumentException("Base URL chỉ hỗ trợ giao thức HTTP/HTTPS.");
        }
        var host = uri.DnsSafeHost.Trim('[', ']').ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(host)
            || host is "localhost" or "127.0.0.1" or "::1" or "0.0.0.0"
            || host.EndsWith(".local", StringComparison.Ordinal)
            || host.EndsWith(".internal", StringComparison.Ordinal))
        {
            throw new ArgumentException("Không cho phép trỏ Base URL tới địa chỉ nội bộ hoặc localhost.");
        }
        if (System.Net.IPAddress.TryParse(host, out var ip) && IsDisallowedIp(ip))
        {
            throw new ArgumentException("Không cho phép trỏ Base URL tới dải IP nội bộ hoặc đặc biệt.");
        }

        return uri;
    }

    private async Task ValidatePublicAiBaseUrlAsync(string? baseUrl, CancellationToken cancellationToken)
    {
        var uri = ValidatePublicAiBaseUrl(baseUrl);
        if (uri == null) return;

        var host = uri.DnsSafeHost.Trim('[', ']');
        if (System.Net.IPAddress.TryParse(host, out _))
        {
            return;
        }

        System.Net.IPAddress[] addresses;
        try
        {
            addresses = _dnsResolver != null
                ? await _dnsResolver(host, cancellationToken)
                : await System.Net.Dns.GetHostAddressesAsync(host, cancellationToken);
        }
        catch (Exception ex) when (ex is System.Net.Sockets.SocketException or ArgumentException)
        {
            throw new ArgumentException("Không thể phân giải hostname của Base URL.", ex);
        }

        if (addresses.Length == 0 || addresses.Any(IsDisallowedIp))
        {
            throw new ArgumentException("Hostname của Base URL phân giải tới địa chỉ nội bộ hoặc không hợp lệ.");
        }
    }

    public async Task<AdminAiProviderConfigDto> GetAiProviderConfigAsync(CancellationToken cancellationToken = default)
    {
        var setting = await _dbContext.SystemSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == ZhongWenHub.Business.AITutor.ConfigurableAIProvider.AiConfigSettingKey, cancellationToken);

        if (setting != null && !string.IsNullOrWhiteSpace(setting.Value))
        {
            try
            {
                var stored = JsonSerializer.Deserialize<StoredAiProviderConfig>(setting.Value, new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                if (stored != null)
                {
                    var profiles = stored.Providers?.Select(p =>
                    {
                        var plainProfileKey = ZhongWenHub.Business.AITutor.AiApiKeyProtector.Unprotect(p.ApiKey, _dataProtectionProvider);
                        return new AdminAiProviderProfileDto
                        {
                            Id = p.Id,
                            Name = p.Name,
                            Provider = p.Provider,
                            BaseUrl = string.IsNullOrWhiteSpace(p.BaseUrl) ? GetDefaultBaseUrl(p.Provider) : p.BaseUrl,
                            Model = p.Model,
                            ApiKeyMasked = MaskApiKey(plainProfileKey),
                            HasApiKey = !string.IsNullOrWhiteSpace(plainProfileKey),
                            Protocol = p.Protocol,
                            ServiceType = p.ServiceType,
                            IsEnabled = p.IsEnabled,
                            TimeoutSeconds = p.TimeoutSeconds,
                            DailyLimit = p.DailyLimit
                        };
                    }).ToList() ?? new List<AdminAiProviderProfileDto>();

                    var fallbackKey = string.Equals(stored.Provider, "Gemini", StringComparison.OrdinalIgnoreCase)
                        ? (!string.IsNullOrWhiteSpace(_geminiOptions?.ApiKey)
                            ? _geminiOptions.ApiKey.Trim()
                            : (Environment.GetEnvironmentVariable("GEMINI_API_KEY")?.Trim() ?? string.Empty))
                        : string.Empty;
                    var plainRootKey = ZhongWenHub.Business.AITutor.AiApiKeyProtector.Unprotect(stored.ApiKey, _dataProtectionProvider);
                    var effectiveRootKey = !string.IsNullOrWhiteSpace(plainRootKey) ? plainRootKey : fallbackKey;
                    var effectiveBaseUrl = !string.IsNullOrWhiteSpace(stored.BaseUrl)
                        ? stored.BaseUrl
                        : (string.Equals(stored.Provider, "Gemini", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(_geminiOptions?.BaseUrl)
                            ? _geminiOptions.BaseUrl.Trim()
                            : GetDefaultBaseUrl(stored.Provider));

                    if (profiles.Count == 0)
                    {
                        profiles.Add(new AdminAiProviderProfileDto
                        {
                            Id = "default",
                            Name = $"{stored.Provider} (Mặc định)",
                            Provider = stored.Provider,
                            BaseUrl = effectiveBaseUrl,
                            Model = stored.Model,
                            ApiKeyMasked = MaskApiKey(effectiveRootKey),
                            HasApiKey = !string.IsNullOrWhiteSpace(effectiveRootKey),
                            Protocol = stored.Provider == "OpenAI" ? "OpenAI-Compatible" : "Gemini REST",
                            ServiceType = "LLM",
                            IsEnabled = true,
                            TimeoutSeconds = 30,
                            DailyLimit = 0
                        });
                    }

                    var hasAnyKey = !string.IsNullOrWhiteSpace(effectiveRootKey) || profiles.Any(p => p.HasApiKey);
                    return new AdminAiProviderConfigDto
                    {
                        Provider = stored.Provider,
                        BaseUrl = effectiveBaseUrl,
                        Model = stored.Model,
                        ApiKeyMasked = MaskApiKey(effectiveRootKey),
                        HasApiKey = !string.IsNullOrWhiteSpace(effectiveRootKey),
                        ConnectionStatus = !hasAnyKey ? "UNCONFIGURED" : (stored.ConnectionStatus ?? "CONNECTED"),
                        LastVerifiedAt = stored.LastVerifiedAt,
                        Providers = profiles,
                        FeatureRouting = stored.FeatureRouting ?? new Dictionary<string, string>()
                    };
                }
            }
            catch { }
        }

        var fallbackApiKey = !string.IsNullOrWhiteSpace(_geminiOptions?.ApiKey)
            ? _geminiOptions.ApiKey.Trim()
            : (Environment.GetEnvironmentVariable("GEMINI_API_KEY")?.Trim() ?? string.Empty);
        var fallbackModel = !string.IsNullOrWhiteSpace(_geminiOptions?.Model)
            ? _geminiOptions.Model.Trim()
            : "gemini-2.5-flash";
        var fallbackBaseUrl = !string.IsNullOrWhiteSpace(_geminiOptions?.BaseUrl)
            ? _geminiOptions.BaseUrl.Trim()
            : "https://generativelanguage.googleapis.com/v1beta";

        return new AdminAiProviderConfigDto
        {
            Provider = "Gemini",
            BaseUrl = fallbackBaseUrl,
            Model = fallbackModel,
            ApiKeyMasked = MaskApiKey(fallbackApiKey),
            HasApiKey = !string.IsNullOrWhiteSpace(fallbackApiKey),
            ConnectionStatus = string.IsNullOrWhiteSpace(fallbackApiKey) ? "UNCONFIGURED" : "CONFIGURED",
            LastVerifiedAt = null,
            Providers = new List<AdminAiProviderProfileDto>
            {
                new()
                {
                    Id = "default",
                    Name = "Google Gemini (Mặc định)",
                    Provider = "Gemini",
                    BaseUrl = fallbackBaseUrl,
                    Model = fallbackModel,
                    ApiKeyMasked = MaskApiKey(fallbackApiKey),
                    HasApiKey = !string.IsNullOrWhiteSpace(fallbackApiKey),
                    Protocol = "Gemini REST",
                    ServiceType = "LLM",
                    IsEnabled = true,
                    TimeoutSeconds = 30,
                    DailyLimit = 0
                }
            },
            FeatureRouting = new Dictionary<string, string>()
        };
    }

    public async Task<VerifyAndSaveAiConfigResultDto> VerifyAndSaveAiProviderConfigAsync(UpdateAdminAiProviderConfigDto dto, CancellationToken cancellationToken = default)
    {
        var provider = dto.Provider?.Trim() ?? "Gemini";
        var baseUrl = string.IsNullOrWhiteSpace(dto.BaseUrl) ? GetDefaultBaseUrl(provider) : dto.BaseUrl.Trim();
        var model = string.IsNullOrWhiteSpace(dto.Model)
            ? (provider == "OpenAI" ? "gpt-4o-mini" : "gemini-2.5-flash")
            : dto.Model.Trim();

        var testResult = await TestAiProviderConnectionAsync(new TestAiConnectionRequestDto
        {
            ProfileId = "default",
            Provider = provider,
            BaseUrl = baseUrl,
            Model = model,
            ApiKey = dto.ApiKey,
            TimeoutSeconds = Math.Clamp(dto.TimeoutSeconds ?? 15, 5, 30)
        }, cancellationToken);

        if (!testResult.Success)
        {
            return new VerifyAndSaveAiConfigResultDto
            {
                Saved = false,
                Config = await GetAiProviderConfigAsync(cancellationToken),
                TestResult = testResult
            };
        }

        var savedConfig = await UpdateAiProviderConfigInternalAsync(
            dto,
            connectionStatus: "CONNECTED",
            lastVerifiedAt: DateTime.UtcNow,
            cancellationToken);

        return new VerifyAndSaveAiConfigResultDto
        {
            Saved = true,
            Config = savedConfig,
            TestResult = testResult
        };
    }

    public async Task<AdminAiProviderConfigDto> UpdateAiProviderConfigAsync(UpdateAdminAiProviderConfigDto dto, CancellationToken cancellationToken = default)
    {
        if (dto.VerifyConnection)
        {
            var verifyResult = await VerifyAndSaveAiProviderConfigAsync(dto, cancellationToken);
            if (!verifyResult.Saved || verifyResult.Config == null)
            {
                throw new InvalidOperationException(verifyResult.TestResult.Message);
            }
            return verifyResult.Config;
        }

        return await UpdateAiProviderConfigInternalAsync(dto, connectionStatus: null, lastVerifiedAt: null, cancellationToken);
    }

    private async Task<AdminAiProviderConfigDto> UpdateAiProviderConfigInternalAsync(
        UpdateAdminAiProviderConfigDto dto,
        string? connectionStatus,
        DateTime? lastVerifiedAt,
        CancellationToken cancellationToken)
    {
        var provider = dto.Provider?.Trim() ?? "Gemini";
        if (provider is not ("Gemini" or "OpenAI" or "Mock"))
        {
            throw new ArgumentException("Provider phải là 'Gemini', 'OpenAI' hoặc 'Mock'.", nameof(dto.Provider));
        }

        var hasMockProfile = dto.Providers?.Any(p => string.Equals(p.Provider?.Trim(), "Mock", StringComparison.OrdinalIgnoreCase)) == true;
        if (string.Equals(provider, "Mock", StringComparison.OrdinalIgnoreCase) || hasMockProfile)
        {
            var isAllowedEnv = _hostEnvironment != null
                && (_hostEnvironment.IsDevelopment() || _hostEnvironment.IsEnvironment("Testing"));
            if (!isAllowedEnv)
            {
                throw new ArgumentException("MockAIProvider chỉ được phép cấu hình trong môi trường Development hoặc Testing.", nameof(dto.Provider));
            }
        }

        var baseUrl = string.IsNullOrWhiteSpace(dto.BaseUrl) ? GetDefaultBaseUrl(provider) : dto.BaseUrl.Trim();
        ValidatePublicAiBaseUrl(baseUrl);

        var model = string.IsNullOrWhiteSpace(dto.Model) ? (provider == "OpenAI" ? "gpt-4o-mini" : "gemini-2.5-flash") : dto.Model.Trim();

        var existingSetting = await _dbContext.SystemSettings
            .FirstOrDefaultAsync(s => s.Key == ZhongWenHub.Business.AITutor.ConfigurableAIProvider.AiConfigSettingKey, cancellationToken);

        StoredAiProviderConfig? prevConfig = null;
        if (existingSetting != null && !string.IsNullOrWhiteSpace(existingSetting.Value))
        {
            try
            {
                prevConfig = JsonSerializer.Deserialize<StoredAiProviderConfig>(existingSetting.Value, new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            }
            catch { }
        }

        var canReuseRootKey = prevConfig != null
            && AreSameProviderEndpoint(provider, baseUrl, prevConfig.Provider, prevConfig.BaseUrl);
        var existingApiKeyPlain = canReuseRootKey
            ? ZhongWenHub.Business.AITutor.AiApiKeyProtector.Unprotect(prevConfig?.ApiKey, _dataProtectionProvider)
            : string.Empty;
        var incomingKey = dto.ApiKey?.Trim();
        var effectiveKeyPlain = !string.IsNullOrWhiteSpace(incomingKey) && !incomingKey.StartsWith("****", StringComparison.Ordinal)
            ? incomingKey
            : existingApiKeyPlain;
        var effectiveKeyStored = ZhongWenHub.Business.AITutor.AiApiKeyProtector.Protect(effectiveKeyPlain, _dataProtectionProvider);

        var storedProfiles = new List<StoredAiProviderProfile>();
        if (dto.Providers != null && dto.Providers.Count > 0)
        {
            foreach (var p in dto.Providers)
            {
                var pProvider = p.Provider?.Trim() ?? "OpenAI";
                if (pProvider is not ("Gemini" or "OpenAI" or "Mock"))
                    throw new ArgumentException($"Provider '{pProvider}' không hợp lệ.");
                var pBaseUrl = string.IsNullOrWhiteSpace(p.BaseUrl) ? GetDefaultBaseUrl(pProvider) : p.BaseUrl.Trim();
                ValidatePublicAiBaseUrl(pBaseUrl);

                var prevProfile = prevConfig?.Providers?.FirstOrDefault(x => x.Id == p.Id);
                var canReuseProfileKey = prevProfile != null
                    && AreSameProviderEndpoint(pProvider, pBaseUrl, prevProfile.Provider, prevProfile.BaseUrl);
                var prevProfileKeyPlain = canReuseProfileKey
                    ? ZhongWenHub.Business.AITutor.AiApiKeyProtector.Unprotect(prevProfile?.ApiKey, _dataProtectionProvider)
                    : string.Empty;
                var pIncomingKey = p.ApiKey?.Trim();
                var pEffectiveKeyPlain = !string.IsNullOrWhiteSpace(pIncomingKey) && !pIncomingKey.StartsWith("****", StringComparison.Ordinal)
                    ? pIncomingKey
                    : prevProfileKeyPlain;
                var pEffectiveKeyStored = ZhongWenHub.Business.AITutor.AiApiKeyProtector.Protect(pEffectiveKeyPlain, _dataProtectionProvider);

                storedProfiles.Add(new StoredAiProviderProfile(
                    Id: string.IsNullOrWhiteSpace(p.Id) ? Guid.NewGuid().ToString("N")[..8] : p.Id.Trim(),
                    Name: string.IsNullOrWhiteSpace(p.Name) ? $"{pProvider} ({p.Model})" : p.Name.Trim(),
                    Provider: pProvider,
                    BaseUrl: pBaseUrl,
                    Model: string.IsNullOrWhiteSpace(p.Model) ? (pProvider == "OpenAI" ? "gpt-4o-mini" : "gemini-2.5-flash") : p.Model.Trim(),
                    ApiKey: pEffectiveKeyStored,
                    Protocol: string.IsNullOrWhiteSpace(p.Protocol) ? (pProvider == "OpenAI" ? "OpenAI-Compatible" : "Gemini REST") : p.Protocol.Trim(),
                    ServiceType: string.IsNullOrWhiteSpace(p.ServiceType) ? "LLM" : p.ServiceType.Trim(),
                    IsEnabled: p.IsEnabled,
                    TimeoutSeconds: Math.Clamp(p.TimeoutSeconds, 5, 120),
                    DailyLimit: Math.Max(0, p.DailyLimit)
                ));
            }
        }
        else
        {
            var prevDefault = prevConfig?.Providers?.FirstOrDefault(x => string.Equals(x.Id, "default", StringComparison.OrdinalIgnoreCase));
            storedProfiles.Add(new StoredAiProviderProfile(
                Id: "default",
                Name: $"{provider} (Mặc định)",
                Provider: provider,
                BaseUrl: baseUrl,
                Model: model,
                ApiKey: effectiveKeyStored,
                Protocol: provider == "OpenAI" ? "OpenAI-Compatible" : "Gemini REST",
                ServiceType: "LLM",
                IsEnabled: true,
                TimeoutSeconds: Math.Clamp(dto.TimeoutSeconds ?? prevDefault?.TimeoutSeconds ?? 30, 5, 120),
                DailyLimit: Math.Max(0, dto.DailyLimit ?? prevDefault?.DailyLimit ?? 0)
            ));

            if (prevConfig?.Providers != null)
            {
                foreach (var extra in prevConfig.Providers.Where(x => !string.Equals(x.Id, "default", StringComparison.OrdinalIgnoreCase)))
                {
                    storedProfiles.Add(extra with
                    {
                        ApiKey = ZhongWenHub.Business.AITutor.AiApiKeyProtector.Protect(
                            ZhongWenHub.Business.AITutor.AiApiKeyProtector.Unprotect(extra.ApiKey, _dataProtectionProvider),
                            _dataProtectionProvider)
                    });
                }
            }
        }

        var effectiveConnectionStatus = connectionStatus
            ?? (string.IsNullOrWhiteSpace(effectiveKeyPlain) && storedProfiles.All(x => string.IsNullOrWhiteSpace(x.ApiKey))
                ? "UNCONFIGURED"
                : (prevConfig?.ConnectionStatus ?? "CONFIGURED"));
        var effectiveLastVerifiedAt = lastVerifiedAt ?? prevConfig?.LastVerifiedAt;

        var payload = JsonSerializer.Serialize(
            new StoredAiProviderConfig(
                provider,
                baseUrl,
                model,
                effectiveKeyStored,
                storedProfiles,
                dto.FeatureRouting ?? prevConfig?.FeatureRouting,
                effectiveConnectionStatus,
                effectiveLastVerifiedAt),
            new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase });

        if (existingSetting == null)
        {
            _dbContext.SystemSettings.Add(new ZhongWenHub.Data.Entities.SystemSetting
            {
                Key = ZhongWenHub.Business.AITutor.ConfigurableAIProvider.AiConfigSettingKey,
                Value = payload,
                Description = "Cấu hình AI Provider (Gemini / OpenAI-compatible)",
                UpdatedAt = DateTime.UtcNow
            });
        }
        else
        {
            existingSetting.Value = payload;
            existingSetting.UpdatedAt = DateTime.UtcNow;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetAiProviderConfigAsync(cancellationToken);
    }

    public async Task<TestAiConnectionResultDto> TestAiProviderConnectionAsync(TestAiConnectionRequestDto dto, CancellationToken cancellationToken = default)
    {
        var sw = System.Diagnostics.Stopwatch.StartNew();
        try
        {
            await ValidatePublicAiBaseUrlAsync(dto.BaseUrl, cancellationToken);
        }
        catch (ArgumentException ex)
        {
            return new TestAiConnectionResultDto
            {
                Success = false,
                StatusCode = 400,
                ErrorType = "INVALID_URL",
                Message = ex.Message,
                LatencyMs = (int)sw.ElapsedMilliseconds
            };
        }

        var provider = dto.Provider?.Trim() ?? "Gemini";
        if (provider == "Mock")
        {
            return new TestAiConnectionResultDto
            {
                Success = true,
                StatusCode = 200,
                ErrorType = "OK",
                Message = "Mock provider sẵn sàng (chỉ dùng cho môi trường test).",
                LatencyMs = 1
            };
        }

        // Resolve stored config once so BaseUrl, Model, and ApiKey share the same fallback chain as ConfigurableAIProvider
        StoredAiProviderConfig? stored = null;
        var setting = await _dbContext.SystemSettings.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == ZhongWenHub.Business.AITutor.ConfigurableAIProvider.AiConfigSettingKey, cancellationToken);
        if (setting != null && !string.IsNullOrWhiteSpace(setting.Value))
        {
            try
            {
                stored = JsonSerializer.Deserialize<StoredAiProviderConfig>(setting.Value, new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            }
            catch { }
        }

        var storedProfile = !string.IsNullOrWhiteSpace(dto.ProfileId)
            ? stored?.Providers?.FirstOrDefault(p => p.Id == dto.ProfileId)
            : null;

        var resolvedBaseUrl = !string.IsNullOrWhiteSpace(dto.BaseUrl)
            ? dto.BaseUrl.Trim()
            : (!string.IsNullOrWhiteSpace(storedProfile?.BaseUrl) && string.Equals(storedProfile.Provider, provider, StringComparison.OrdinalIgnoreCase)
                ? storedProfile.BaseUrl.Trim()
                : (!string.IsNullOrWhiteSpace(stored?.BaseUrl) && string.Equals(stored.Provider, provider, StringComparison.OrdinalIgnoreCase)
                    ? stored.BaseUrl.Trim()
                    : (string.Equals(provider, "Gemini", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(_geminiOptions?.BaseUrl)
                        ? _geminiOptions.BaseUrl.Trim()
                        : GetDefaultBaseUrl(provider))));

        var apiKey = dto.ApiKey?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(apiKey) || apiKey.StartsWith("****", StringComparison.Ordinal))
        {
            if (storedProfile != null && AreSameProviderEndpoint(provider, resolvedBaseUrl, storedProfile.Provider, storedProfile.BaseUrl))
            {
                apiKey = ZhongWenHub.Business.AITutor.AiApiKeyProtector.Unprotect(storedProfile.ApiKey, _dataProtectionProvider);
            }
            else if (stored != null && AreSameProviderEndpoint(provider, resolvedBaseUrl, stored.Provider, stored.BaseUrl))
            {
                apiKey = ZhongWenHub.Business.AITutor.AiApiKeyProtector.Unprotect(stored.ApiKey, _dataProtectionProvider);
            }
            else
            {
                apiKey = string.Empty;
            }

            if (string.IsNullOrWhiteSpace(apiKey)
                && AreSameProviderEndpoint(
                    provider,
                    resolvedBaseUrl,
                    "Gemini",
                    !string.IsNullOrWhiteSpace(_geminiOptions?.BaseUrl) ? _geminiOptions.BaseUrl : GetDefaultBaseUrl("Gemini")))
            {
                apiKey = !string.IsNullOrWhiteSpace(_geminiOptions?.ApiKey)
                    ? _geminiOptions.ApiKey.Trim()
                    : (Environment.GetEnvironmentVariable("GEMINI_API_KEY")?.Trim() ?? string.Empty);
            }
        }

        var resolvedModel = !string.IsNullOrWhiteSpace(dto.Model)
            ? dto.Model.Trim()
            : (!string.IsNullOrWhiteSpace(storedProfile?.Model)
                ? storedProfile.Model.Trim()
                : (!string.IsNullOrWhiteSpace(stored?.Model)
                    ? stored.Model.Trim()
                    : (string.Equals(provider, "Gemini", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(_geminiOptions?.Model)
                        ? _geminiOptions.Model.Trim()
                        : string.Empty)));

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            return new TestAiConnectionResultDto
            {
                Success = false,
                StatusCode = 401,
                ErrorType = "AUTH_ERROR",
                Message = "Chưa cấu hình API Key cho provider này.",
                LatencyMs = (int)sw.ElapsedMilliseconds
            };
        }

        using var ownedHandler = _httpMessageHandler == null ? CreatePinnedPublicHttpHandler() : null;
        using var http = new System.Net.Http.HttpClient(_httpMessageHandler ?? ownedHandler!, disposeHandler: false)
        {
            Timeout = TimeSpan.FromSeconds(Math.Clamp(dto.TimeoutSeconds, 5, 30))
        };
        var availableModels = new List<string>();

        try
        {
            if (provider == "OpenAI")
            {
                var cleanBase = string.IsNullOrWhiteSpace(resolvedBaseUrl) ? "https://api.openai.com/v1" : resolvedBaseUrl.TrimEnd('/');
                if (cleanBase.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase))
                    cleanBase = cleanBase[..^"/chat/completions".Length];

                // 1. Optional /models check
                try
                {
                    using var modelsReq = new HttpRequestMessage(HttpMethod.Get, $"{cleanBase}/models");
                    modelsReq.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", apiKey);
                    using var modelsResp = await http.SendAsync(modelsReq, cancellationToken);
                    if (modelsResp.IsSuccessStatusCode)
                    {
                        var mJson = await modelsResp.Content.ReadAsStringAsync(cancellationToken);
                        using var mDoc = JsonDocument.Parse(mJson);
                        if (mDoc.RootElement.TryGetProperty("data", out var dataArr) && dataArr.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var item in dataArr.EnumerateArray().Take(15))
                            {
                                if (item.TryGetProperty("id", out var idEl) && idEl.GetString() is string mid)
                                    availableModels.Add(mid);
                            }
                        }
                    }
                }
                catch { }

                // 2. Tiny chat completion ping
                var chatPayload = JsonSerializer.Serialize(new
                {
                    model = string.IsNullOrWhiteSpace(resolvedModel) ? "gpt-4o-mini" : resolvedModel,
                    messages = new[] { new { role = "user", content = "ping" } },
                    max_tokens = 8
                });
                using var req = new HttpRequestMessage(HttpMethod.Post, $"{cleanBase}/chat/completions");
                req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", apiKey);
                req.Content = new StringContent(chatPayload, System.Text.Encoding.UTF8, "application/json");
                using var resp = await http.SendAsync(req, cancellationToken);
                var body = await resp.Content.ReadAsStringAsync(cancellationToken);
                sw.Stop();

                return ClassifyAiHttpResponse((int)resp.StatusCode, body, (int)sw.ElapsedMilliseconds, availableModels);
            }
            else
            {
                // Gemini REST check
                var cleanBase = string.IsNullOrWhiteSpace(resolvedBaseUrl)
                    ? "https://generativelanguage.googleapis.com/v1beta"
                    : resolvedBaseUrl.TrimEnd('/');
                var model = string.IsNullOrWhiteSpace(resolvedModel) ? "gemini-2.5-flash" : resolvedModel;

                try
                {
                    using var mReq = new HttpRequestMessage(HttpMethod.Get, $"{cleanBase}/models");
                    mReq.Headers.TryAddWithoutValidation("x-goog-api-key", apiKey);
                    using var mResp = await http.SendAsync(mReq, cancellationToken);
                    if (mResp.IsSuccessStatusCode)
                    {
                        var mJson = await mResp.Content.ReadAsStringAsync(cancellationToken);
                        using var mDoc = JsonDocument.Parse(mJson);
                        if (mDoc.RootElement.TryGetProperty("models", out var mArr) && mArr.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var item in mArr.EnumerateArray().Take(15))
                            {
                                if (item.TryGetProperty("name", out var nEl) && nEl.GetString() is string mName)
                                    availableModels.Add(mName.Replace("models/", ""));
                            }
                        }
                    }
                }
                catch { }

                var gemPayload = JsonSerializer.Serialize(new
                {
                    contents = new[] { new { parts = new[] { new { text = "ping" } } } },
                    generationConfig = new { maxOutputTokens = 8 }
                });
                using var req = new HttpRequestMessage(HttpMethod.Post, $"{cleanBase}/models/{Uri.EscapeDataString(model)}:generateContent");
                req.Headers.TryAddWithoutValidation("x-goog-api-key", apiKey);
                req.Content = new StringContent(gemPayload, System.Text.Encoding.UTF8, "application/json");
                using var resp = await http.SendAsync(req, cancellationToken);
                var body = await resp.Content.ReadAsStringAsync(cancellationToken);
                sw.Stop();

                return ClassifyAiHttpResponse((int)resp.StatusCode, body, (int)sw.ElapsedMilliseconds, availableModels);
            }
        }
        catch (OperationCanceledException)
        {
            sw.Stop();
            return new TestAiConnectionResultDto
            {
                Success = false,
                StatusCode = 504,
                ErrorType = "TIMEOUT",
                Message = "Hết thời gian chờ phản hồi từ AI Provider (Timeout).",
                LatencyMs = (int)sw.ElapsedMilliseconds,
                AvailableModels = availableModels
            };
        }
        catch (HttpRequestException ex)
        {
            sw.Stop();
            var safeMessage = ex.Message.Replace(apiKey, "****", StringComparison.Ordinal);
            return new TestAiConnectionResultDto
            {
                Success = false,
                StatusCode = 502,
                ErrorType = "NETWORK_ERROR",
                Message = $"Không thể kết nối tới endpoint: {safeMessage}",
                LatencyMs = (int)sw.ElapsedMilliseconds,
                AvailableModels = availableModels
            };
        }
    }

    private System.Net.Http.SocketsHttpHandler CreatePinnedPublicHttpHandler()
    {
        return new System.Net.Http.SocketsHttpHandler
        {
            AllowAutoRedirect = false,
            ConnectCallback = async (context, cancellationToken) =>
            {
                var host = context.DnsEndPoint.Host.Trim('[', ']');
                System.Net.IPAddress[] addresses;
                if (System.Net.IPAddress.TryParse(host, out var parsedIp))
                {
                    addresses = [parsedIp];
                }
                else
                {
                    addresses = _dnsResolver != null
                        ? await _dnsResolver(host, cancellationToken)
                        : await System.Net.Dns.GetHostAddressesAsync(host, cancellationToken);
                }

                if (addresses.Length == 0 || addresses.Any(IsDisallowedIp))
                {
                    throw new System.Net.Http.HttpRequestException("Blocked non-public IP address during connection.");
                }

                var targetIp = addresses[0];
                var socket = new System.Net.Sockets.Socket(targetIp.AddressFamily, System.Net.Sockets.SocketType.Stream, System.Net.Sockets.ProtocolType.Tcp)
                {
                    NoDelay = true
                };
                try
                {
                    await socket.ConnectAsync(targetIp, context.DnsEndPoint.Port, cancellationToken);
                    return new System.Net.Sockets.NetworkStream(socket, ownsSocket: true);
                }
                catch
                {
                    socket.Dispose();
                    throw;
                }
            }
        };
    }

    private static TestAiConnectionResultDto ClassifyAiHttpResponse(int statusCode, string body, int latencyMs, List<string> availableModels)
    {
        if (statusCode >= 200 && statusCode < 300)
        {
            return new TestAiConnectionResultDto
            {
                Success = true,
                StatusCode = statusCode,
                ErrorType = "OK",
                Message = $"Kết nối thành công ({latencyMs} ms).",
                LatencyMs = latencyMs,
                AvailableModels = availableModels
            };
        }

        var lower = (body ?? string.Empty).ToLowerInvariant();
        if (statusCode is 401 or 403)
        {
            return new TestAiConnectionResultDto
            {
                Success = false,
                StatusCode = statusCode,
                ErrorType = "AUTH_ERROR",
                Message = "Lỗi xác thực API Key (401/403 Unauthorized).",
                LatencyMs = latencyMs,
                AvailableModels = availableModels
            };
        }
        if (statusCode == 429)
        {
            var isQuota = lower.Contains("quota") || lower.Contains("insufficient_quota") || lower.Contains("billing");
            return new TestAiConnectionResultDto
            {
                Success = false,
                StatusCode = statusCode,
                ErrorType = isQuota ? "QUOTA_EXCEEDED" : "RATE_LIMIT",
                Message = isQuota ? "Hết hạn mức sử dụng (Quota exceeded)." : "Vượt giới hạn tốc độ gọi API (Rate limit 429).",
                LatencyMs = latencyMs,
                AvailableModels = availableModels
            };
        }
        if (statusCode == 404 || lower.Contains("model") && (lower.Contains("not found") || lower.Contains("invalid") || lower.Contains("does not exist")))
        {
            return new TestAiConnectionResultDto
            {
                Success = false,
                StatusCode = statusCode,
                ErrorType = "INVALID_MODEL",
                Message = "Model ID không tồn tại hoặc không được hỗ trợ bởi provider.",
                LatencyMs = latencyMs,
                AvailableModels = availableModels
            };
        }

        return new TestAiConnectionResultDto
        {
            Success = false,
            StatusCode = statusCode,
            ErrorType = "PROVIDER_ERROR",
            Message = $"Provider trả về mã lỗi HTTP {statusCode}.",
            LatencyMs = latencyMs,
            AvailableModels = availableModels
        };
    }

    public async Task<List<AdminTeachingPackageOversightDto>> GetAdminTeachingPackagesAsync(CancellationToken cancellationToken = default)
    {
        var packages = await (
            from p in _dbContext.TeachingPackages.AsNoTracking()
            join u in _dbContext.Users.AsNoTracking() on p.TeacherId equals u.Id
            join c in _dbContext.TeachingClasses.AsNoTracking() on p.LinkedClassId equals c.Id into clsJoin
            from cls in clsJoin.DefaultIfEmpty()
            orderby p.CreatedAt descending
            select new
            {
                p.Id,
                p.Title,
                p.TeacherId,
                TeacherName = u.DisplayName,
                TeacherEmail = u.Email ?? string.Empty,
                PriceVnd = p.FeeVnd,
                p.TotalSessions,
                TargetClassId = p.LinkedClassId,
                TargetClassName = cls != null ? cls.Name : null,
                p.Status,
                p.SubmittedForApprovalAt,
                p.ReviewedByAdminId,
                p.ReviewedAt,
                p.RejectionReason,
                p.CreatedAt
            }
        ).ToListAsync(cancellationToken);

        var pkgIds = packages.Select(p => p.Id).ToList();
        var enrollments = pkgIds.Count > 0
            ? await _dbContext.TeachingPackageEnrollments.AsNoTracking()
                .Where(e => pkgIds.Contains(e.PackageId))
                .Select(e => new { e.PackageId, e.Status })
                .ToListAsync(cancellationToken)
            : new();

        return packages.Select(p =>
        {
            var pkgEnrollments = enrollments.Where(e => e.PackageId == p.Id).ToList();
            return new AdminTeachingPackageOversightDto
            {
                Id = p.Id,
                Title = p.Title,
                TeacherId = p.TeacherId,
                TeacherName = p.TeacherName,
                TeacherEmail = p.TeacherEmail,
                PriceVnd = p.PriceVnd,
                TotalSessions = p.TotalSessions,
                TargetClassId = p.TargetClassId,
                TargetClassName = p.TargetClassName,
                TotalEnrollments = pkgEnrollments.Count,
                PendingEnrollments = pkgEnrollments.Count(e => e.Status == "PENDING"),
                ApprovedEnrollments = pkgEnrollments.Count(e => e.Status == "APPROVED"),
                Status = p.Status,
                SubmittedForApprovalAt = p.SubmittedForApprovalAt,
                ReviewedByAdminId = p.ReviewedByAdminId,
                ReviewedAt = p.ReviewedAt,
                RejectionReason = p.RejectionReason,
                CreatedAt = p.CreatedAt
            };
        }).ToList();
    }

    public async Task<AdminTeachingPackageOversightDto?> UpdateAdminTeachingPackageStatusAsync(Guid packageId, string status, CancellationToken cancellationToken = default)
    {
        var normalized = (status ?? string.Empty).Trim().ToUpperInvariant();
        if (normalized == "APPROVED" || normalized == "PUBLISHED") normalized = "OPEN";
        if (normalized is not ("DRAFT" or "PENDING_APPROVAL" or "OPEN" or "REJECTED" or "IN_PROGRESS" or "COMPLETED" or "CANCELLED" or "ARCHIVED"))
        {
            throw new ArgumentException("Trạng thái khóa học không hợp lệ.");
        }

        var pkg = await _dbContext.TeachingPackages.FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken);
        if (pkg == null) return null;

        if (normalized == "OPEN") await EnsurePackageCohortAsync(pkg, cancellationToken);
        pkg.Status = normalized;
        if (normalized is "OPEN" or "REJECTED")
        {
            pkg.ReviewedAt = DateTime.UtcNow;
        }
        pkg.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);

        var all = await GetAdminTeachingPackagesAsync(cancellationToken);
        return all.FirstOrDefault(x => x.Id == packageId);
    }

    public async Task<AdminTeachingPackageOversightDto?> ApproveTeachingPackageAsync(Guid packageId, Guid adminId, CancellationToken cancellationToken = default)
    {
        async Task<bool> ApproveAsync()
        {
            await using var transaction = _dbContext.Database.IsRelational()
                ? await _dbContext.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken)
                : null;
            try
            {
                var pkg = await _dbContext.TeachingPackages.FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken);
                if (pkg == null) return false;

                if (!string.Equals(pkg.Status, "PENDING_APPROVAL", StringComparison.OrdinalIgnoreCase) &&
                    !string.Equals(pkg.Status, "APPROVED", StringComparison.OrdinalIgnoreCase))
                {
                    throw new ArgumentException("Chỉ có thể duyệt gói giảng dạy đang ở trạng thái chờ duyệt (PENDING_APPROVAL).");
                }

                await EnsurePackageCohortAsync(pkg, cancellationToken);
                pkg.Status = "OPEN";
                pkg.ReviewedByAdminId = adminId;
                pkg.ReviewedAt = DateTime.UtcNow;
                pkg.RejectionReason = null;
                pkg.UpdatedAt = DateTime.UtcNow;
                await _dbContext.SaveChangesAsync(cancellationToken);
                if (transaction != null) await transaction.CommitAsync(cancellationToken);
                return true;
            }
            catch
            {
                if (transaction != null) _dbContext.ChangeTracker.Clear();
                throw;
            }
        }

        // Serialize approval with cohort creation so concurrent reviews cannot create two classes.
        var approved = _dbContext.Database.IsRelational()
            ? await _dbContext.Database.CreateExecutionStrategy().ExecuteAsync(ApproveAsync)
            : await ApproveAsync();
        if (!approved) return null;

        var all = await GetAdminTeachingPackagesAsync(cancellationToken);
        return all.FirstOrDefault(x => x.Id == packageId);
    }

    private async Task EnsurePackageCohortAsync(ZhongWenHub.Data.Entities.Teacher.TeachingPackage pkg, CancellationToken cancellationToken)
    {
        if (pkg.LinkedClassId.HasValue)
        {
            if (await _dbContext.TeachingPackages.AnyAsync(p => p.Id != pkg.Id && p.LinkedClassId == pkg.LinkedClassId, cancellationToken))
                throw new InvalidOperationException("Lớp học đã liên kết với một khóa học khác.");
            var linked = await _dbContext.TeachingClasses.FirstOrDefaultAsync(
                c => c.Id == pkg.LinkedClassId.Value && c.TeacherId == pkg.TeacherId, cancellationToken);
            if (linked == null)
                throw new InvalidOperationException("Lớp học liên kết không tồn tại hoặc không thuộc giảng viên phụ trách.");
            if (linked.IsArchived || linked.Status == "ARCHIVED")
                throw new InvalidOperationException("Không thể mở lớp học đã lưu trữ.");
            linked.Name = pkg.Title;
            linked.Description = pkg.Description;
            linked.HskLevelId = pkg.HskLevelId;
            linked.CourseId = pkg.CourseId;
            linked.Capacity = pkg.Capacity;
            linked.StartDate = (pkg.StartDate ?? linked.StartDate).Date;
            linked.EndDate = pkg.EndDate?.Date;
            if (linked.Status == "DRAFT") linked.Status = "UPCOMING";
            linked.UpdatedAt = DateTime.UtcNow;
            return;
        }

        var start = (pkg.StartDate ?? DateTime.UtcNow.Date).Date;
        var cohort = new ZhongWenHub.Data.Entities.Teacher.TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = pkg.TeacherId,
            Name = pkg.Title,
            Code = $"PKG-{Guid.NewGuid():N}"[..20],
            Description = pkg.Description,
            HskLevelId = pkg.HskLevelId,
            CourseId = pkg.CourseId,
            Status = "UPCOMING",
            Capacity = pkg.Capacity,
            StartDate = start,
            EndDate = pkg.EndDate?.Date,
            LocationType = "ONLINE",
            IsArchived = false,
            IsScheduleConfirmed = false,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        _dbContext.TeachingClasses.Add(cohort);
        pkg.LinkedClassId = cohort.Id;
    }

    public async Task<AdminTeachingPackageOversightDto?> RejectTeachingPackageAsync(Guid packageId, Guid adminId, string reason, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new ArgumentException("Vui lòng nhập lý do từ chối gói giảng dạy.");
        }

        var pkg = await _dbContext.TeachingPackages.FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken);
        if (pkg == null) return null;

        if (!string.Equals(pkg.Status, "PENDING_APPROVAL", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(pkg.Status, "REJECTED", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Chỉ có thể từ chối gói giảng dạy đang ở trạng thái chờ duyệt (PENDING_APPROVAL).");
        }

        pkg.Status = "REJECTED";
        pkg.ReviewedByAdminId = adminId;
        pkg.ReviewedAt = DateTime.UtcNow;
        pkg.RejectionReason = reason.Trim();
        pkg.UpdatedAt = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync(cancellationToken);

        var all = await GetAdminTeachingPackagesAsync(cancellationToken);
        return all.FirstOrDefault(x => x.Id == packageId);
    }
}
