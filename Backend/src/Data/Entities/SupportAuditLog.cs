using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities;

[Table("support_audit_logs")]
public class SupportAuditLog : BaseEntity
{
    [Required]
    public Guid ActorId { get; set; }

    [Required]
    [MaxLength(150)]
    public string ActorName { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string ActionType { get; set; } = string.Empty; // USER_LOOKUP, ESCALATION, KB_PUBLISH, ATTACHMENT_DOWNLOAD

    public Guid? TargetUserId { get; set; }

    public Guid? TargetEntityId { get; set; }

    [MaxLength(1000)]
    public string Details { get; set; } = string.Empty;
}
