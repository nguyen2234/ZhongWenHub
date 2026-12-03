using System.ComponentModel.DataAnnotations;

namespace ZhongWenHub.Business.Exams.DTOs;

public class ExamQuestionItemDto
{
    public Guid Id { get; set; }
    public Guid ExamId { get; set; }
    public Guid ExerciseId { get; set; }
    public string SectionName { get; set; } = "Đọc hiểu";
    public int OrderIndex { get; set; }
    public int Points { get; set; }
    public string ExerciseTitle { get; set; } = string.Empty;
    public string ExerciseType { get; set; } = string.Empty;
    public string ExerciseSkill { get; set; } = string.Empty;
    public int HskLevel { get; set; }
    public string? PromptHanzi { get; set; }
    public string? PromptPinyin { get; set; }
    public string? PromptVietnamese { get; set; }
    public string? AudioUrl { get; set; }
    public string? OptionsJson { get; set; }
    public int? CorrectOptionIndex { get; set; }
    public string? CorrectAnswer { get; set; }
    public string? Explanation { get; set; }
}

public class ExamDto
{
    public Guid Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public int HskLevel { get; set; }
    public string ExamType { get; set; } = "MOCK";
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public int DurationMinutes { get; set; }
    public int PassingScore { get; set; }
    public int TotalPoints { get; set; }
    public int QuestionCount { get; set; }
    public int AttemptCount { get; set; }
    public string Status { get; set; } = "DRAFT";
    public Guid? CreatedByUserId { get; set; }
    public Guid? UpdatedByUserId { get; set; }
    public Guid? ReviewedByUserId { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? ReviewNotes { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public class ExamDetailDto : ExamDto
{
    public List<ExamQuestionItemDto> Questions { get; set; } = new();
}

public class ExamStatsDto
{
    public int Total { get; set; }
    public int Published { get; set; }
    public int Draft { get; set; }
    public int Pending { get; set; }
    public int Archived { get; set; }
    public Dictionary<int, int> ByHsk { get; set; } = new();
}

public class UpsertExamQuestionDto
{
    [Required(ErrorMessage = "ID câu hỏi từ Ngân hàng câu hỏi không được để trống.")]
    public Guid ExerciseId { get; set; }

    [StringLength(64)]
    public string SectionName { get; set; } = "Đọc hiểu";

    [Range(1, 500)]
    public int OrderIndex { get; set; } = 1;

    [Range(1, 100)]
    public int Points { get; set; } = 10;
}

public class CreateExamDto
{
    [Required(ErrorMessage = "Mã đề thi không được để trống.")]
    [StringLength(64)]
    public string Code { get; set; } = string.Empty;

    [Required(ErrorMessage = "Tên đề thi không được để trống.")]
    [StringLength(250)]
    public string Title { get; set; } = string.Empty;

    [Range(1, 6, ErrorMessage = "Cấp độ HSK phải nằm trong khoảng từ HSK 1 đến HSK 6.")]
    public int HskLevel { get; set; } = 1;

    [StringLength(32)]
    public string ExamType { get; set; } = "MOCK";

    [StringLength(1000)]
    public string? Description { get; set; }

    public string? Instructions { get; set; }

    [Range(1, 240, ErrorMessage = "Thời gian làm bài phải từ 1 đến 240 phút.")]
    public int DurationMinutes { get; set; } = 40;

    [Range(0, 10000, ErrorMessage = "Điểm đạt phải >= 0.")]
    public int PassingScore { get; set; } = 120;

    public string Status { get; set; } = "DRAFT";

    public List<UpsertExamQuestionDto>? Questions { get; set; }
}

public class UpdateExamDto
{
    [Required(ErrorMessage = "Mã đề thi không được để trống.")]
    [StringLength(64)]
    public string Code { get; set; } = string.Empty;

    [Required(ErrorMessage = "Tên đề thi không được để trống.")]
    [StringLength(250)]
    public string Title { get; set; } = string.Empty;

    [Range(1, 6, ErrorMessage = "Cấp độ HSK phải nằm trong khoảng từ HSK 1 đến HSK 6.")]
    public int HskLevel { get; set; } = 1;

    [StringLength(32)]
    public string ExamType { get; set; } = "MOCK";

    [StringLength(1000)]
    public string? Description { get; set; }

    public string? Instructions { get; set; }

    [Range(1, 240, ErrorMessage = "Thời gian làm bài phải từ 1 đến 240 phút.")]
    public int DurationMinutes { get; set; } = 40;

    [Range(0, 10000, ErrorMessage = "Điểm đạt phải >= 0.")]
    public int PassingScore { get; set; } = 120;
}

public class SetExamQuestionsDto
{
    [Required]
    public List<UpsertExamQuestionDto> Questions { get; set; } = new();
}

public class ReviewExamDto
{
    [Required(ErrorMessage = "Trạng thái không được để trống.")]
    public string Status { get; set; } = "PENDING_REVIEW";

    [StringLength(1000)]
    public string? ReviewNotes { get; set; }
}

public class ExamRunnerQuestionDto
{
    public Guid Id { get; set; }
    public Guid ExamId { get; set; }
    public Guid ExerciseId { get; set; }
    public string SectionName { get; set; } = "Đọc hiểu";
    public int OrderIndex { get; set; }
    public int Points { get; set; }
    public string ExerciseTitle { get; set; } = string.Empty;
    public string ExerciseType { get; set; } = string.Empty;
    public string ExerciseSkill { get; set; } = string.Empty;
    public int HskLevel { get; set; }
    public string? PromptHanzi { get; set; }
    public string? PromptPinyin { get; set; }
    public string? PromptVietnamese { get; set; }
    public string? AudioUrl { get; set; }
    public string? OptionsJson { get; set; }
}

public class StudentExamAnswerDto
{
    public string Kind { get; set; } = "option"; // "option" | "text"
    public int? OptionIndex { get; set; }
    public string? TextValue { get; set; }
}

public class StudentExamAttemptDto
{
    public Guid AttemptId { get; set; }
    public Guid ExamId { get; set; }
    public string ExamCode { get; set; } = string.Empty;
    public string ExamTitle { get; set; } = string.Empty;
    public int HskLevel { get; set; }
    public string ExamType { get; set; } = "MOCK";
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public int DurationMinutes { get; set; }
    public int PassingScore { get; set; }
    public int TotalPoints { get; set; }
    public string Status { get; set; } = "IN_PROGRESS";
    public string? ExamContentVersion { get; set; }
    public int Version { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime ServerNow { get; set; }
    public int RemainingSeconds { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public int CurrentQuestionIndex { get; set; }
    public List<Guid> FlaggedQuestionIds { get; set; } = new();
    public Dictionary<string, StudentExamAnswerDto> Answers { get; set; } = new();
    public List<ExamRunnerQuestionDto> Questions { get; set; } = new();
}

public class SaveExamAnswersRequestDto
{
    public int ClientSequence { get; set; }
    public int CurrentQuestionIndex { get; set; }
    public List<Guid>? FlaggedQuestionIds { get; set; }
    public Dictionary<string, StudentExamAnswerDto> Answers { get; set; } = new();
}

public class SaveExamAnswersResponseDto
{
    public Guid AttemptId { get; set; }
    public int Version { get; set; }
    public string Status { get; set; } = "IN_PROGRESS";
    public DateTime ExpiresAt { get; set; }
    public DateTime ServerNow { get; set; }
    public int RemainingSeconds { get; set; }
    public bool StaleIgnored { get; set; }
}

public class SubmitExamAttemptRequestDto
{
    public int? CurrentQuestionIndex { get; set; }
    public List<Guid>? FlaggedQuestionIds { get; set; }
    public Dictionary<string, StudentExamAnswerDto>? Answers { get; set; }
}

public class StudentExamQuestionResultDto
{
    public Guid QuestionId { get; set; }
    public string SectionName { get; set; } = "Đọc hiểu";
    public int OrderIndex { get; set; }
    public int Points { get; set; }
    public int EarnedPoints { get; set; }
    public string Status { get; set; } = "unanswered"; // "correct" | "incorrect" | "unanswered"
    public string ExerciseTitle { get; set; } = string.Empty;
    public string ExerciseType { get; set; } = string.Empty;
    public string? PromptHanzi { get; set; }
    public string? PromptPinyin { get; set; }
    public string? PromptVietnamese { get; set; }
    public string? AudioUrl { get; set; }
    public string StudentAnswerLabel { get; set; } = string.Empty;
    public int? CorrectOptionIndex { get; set; }
    public string? CorrectAnswer { get; set; }
    public string CorrectAnswerLabel { get; set; } = string.Empty;
    public string? Explanation { get; set; }
}

public class StudentExamResultDto
{
    public Guid AttemptId { get; set; }
    public Guid ExamId { get; set; }
    public string ExamCode { get; set; } = string.Empty;
    public string ExamTitle { get; set; } = string.Empty;
    public int HskLevel { get; set; }
    public string Status { get; set; } = "SUBMITTED";
    public int Score { get; set; }
    public int MaxScore { get; set; }
    public int PassingScore { get; set; }
    public bool IsPassed { get; set; }
    public int TimeSpentSeconds { get; set; }
    public int CorrectCount { get; set; }
    public int IncorrectCount { get; set; }
    public int UnansweredCount { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime SubmittedAt { get; set; }
    public int XpAwarded { get; set; }
    public List<StudentExamQuestionResultDto> Questions { get; set; } = new();
}

public class StudentExamHistoryItemDto
{
    public Guid AttemptId { get; set; }
    public Guid ExamId { get; set; }
    public string ExamCode { get; set; } = string.Empty;
    public string ExamTitle { get; set; } = string.Empty;
    public int HskLevel { get; set; }
    public string ExamType { get; set; } = "MOCK";
    public string Status { get; set; } = "SUBMITTED";
    public int Score { get; set; }
    public int MaxScore { get; set; }
    public int PassingScore { get; set; }
    public bool IsPassed { get; set; }
    public int TimeSpentSeconds { get; set; }
    public int CorrectCount { get; set; }
    public int IncorrectCount { get; set; }
    public int UnansweredCount { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? SubmittedAt { get; set; }
}

