using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ZhongWenHub.Business.Teacher.DTOs;

public class TeacherStudentFilterDto
{
    public string? Search { get; set; }
    public Guid? ClassId { get; set; }
    public string Status { get; set; } = "ALL"; // ALL, ACTIVE, PAUSED, DROPPED
    public DateTime? JoinedFrom { get; set; }
    public DateTime? JoinedTo { get; set; }
    public string PerformanceTier { get; set; } = "ALL"; // ALL, AT_RISK, GOOD
    public string SortField { get; set; } = "joinedAt"; // name, joinedAt, averageScore, attendanceRate
    public string SortDirection { get; set; } = "desc";
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 15;
}

public class TeacherStudentClassBadgeDto
{
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public string ClassCode { get; set; } = string.Empty;
    public string MemberStatus { get; set; } = "ACTIVE";
}

public class TeacherStudentListItemDto
{
    public Guid StudentId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public List<TeacherStudentClassBadgeDto> Classes { get; set; } = new();
    public DateTime JoinedAt { get; set; }
    public int AssignedCount { get; set; }
    public int CompletedCount { get; set; }
    public double? AverageScore { get; set; }
    public string? RecentResultSummary { get; set; }
    public double? AttendanceRate { get; set; }
    public string? WeakFocusHint { get; set; }
}

public class TeacherStudentAssignmentRowDto
{
    public Guid SubmissionId { get; set; }
    public Guid AssignmentId { get; set; }
    public string AssignmentTitle { get; set; } = string.Empty;
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public string Status { get; set; } = string.Empty;
    public double? Score { get; set; }
    public double MaxScore { get; set; }
    public bool IsResultPublished { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public string? FeedbackNote { get; set; }
}

public class TeacherStudentAttendanceRowDto
{
    public Guid Id { get; set; }
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public DateTime AttendanceDate { get; set; }
    public string Status { get; set; } = string.Empty;
    public string? Notes { get; set; }
}

public class TeacherStudentNoteDto
{
    public Guid Id { get; set; }
    public Guid? ClassId { get; set; }
    public string Category { get; set; } = "GENERAL";
    public string Note { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public class CreateTeacherStudentNoteDto
{
    public Guid? ClassId { get; set; }

    [Required]
    [MaxLength(30)]
    public string Category { get; set; } = "GENERAL";

    [Required]
    [MaxLength(2000)]
    public string Note { get; set; } = string.Empty;
}

public class TeacherStudentDetailDto
{
    public Guid StudentId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public List<TeacherStudentClassBadgeDto> Classes { get; set; } = new();
    public DateTime JoinedAt { get; set; }
    public int AssignedCount { get; set; }
    public int CompletedCount { get; set; }
    public double? AverageScore { get; set; }
    public double? AttendanceRate { get; set; }
    public List<TeacherStudentAssignmentRowDto> Assignments { get; set; } = new();
    public List<TeacherStudentAttendanceRowDto> Attendances { get; set; } = new();
    public List<string> CommonWeaknesses { get; set; } = new();
    public List<TeacherStudentNoteDto> Notes { get; set; } = new();
}

public class SuspendClassMemberDto
{
    [Required]
    [MaxLength(1000)]
    public string Reason { get; set; } = string.Empty;
}

public class TeacherStudentClassMembershipDto
{
    public Guid ClassId { get; set; }
    public Guid StudentId { get; set; }
    public string Status { get; set; } = string.Empty;
    public string? SuspensionReason { get; set; }
    public Guid? SuspendedByTeacherId { get; set; }
    public DateTime? SuspendedAt { get; set; }
}
