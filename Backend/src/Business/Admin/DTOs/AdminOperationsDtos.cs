using System;
using System.Collections.Generic;

namespace ZhongWenHub.Business.Admin.DTOs;

public class AdminAIServiceStatusDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string Provider { get; set; } = string.Empty;
    public int? LatencyMs { get; set; }
    public double? SuccessRate { get; set; }
    public string? Uptime { get; set; }
    public double? UsagePercent { get; set; }
    public string Status { get; set; } = "UNKNOWN";
    public string Description { get; set; } = string.Empty;
    public int TotalEvents { get; set; }
}

public class AdminAiRecentErrorDto
{
    public DateTime CreatedAt { get; set; }
    public string Feature { get; set; } = string.Empty;
    public string Provider { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string ErrorCode { get; set; } = string.Empty;
    public int LatencyMs { get; set; }
}

public class AdminAIOperationsStatsDto
{
    public int TotalRequests { get; set; }
    public int SuccessRequests { get; set; }
    public int FailedRequests { get; set; }
    public int? AverageLatencyMs { get; set; }
    public double? SuccessRate { get; set; }
    public int? TotalTokens { get; set; }
    public List<AdminAIServiceStatusDto> Services { get; set; } = new();
    public List<AdminAiRecentErrorDto> RecentErrors { get; set; } = new();
}

public class AdminHskLevelDistributionDto
{
    public string Level { get; set; } = string.Empty;
    public int Count { get; set; }
    public double Percentage { get; set; }
    public string Color { get; set; } = string.Empty;
}

public class AdminSkillMetricDto
{
    public string Skill { get; set; } = string.Empty;
    public int Hours { get; set; }
    public int AvgScore { get; set; }
}

public class AdminAnalyticsReportDto
{
    public int ActiveStudents { get; set; }
    public double CompletionRate { get; set; }
    public int LearningHours { get; set; }
    public double RetentionRate { get; set; }
    public List<AdminHskLevelDistributionDto> HskDistribution { get; set; } = new();
    public List<AdminSkillMetricDto> SkillMetrics { get; set; } = new();
}

public class AdminSystemSettingsDto
{
    public string PlatformName { get; set; } = "ZhongWenHub (中文社)";
    public string ContactEmail { get; set; } = "admin@zhongwenhub.edu.vn";
    public string Slogan { get; set; } = "Nền tảng đào tạo HSK và Tiếng Trung Thương mại Thông minh";
    public string DefaultLanguage { get; set; } = "vi-VN";
    public string Timezone { get; set; } = "Asia/Ho_Chi_Minh";
    public int MaxLoginAttempts { get; set; } = 5;
    public int SessionTimeoutMinutes { get; set; } = 60;
    public bool Require2FA { get; set; } = false;
    public string SystemNotice { get; set; } = "Hệ thống hoạt động ổn định trên nền tảng ASP.NET Core 10 & SQL Server.";
    public bool IsMaintenanceMode { get; set; } = false;
    public DateTime LastUpdatedAt { get; set; } = DateTime.UtcNow;
}

public class AdminAiProviderProfileDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Provider { get; set; } = "Gemini";
    public string BaseUrl { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string ApiKeyMasked { get; set; } = string.Empty;
    public bool HasApiKey { get; set; }
    public string Protocol { get; set; } = "OpenAI-Compatible";
    public string ServiceType { get; set; } = "LLM";
    public bool IsEnabled { get; set; } = true;
    public int TimeoutSeconds { get; set; } = 30;
    public int DailyLimit { get; set; } = 0; // 0 = unlimited
}

public class UpdateAdminAiProviderProfileDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Provider { get; set; } = "Gemini";
    public string BaseUrl { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string? ApiKey { get; set; }
    public string Protocol { get; set; } = "OpenAI-Compatible";
    public string ServiceType { get; set; } = "LLM";
    public bool IsEnabled { get; set; } = true;
    public int TimeoutSeconds { get; set; } = 30;
    public int DailyLimit { get; set; } = 0;
}

public class AdminAiProviderConfigDto
{
    public string Provider { get; set; } = "Gemini";
    public string BaseUrl { get; set; } = string.Empty;
    public string Model { get; set; } = "gemini-2.5-flash";
    public string ApiKeyMasked { get; set; } = string.Empty;
    public bool HasApiKey { get; set; }
    public string ConnectionStatus { get; set; } = "UNCONFIGURED"; // UNCONFIGURED, CONFIGURED, CONNECTED
    public DateTime? LastVerifiedAt { get; set; }
    public List<AdminAiProviderProfileDto> Providers { get; set; } = new();
    public Dictionary<string, string> FeatureRouting { get; set; } = new();
}

public class UpdateAdminAiProviderConfigDto
{
    public string Provider { get; set; } = "Gemini";
    public string BaseUrl { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string? ApiKey { get; set; }
    public int? TimeoutSeconds { get; set; }
    public int? DailyLimit { get; set; }
    public bool VerifyConnection { get; set; }
    public List<UpdateAdminAiProviderProfileDto>? Providers { get; set; }
    public Dictionary<string, string>? FeatureRouting { get; set; }
}

public class TestAiConnectionRequestDto
{
    public string? ProfileId { get; set; }
    public string Provider { get; set; } = "Gemini";
    public string BaseUrl { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string? ApiKey { get; set; }
    public int TimeoutSeconds { get; set; } = 15;
}

public class TestAiConnectionResultDto
{
    public bool Success { get; set; }
    public int StatusCode { get; set; }
    public string ErrorType { get; set; } = string.Empty; // OK, AUTH_ERROR, QUOTA_EXCEEDED, RATE_LIMIT, INVALID_MODEL, TIMEOUT, NETWORK_ERROR, INVALID_URL
    public string Message { get; set; } = string.Empty;
    public int LatencyMs { get; set; }
    public List<string> AvailableModels { get; set; } = new();
}

public class VerifyAndSaveAiConfigResultDto
{
    public bool Saved { get; set; }
    public AdminAiProviderConfigDto? Config { get; set; }
    public TestAiConnectionResultDto TestResult { get; set; } = new();
}

public class AdminTeachingPackageOversightDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public Guid TeacherId { get; set; }
    public string TeacherName { get; set; } = string.Empty;
    public string TeacherEmail { get; set; } = string.Empty;
    public decimal PriceVnd { get; set; }
    public int TotalSessions { get; set; }
    public Guid? TargetClassId { get; set; }
    public string? TargetClassName { get; set; }
    public int TotalEnrollments { get; set; }
    public int PendingEnrollments { get; set; }
    public int ApprovedEnrollments { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTime? SubmittedForApprovalAt { get; set; }
    public Guid? ReviewedByAdminId { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? RejectionReason { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class UpdateAdminTeachingPackageStatusDto
{
    public string Status { get; set; } = string.Empty; // DRAFT, PENDING_APPROVAL, APPROVED, REJECTED, PUBLISHED, ARCHIVED
    public string? Reason { get; set; }
}

public class RejectAdminTeachingPackageDto
{
    public string Reason { get; set; } = string.Empty;
}
