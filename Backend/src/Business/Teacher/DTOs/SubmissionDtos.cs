using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ZhongWenHub.Business.Teacher.DTOs;

public class StudentAnswerItemDto
{
    [Required]
    public Guid QuestionId { get; set; }
    public string? SelectedOption { get; set; }
    public string? TextAnswer { get; set; }
}

public class SubmitHomeworkDto
{
    [Required]
    public List<StudentAnswerItemDto> Answers { get; set; } = new();
    public int TimeSpentSeconds { get; set; }
}

public class StudentHomeworkSummaryDto
{
    public Guid AssignmentId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string HskLevelId { get; set; } = "level-hsk-1";
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public DateTime? DueDate { get; set; }
    public int TimeLimitMinutes { get; set; }
    public int MaxAttempts { get; set; }
    public int AttemptsUsed { get; set; }
    public string Status { get; set; } = "NOT_STARTED"; // NOT_STARTED, IN_PROGRESS, SUBMITTED, GRADED, LATE
    public double? BestScore { get; set; }
    public double MaxScore { get; set; }
    public bool? IsPassed { get; set; }
    public Guid? LastSubmissionId { get; set; }
}

public class StudentTakingQuestionDto
{
    public Guid Id { get; set; }
    public string Prompt { get; set; } = string.Empty;
    public string QuestionType { get; set; } = "SINGLE_CHOICE";
    public List<string>? Options { get; set; }
    public List<string>? SentenceTokens { get; set; }
    public StudentHomeworkMatchingDataDto? MatchingData { get; set; }
    public double Points { get; set; }
    public int OrderIndex { get; set; }
}

public record StudentHomeworkMatchingItemDto(string Id, string Text);
public record StudentHomeworkMatchingDataDto(
    List<StudentHomeworkMatchingItemDto> LeftItems,
    List<StudentHomeworkMatchingItemDto> RightItems);

public class StudentAssignmentTakingDto
{
    public Guid SubmissionId { get; set; }
    public Guid AssignmentId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public int TimeLimitMinutes { get; set; }
    public int MaxAttempts { get; set; }
    public int AttemptNumber { get; set; }
    public DateTime StartedAt { get; set; }
    public double TotalPoints { get; set; }
    public int DraftVersion { get; set; }
    public int TimeSpentSeconds { get; set; }
    public List<StudentAnswerItemDto> DraftAnswers { get; set; } = new();
    public List<StudentTakingQuestionDto> Questions { get; set; } = new();
}

public class SaveHomeworkDraftDto
{
    public int ClientSequence { get; set; }
    public int TimeSpentSeconds { get; set; }
    public List<StudentAnswerItemDto> Answers { get; set; } = new();
}

public class SaveHomeworkDraftResponseDto
{
    public Guid SubmissionId { get; set; }
    public int DraftVersion { get; set; }
    public DateTime SavedAt { get; set; }
    public bool StaleIgnored { get; set; }
}

public class QuestionReviewItemDto
{
    public Guid QuestionId { get; set; }
    public string Prompt { get; set; } = string.Empty;
    public string QuestionType { get; set; } = "SINGLE_CHOICE";
    public List<string>? Options { get; set; }
    public string? StudentAnswer { get; set; }
    public string? CorrectAnswer { get; set; }
    public string? Explanation { get; set; }
    public double PointsEarned { get; set; }
    public double MaxPoints { get; set; }
    public bool IsCorrect { get; set; }
}

public class StudentHomeworkResultDto
{
    public Guid SubmissionId { get; set; }
    public Guid AssignmentId { get; set; }
    public string AssignmentTitle { get; set; } = string.Empty;
    public double Score { get; set; }
    public double MaxScore { get; set; }
    public bool IsPassed { get; set; }
    public string Status { get; set; } = "SUBMITTED";
    public int TimeSpentSeconds { get; set; }
    public DateTime SubmittedAt { get; set; }
    public string? FeedbackNote { get; set; }
    public bool ShowReview { get; set; }
    public List<QuestionReviewItemDto>? ReviewQuestions { get; set; }
}

public class TeacherSubmissionItemDto
{
    public Guid Id { get; set; }
    public Guid AssignmentId { get; set; }
    public string AssignmentTitle { get; set; } = string.Empty;
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string StudentEmail { get; set; } = string.Empty;
    public string? StudentAvatarUrl { get; set; }
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public int AttemptNumber { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public string Status { get; set; } = "SUBMITTED";
    public double Score { get; set; }
    public double MaxScore { get; set; }
    public bool IsPassed { get; set; }
    public int TimeSpentSeconds { get; set; }
    public string? FeedbackNote { get; set; }
    public DateTime? GradedAt { get; set; }
    public bool IsResultPublished { get; set; }
    public DateTime? PublishedAt { get; set; }
    public bool RetakeRequested { get; set; }
}

public class TeacherSubmissionDetailDto : TeacherSubmissionItemDto
{
    public List<QuestionReviewItemDto> Answers { get; set; } = new();
}

public class QuestionGradeInputDto
{
    public Guid QuestionId { get; set; }
    public double PointsEarned { get; set; }
    [MaxLength(1000)]
    public string? Comment { get; set; }
}

public class GradeSubmissionDto
{
    public double? CustomScore { get; set; }
    [MaxLength(2000)]
    public string? FeedbackNote { get; set; }
    public bool PublishImmediately { get; set; } = true;
    public bool RequestRetake { get; set; } = false;
    public List<QuestionGradeInputDto>? QuestionGrades { get; set; }
}

public class TeacherGradingFilterDto
{
    public Guid? ClassId { get; set; }
    public Guid? AssignmentId { get; set; }
    public Guid? StudentId { get; set; }
    public string Status { get; set; } = "ALL"; // ALL, NOT_SUBMITTED, SUBMITTED, GRADING, GRADED, PUBLISHED
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public class TeacherGradingQueueItemDto
{
    public Guid? SubmissionId { get; set; }
    public Guid AssignmentId { get; set; }
    public string AssignmentTitle { get; set; } = string.Empty;
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string Status { get; set; } = "SUBMITTED";
    public double? Score { get; set; }
    public double MaxScore { get; set; }
    public bool IsResultPublished { get; set; }
    public bool RetakeRequested { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public DateTime? GradedAt { get; set; }
}

public class AIGradingAssistResponseDto
{
    public double SuggestedScore { get; set; }
    public double MaxScore { get; set; }
    public string ErrorAnalysis { get; set; } = string.Empty;
    public string SuggestedFeedback { get; set; } = string.Empty;
    public List<string> ReviewTopics { get; set; } = new();
    public string Provider { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
}
