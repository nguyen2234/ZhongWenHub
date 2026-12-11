using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Exams.DTOs;

namespace ZhongWenHub.Business.Exams;

public interface IExamService
{
    Task<PagedResponse<ExamDto>> GetExamsAsync(
        int? hskLevel,
        string? examType,
        string? status,
        string? search,
        int page,
        int pageSize,
        bool publishedOnly,
        CancellationToken cancellationToken = default);

    Task<ExamStatsDto> GetExamStatsAsync(CancellationToken cancellationToken = default);

    Task<ExamDetailDto?> GetExamByIdAsync(Guid id, bool publishedOnly, CancellationToken cancellationToken = default);

    Task<ExamDetailDto> CreateExamAsync(CreateExamDto dto, Guid? currentUserId, CancellationToken cancellationToken = default);

    Task<ExamDetailDto?> UpdateExamAsync(Guid id, UpdateExamDto dto, Guid? currentUserId, CancellationToken cancellationToken = default);

    Task<ExamDetailDto?> SetExamQuestionsAsync(Guid id, SetExamQuestionsDto dto, Guid? currentUserId, CancellationToken cancellationToken = default);

    Task<ExamDetailDto?> ReviewExamAsync(Guid id, ReviewExamDto dto, Guid? currentUserId, CancellationToken cancellationToken = default);

    Task<bool> DeleteExamAsync(Guid id, CancellationToken cancellationToken = default);

    Task<StudentExamAttemptDto> StartOrResumeAttemptAsync(Guid examId, Guid userId, CancellationToken cancellationToken = default);

    Task<StudentExamAttemptDto?> GetAttemptAsync(Guid attemptId, Guid userId, CancellationToken cancellationToken = default);

    Task<SaveExamAnswersResponseDto> SaveAttemptAnswersAsync(Guid attemptId, Guid userId, SaveExamAnswersRequestDto dto, CancellationToken cancellationToken = default);

    Task<StudentExamResultDto> SubmitAttemptAsync(Guid attemptId, Guid userId, SubmitExamAttemptRequestDto? dto, CancellationToken cancellationToken = default);

    Task<StudentExamResultDto?> GetAttemptResultAsync(Guid attemptId, Guid userId, CancellationToken cancellationToken = default);

    Task<PagedResponse<StudentExamHistoryItemDto>> GetMyAttemptsAsync(Guid userId, int page = 1, int pageSize = 20, CancellationToken cancellationToken = default);

    Task<string?> GetAuthorizedAttemptQuestionAudioUrlAsync(Guid attemptId, Guid questionId, Guid userId, CancellationToken cancellationToken = default);
}

