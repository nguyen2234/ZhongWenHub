using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities.Teacher;

[Table("teacher_lesson_snapshots")]
public class TeacherLessonSnapshot : BaseEntity
{
    [Required]
    public Guid LessonPlanId { get; set; }

    [ForeignKey(nameof(LessonPlanId))]
    public TeacherLessonPlan? LessonPlan { get; set; }

    public int Version { get; set; } = 1;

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
    public string SectionsJson { get; set; } = "{}";

    [Required]
    public Guid CreatedByTeacherId { get; set; }
}
