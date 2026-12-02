using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities.Teacher;

[Table("teacher_lesson_plans")]
public class TeacherLessonPlan : BaseEntity
{
    [Required]
    public Guid TeacherId { get; set; }

    [ForeignKey(nameof(TeacherId))]
    public ApplicationUser? Teacher { get; set; }

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string HskLevelId { get; set; } = "level-hsk-1";

    [Required]
    [MaxLength(200)]
    public string Topic { get; set; } = string.Empty;

    public int DurationMinutes { get; set; } = 45;

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "DRAFT"; // DRAFT, READY, ARCHIVED

    [Required]
    public string SectionsJson { get; set; } = "{}";

    [Required]
    [MaxLength(20)]
    public string SourceType { get; set; } = "MANUAL"; // MANUAL, AI, DUPLICATED

    [MaxLength(1000)]
    public string? AiPromptSummary { get; set; }

    public int CurrentVersion { get; set; } = 1;

    public bool IsDeleted { get; set; } = false;

    public ICollection<TeacherLessonSnapshot> Snapshots { get; set; } = new List<TeacherLessonSnapshot>();
}
