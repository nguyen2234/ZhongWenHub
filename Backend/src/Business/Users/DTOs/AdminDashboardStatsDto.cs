namespace ZhongWenHub.Business.Users.DTOs;

public class AdminDashboardFilterDto
{
    public string? Range { get; set; } = "30d"; // today, 7d, 30d, 90d, custom
    public DateTime? StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public string? Role { get; set; } // ALL, STUDENT, TEACHER, SUPPORT, CONTENT_MANAGER, ADMIN
    public string? VipPlan { get; set; } // ALL, FREE, BASIC, PREMIUM
    public string? Status { get; set; } // ALL, ACTIVE, LOCKED, PENDING
    public Guid? TeacherId { get; set; }
    public Guid? ClassId { get; set; }
    public string? Category { get; set; } // all, users, learning, vip, teaching, classes, ai, support, revenue
}

public class AdminActivityDto
{
    public string Id { get; set; } = string.Empty;
    public string ActionText { get; set; } = string.Empty;
    public string TargetName { get; set; } = string.Empty;
    public string ActorName { get; set; } = string.Empty;
    public string TimeAgo { get; set; } = string.Empty;
    public string Timestamp { get; set; } = string.Empty;
    public string Category { get; set; } = "system";
}

public class AdminDashboardDailyPointDto
{
    public string Date { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public int UserRegistrations { get; set; }
    public int LearningSessions { get; set; }
    public int CompletedLessons { get; set; }
    public int PracticeSubmissions { get; set; }
    public int VipSubscriptions { get; set; }
    public int PackageEnrollments { get; set; }
    public int AssignmentSubmissions { get; set; }
    public int AiRequests { get; set; }
    public decimal ConfirmedRevenueVnd { get; set; }
}

public class AdminDashboardDistributionItemDto
{
    public string Key { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public int Count { get; set; }
    public double Percentage { get; set; }
}

public class AdminDashboardAiFeatureItemDto
{
    public string Feature { get; set; } = string.Empty;
    public int TotalRequests { get; set; }
    public int SuccessRequests { get; set; }
    public int FailedRequests { get; set; }
    public int AvgLatencyMs { get; set; }
    public int TotalTokens { get; set; }
}

public class AdminDashboardOptionDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
}

public class AdminDashboardClassOptionDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public Guid TeacherId { get; set; }
}

public class AdminDashboardStatsDto
{
    public string AppliedRange { get; set; } = "30d";
    public DateTime AppliedStartDateUtc { get; set; }
    public DateTime AppliedEndDateUtc { get; set; }

    public int TotalStudents { get; set; }
    public int ActiveStudentsInRange { get; set; }
    public int NewUsersInRange { get; set; }
    public int TotalTeachers { get; set; }
    public int ActiveTeachersInRange { get; set; }
    public int TotalStaff { get; set; }
    public int? TotalCourses { get; set; }
    public int? TotalClasses { get; set; }
    public int ActiveClassesCount { get; set; }
    public int NewClassesInRange { get; set; }

    // VIP & Teaching Packages
    public int ActiveVipSubscriptions { get; set; }
    public int NewVipSubscriptionsInRange { get; set; }
    public int TotalPackageEnrollments { get; set; }
    public int NewPackageEnrollmentsInRange { get; set; }

    // Support
    public int? PendingSupportTickets { get; set; }
    public int NewSupportTicketsInRange { get; set; }
    public int OpenSupportTickets { get; set; }
    public int InProgressSupportTickets { get; set; }
    public int ResolvedSupportTickets { get; set; }

    // Users status
    public int ActiveUsers { get; set; }
    public int LockedUsers { get; set; }
    public int NewUsers30d { get; set; }

    // Learning & Assignments in range
    public int TotalLearningSessionsInRange { get; set; }
    public int TotalCompletedLessonsInRange { get; set; }
    public int TotalAssignmentsInRange { get; set; }
    public int TotalAssignmentSubmissionsInRange { get; set; }

    // AI Usage in range
    public int TotalAiRequestsInRange { get; set; }
    public int AiSuccessRequestsInRange { get; set; }
    public int AiFailedRequestsInRange { get; set; }
    public int RecentAiFailuresCount { get; set; }

    // Confirmed Revenue in range
    public int ConfirmedTransactionsInRange { get; set; }
    public decimal ConfirmedRevenueVndInRange { get; set; }

    // Content Scale metrics from real database
    public int TotalVocabularies { get; set; }
    public int TotalGrammarPoints { get; set; }
    public int TotalCharacters { get; set; }
    public int TotalLessons { get; set; }
    public int TotalExercises { get; set; }
    public int TotalVideos { get; set; }
    public int TotalExams { get; set; }
    public int PendingModerationCount { get; set; }

    // Series & Breakdowns
    public List<AdminDashboardDailyPointDto> DailySeries { get; set; } = new();
    public List<AdminDashboardDistributionItemDto> VipPlanDistribution { get; set; } = new();
    public List<AdminDashboardDistributionItemDto> RoleDistribution { get; set; } = new();
    public List<AdminDashboardDistributionItemDto> SupportByStatus { get; set; } = new();
    public List<AdminDashboardAiFeatureItemDto> AiByFeature { get; set; } = new();
    public List<AdminDashboardOptionDto> TeacherOptions { get; set; } = new();
    public List<AdminDashboardClassOptionDto> ClassOptions { get; set; } = new();

    // Recent Activities from real database events
    public List<AdminActivityDto> RecentActivities { get; set; } = new();
}
