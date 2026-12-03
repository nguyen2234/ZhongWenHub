using System;
using System.Collections.Generic;

namespace ZhongWenHub.Business.Teacher.DTOs;

public class ScoreTrendPointDto
{
    public string Date { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public double ScorePercent { get; set; }
}

public class ScoreDistributionBucketDto
{
    public string Label { get; set; } = string.Empty;
    public int Count { get; set; }
}

public class AIAnalyticsInterpretationDto
{
    public string Summary { get; set; } = string.Empty;
    public List<string> MasteredAreas { get; set; } = new();
    public List<string> WeakAreas { get; set; } = new();
    public List<string> Recommendations { get; set; } = new();
    public string? RecommendedLessonTopic { get; set; }
    public string? RecommendedAssignmentTopic { get; set; }
    public string Provider { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
}

public class StudentLearningAnalyticsDto
{
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public DateTime FromUtc { get; set; }
    public DateTime ToUtc { get; set; }
    public int AssignedCount { get; set; }
    public int SubmissionCount { get; set; }
    public int GradedCount { get; set; }
    public double CompletionRate { get; set; }
    public double? AverageScorePercent { get; set; }
    public double? PassRate { get; set; }
    public double? AttendanceRate { get; set; }
    public List<ScoreTrendPointDto> ScoreTrend { get; set; } = new();
    public List<string> WeakQuestionTypes { get; set; } = new();
    public bool InsufficientData { get; set; }
    public string? InsufficientDataReason { get; set; }
    public string InterpretationStatus { get; set; } = "SKIPPED"; // READY, SKIPPED, INSUFFICIENT_DATA, UNAVAILABLE
    public string? InterpretationErrorCode { get; set; }
    public string? InterpretationError { get; set; }
    public AIAnalyticsInterpretationDto? Interpretation { get; set; }
}

public class ClassLearningAnalyticsDto
{
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public DateTime FromUtc { get; set; }
    public DateTime ToUtc { get; set; }
    public int StudentCount { get; set; }
    public int SubmissionCount { get; set; }
    public int GradedCount { get; set; }
    public double CompletionRate { get; set; }
    public double? AverageScorePercent { get; set; }
    public double? PassRate { get; set; }
    public double? AttendanceRate { get; set; }
    public List<ScoreDistributionBucketDto> ScoreDistribution { get; set; } = new();
    public List<AtRiskStudentItemDto> AtRiskStudents { get; set; } = new();
    public bool InsufficientData { get; set; }
    public string? InsufficientDataReason { get; set; }
    public string InterpretationStatus { get; set; } = "SKIPPED";
    public string? InterpretationErrorCode { get; set; }
    public string? InterpretationError { get; set; }
    public AIAnalyticsInterpretationDto? Interpretation { get; set; }
}
