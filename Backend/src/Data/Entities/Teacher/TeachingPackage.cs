using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using ZhongWenHub.Data.Entities.Content;

namespace ZhongWenHub.Data.Entities.Teacher;

[Table("teaching_packages")]
public class TeachingPackage : BaseEntity
{
    [Required]
    public Guid TeacherId { get; set; }

    [ForeignKey(nameof(TeacherId))]
    public ApplicationUser? Teacher { get; set; }

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string HskLevelId { get; set; } = "level-hsk-1";

    public Guid? CourseId { get; set; }

    [ForeignKey(nameof(CourseId))]
    public CourseEntity? Course { get; set; }

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "DRAFT"; // DRAFT, PENDING_APPROVAL, APPROVED, REJECTED, PUBLISHED, ARCHIVED

    public DateTime? SubmittedForApprovalAt { get; set; }
    public Guid? ReviewedByAdminId { get; set; }
    public DateTime? ReviewedAt { get; set; }

    [MaxLength(1000)]
    public string? RejectionReason { get; set; }

    public int Version { get; set; } = 1;

    public decimal FeeVnd { get; set; } = 0m;

    public int TotalSessions { get; set; } = 12;

    public int Capacity { get; set; } = 30;

    public DateTime? StartDate { get; set; }

    public DateTime? EndDate { get; set; }

    [MaxLength(300)]
    public string ScheduleSummary { get; set; } = string.Empty;

    public Guid? LinkedClassId { get; set; }

    [ForeignKey(nameof(LinkedClassId))]
    public TeachingClass? LinkedClass { get; set; }

    /// <summary>
    /// JSON array of reusable assignment template snapshots (Title, Description, DurationMinutes, PassScore, QuestionIds).
    /// </summary>
    public string AssignmentTemplatesJson { get; set; } = "[]";
}
