namespace ZhongWenHub.Business.Teacher.DTOs;

public sealed record TeachingPackageAssignmentTemplateDto(
    string Title,
    string Description,
    int DurationMinutes,
    double PassScore,
    List<Guid> QuestionIds
);

public sealed record TeachingPackageDto(
    Guid Id,
    Guid TeacherId,
    string TeacherName,
    string Title,
    string Description,
    string HskLevelId,
    Guid? CourseId,
    string? CourseTitle,
    string Status,
    int Version,
    decimal FeeVnd,
    int TotalSessions,
    string ScheduleSummary,
    Guid? LinkedClassId,
    string? LinkedClassName,
    List<TeachingPackageAssignmentTemplateDto> AssignmentTemplates,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    DateTime? SubmittedForApprovalAt = null,
    Guid? ReviewedByAdminId = null,
    DateTime? ReviewedAt = null,
    string? RejectionReason = null,
    int Capacity = 30,
    DateTime? StartDate = null,
    DateTime? EndDate = null
);

public sealed record CreateTeachingPackageDto(
    string Title,
    string? Description,
    string HskLevelId,
    Guid? CourseId,
    List<TeachingPackageAssignmentTemplateDto>? AssignmentTemplates,
    decimal FeeVnd = 0m,
    int TotalSessions = 12,
    string? ScheduleSummary = null,
    int Capacity = 30,
    DateTime? StartDate = null,
    DateTime? EndDate = null
);

public sealed record UpdateTeachingPackageDto(
    string Title,
    string? Description,
    string HskLevelId,
    Guid? CourseId,
    List<TeachingPackageAssignmentTemplateDto>? AssignmentTemplates,
    decimal FeeVnd = 0m,
    int TotalSessions = 12,
    string? ScheduleSummary = null,
    int Capacity = 30,
    DateTime? StartDate = null,
    DateTime? EndDate = null
);

public sealed record ApplyTeachingPackageDto(
    bool IncludeAssignments = false
);

public sealed record ApplyTeachingPackageResultDto(
    Guid PackageId,
    int AppliedVersion,
    Guid ClassId,
    bool CurriculumUpdated,
    int CreatedDraftAssignmentsCount
);

public sealed record EnrollPackageRequestDto(
    string? Note = null
);

public sealed record ReviewPackageEnrollmentDto(
    Guid? TargetClassId = null,
    string? Note = null
);

public sealed record TeachingPackageEnrollmentDto(
    Guid Id,
    Guid PackageId,
    string PackageTitle,
    decimal FeeVnd,
    int TotalSessions,
    string ScheduleSummary,
    Guid TeacherId,
    string TeacherName,
    Guid StudentId,
    string StudentName,
    string StudentEmail,
    Guid? TargetClassId,
    string? TargetClassName,
    string Status,
    string? StudentNote,
    string? TeacherNote,
    DateTime? ReviewedAt,
    DateTime CreatedAt
);
