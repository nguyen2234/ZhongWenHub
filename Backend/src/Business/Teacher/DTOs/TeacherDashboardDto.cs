using System;
using System.Collections.Generic;

namespace ZhongWenHub.Business.Teacher.DTOs;

public class TeacherDashboardFilterDto
{
    public string Range { get; set; } = "30d"; // today, 7d, 30d, 90d, custom
    public DateTime? StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public Guid? ClassId { get; set; }
    public string Status { get; set; } = "ALL";
    public string MetricGroup { get; set; } = "all"; // all, classes, assignments, packages, students, support
}

public class TeacherKpiMetricsDto
{
    public int TotalClassesCount { get; set; }
    public int ActiveClassesCount { get; set; }
    public int TotalEnrolledStudents { get; set; }
    public int UpcomingSessionsCount { get; set; }
    public int ActiveAssignmentsCount { get; set; }
    public int PendingSubmissionsCount { get; set; }
    public int PublishedResultsCount { get; set; }
    public double AssignmentCompletionRate { get; set; }
    public double? AverageAttendanceRate { get; set; }
    public int PendingPackageEnrollmentsCount { get; set; }
    public int PendingPackageApprovalsCount { get; set; }
    public int AtRiskStudentsCount { get; set; }
    public int UnreadSupportCount { get; set; }
    public int UnreadNotificationsCount { get; set; }
    public double WeeklyTeachingHours { get; set; }
}

public class TeacherDashboardTimePointDto
{
    public string DateKey { get; set; } = string.Empty;
    public string DateLabel { get; set; } = string.Empty;
    public int AssignmentsAssigned { get; set; }
    public int SubmissionsCount { get; set; }
    public double? AverageScore { get; set; }
    public int PackageEnrollments { get; set; }
    public int LearningActivities { get; set; }
}

public class TeacherClassPerformanceBarDto
{
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public string ClassCode { get; set; } = string.Empty;
    public int StudentCount { get; set; }
    public double? AverageScore { get; set; }
    public double CompletionRate { get; set; }
}

public class TeacherDashboardChartsDto
{
    public List<TeacherDashboardTimePointDto> TimeSeries { get; set; } = new();
    public List<TeacherClassPerformanceBarDto> ClassPerformance { get; set; } = new();
    public int CompletedSubmissions { get; set; }
    public int InProgressSubmissions { get; set; }
    public int PendingGradingSubmissions { get; set; }
}

public class UpcomingDueAssignmentDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public Guid? ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public DateTime? DueDate { get; set; }
    public int SubmittedCount { get; set; }
    public int TargetCount { get; set; }
}

public class PendingPackageEnrollmentItemDto
{
    public Guid EnrollmentId { get; set; }
    public Guid PackageId { get; set; }
    public string PackageTitle { get; set; } = string.Empty;
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public decimal AgreedPriceVnd { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class AtRiskStudentItemDto
{
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public double? AverageScore { get; set; }
    public double? AttendanceRate { get; set; }
    public string Reason { get; set; } = string.Empty;
}

public class TeacherSupportSummaryItemDto
{
    public Guid TicketId { get; set; }
    public string TicketCode { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public DateTime UpdatedAt { get; set; }
}

public class UpcomingTeachingSessionDto
{
    public string Id { get; set; } = string.Empty;
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public string ClassCode { get; set; } = string.Empty;
    public string HskLevelName { get; set; } = string.Empty;
    public string HskLevelColor { get; set; } = "#4338ca";
    public string DayOfWeekText { get; set; } = string.Empty;
    public string DateFormatted { get; set; } = string.Empty;
    public string TimeRange { get; set; } = string.Empty;
    public string LocationType { get; set; } = "ONLINE";
    public string? MeetingUrl { get; set; }
    public string? RoomLocation { get; set; }
    public int EnrolledStudentsCount { get; set; }
    public string? LessonTopicPreview { get; set; }
    public bool IsToday { get; set; }
}

public class DemoSubmissionItemDto
{
    public string Id { get; set; } = string.Empty;
    public string AssignmentId { get; set; } = string.Empty;
    public string AssignmentTitle { get; set; } = string.Empty;
    public string ClassId { get; set; } = string.Empty;
    public string ClassName { get; set; } = string.Empty;
    public string StudentId { get; set; } = string.Empty;
    public string StudentName { get; set; } = string.Empty;
    public string? StudentAvatarUrl { get; set; }
    public string SubmittedAt { get; set; } = string.Empty;
    public string SubmittedTimeAgo { get; set; } = string.Empty;
    public string Status { get; set; } = "SUBMITTED";
    public double? Score { get; set; }
}

public class RecentClassActivityDto
{
    public string Id { get; set; } = string.Empty;
    public string Timestamp { get; set; } = string.Empty;
    public string TimeAgo { get; set; } = string.Empty;
    public string Type { get; set; } = "SYSTEM";
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? ClassId { get; set; }
}

public class TeacherQuickActionDto
{
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Path { get; set; } = string.Empty;
    public string IconName { get; set; } = "classes";
    public string? Badge { get; set; }
}

public class TeacherDashboardDto
{
    public Guid TeacherId { get; set; }
    public string TeacherName { get; set; } = string.Empty;
    public string TeacherEmail { get; set; } = string.Empty;
    public DateTime FilterStartUtc { get; set; }
    public DateTime FilterEndUtc { get; set; }
    public TeacherKpiMetricsDto Metrics { get; set; } = new();
    public TeacherDashboardChartsDto Charts { get; set; } = new();
    public List<UpcomingTeachingSessionDto> UpcomingSessions { get; set; } = new();
    public List<ClassSummaryDto> ActiveClasses { get; set; } = new();
    public List<UpcomingDueAssignmentDto> UpcomingDueAssignments { get; set; } = new();
    public List<DemoSubmissionItemDto> PendingSubmissions { get; set; } = new();
    public List<PendingPackageEnrollmentItemDto> PendingEnrollments { get; set; } = new();
    public List<AtRiskStudentItemDto> AtRiskStudents { get; set; } = new();
    public List<TeacherSupportSummaryItemDto> OpenSupportTickets { get; set; } = new();
    public List<RecentClassActivityDto> RecentActivities { get; set; } = new();
    public List<TeacherQuickActionDto> QuickActions { get; set; } = new();
}
