using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities.Teacher;

[Table("teaching_package_enrollments")]
public class TeachingPackageEnrollment : BaseEntity
{
    [Required]
    public Guid PackageId { get; set; }

    [ForeignKey(nameof(PackageId))]
    public TeachingPackage? Package { get; set; }

    [Required]
    public Guid StudentId { get; set; }

    [ForeignKey(nameof(StudentId))]
    public ApplicationUser? Student { get; set; }

    public Guid? TargetClassId { get; set; }

    [ForeignKey(nameof(TargetClassId))]
    public TeachingClass? TargetClass { get; set; }

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "PENDING"; // PENDING, APPROVED, REJECTED

    [MaxLength(500)]
    public string? StudentNote { get; set; }

    [MaxLength(500)]
    public string? TeacherNote { get; set; }

    public DateTime? ReviewedAt { get; set; }
}
