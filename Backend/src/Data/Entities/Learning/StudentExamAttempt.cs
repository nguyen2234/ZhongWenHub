using ZhongWenHub.Data.Entities.Content;

namespace ZhongWenHub.Data.Entities.Learning;

public class StudentExamAttempt : BaseEntity
{
    public Guid UserId { get; set; }
    public ApplicationUser? User { get; set; }

    public Guid ExamId { get; set; }
    public ExamEntity? Exam { get; set; }

    public int Score { get; set; }
    public int MaxScore { get; set; }
    public bool IsPassed { get; set; }
    public int TimeSpentSeconds { get; set; }
    public string? AnswersJson { get; set; }
    public string? FlaggedQuestionIdsJson { get; set; }
    public int CurrentQuestionIndex { get; set; }
    public string Status { get; set; } = "IN_PROGRESS"; // IN_PROGRESS, SUBMITTED, EXPIRED
    public string? ExamContentVersion { get; set; }
    public int Version { get; set; }
    public int CorrectCount { get; set; }
    public int IncorrectCount { get; set; }
    public int UnansweredCount { get; set; }
    public string? ResultSnapshotJson { get; set; }
    public byte[]? RowVersion { get; set; }
    public DateTime StartedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? SubmittedAt { get; set; }
}

