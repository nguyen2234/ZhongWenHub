using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities.Teacher;

[Table("teacher_student_notes")]
public class TeacherStudentNote : BaseEntity
{
    [Required]
    public Guid TeacherId { get; set; }

    [ForeignKey(nameof(TeacherId))]
    public ApplicationUser? Teacher { get; set; }

    [Required]
    public Guid StudentId { get; set; }

    [ForeignKey(nameof(StudentId))]
    public ApplicationUser? Student { get; set; }

    public Guid? ClassId { get; set; }

    [ForeignKey(nameof(ClassId))]
    public TeachingClass? TeachingClass { get; set; }

    [Required]
    [MaxLength(30)]
    public string Category { get; set; } = "GENERAL"; // GENERAL, STRENGTH, WEAKNESS, SUPPORT

    [Required]
    [MaxLength(2000)]
    public string Note { get; set; } = string.Empty;
}
