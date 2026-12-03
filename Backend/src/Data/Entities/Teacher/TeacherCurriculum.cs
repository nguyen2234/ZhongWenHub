using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using ZhongWenHub.Data.Entities.Content;

namespace ZhongWenHub.Data.Entities.Teacher;

[Table("teacher_curricula")]
public class TeacherCurriculum : BaseEntity
{
    [Required]
    public Guid TeacherId { get; set; }

    [ForeignKey(nameof(TeacherId))]
    public ApplicationUser? Teacher { get; set; }

    public Guid? SourceSystemCourseId { get; set; }

    [ForeignKey(nameof(SourceSystemCourseId))]
    public CourseEntity? SourceSystemCourse { get; set; }

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string HskLevelId { get; set; } = "level-hsk-1";

    public int Version { get; set; } = 1;

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "ACTIVE"; // ACTIVE, ARCHIVED

    public ICollection<TeacherCurriculumLesson> Lessons { get; set; } = new List<TeacherCurriculumLesson>();
}

[Table("teacher_curriculum_lessons")]
public class TeacherCurriculumLesson : BaseEntity
{
    [Required]
    public Guid CurriculumId { get; set; }

    [ForeignKey(nameof(CurriculumId))]
    public TeacherCurriculum? Curriculum { get; set; }

    public Guid? SourceSystemLessonId { get; set; }

    public int UnitNumber { get; set; } = 1;

    [MaxLength(200)]
    public string UnitTitle { get; set; } = string.Empty;

    public int LessonNumber { get; set; } = 1;

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(200)]
    public string PinyinTitle { get; set; } = string.Empty;

    [MaxLength(200)]
    public string VietnameseTitle { get; set; } = string.Empty;

    [MaxLength(4000)]
    public string ContentSummary { get; set; } = string.Empty;

    public Guid? TeacherLessonPlanId { get; set; }
}
