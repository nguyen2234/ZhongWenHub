using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities;

[Table("support_response_templates")]
public class SupportResponseTemplate : BaseEntity
{
    [Required]
    [MaxLength(160)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(40)]
    public string Category { get; set; } = "TECHNICAL";

    [MaxLength(40)]
    public string? Shortcut { get; set; }

    [Required]
    [MaxLength(4000)]
    public string Content { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    public Guid CreatedById { get; set; }

    [MaxLength(150)]
    public string CreatedByName { get; set; } = "Support Team";
}
