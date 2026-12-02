using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities;

[Table("support_knowledge_articles")]
public class SupportKnowledgeArticle : BaseEntity
{
    [Required]
    [MaxLength(220)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(160)]
    public string Slug { get; set; } = string.Empty;

    [Required]
    [MaxLength(40)]
    public string Category { get; set; } = "TECHNICAL"; // ACCOUNT, HSK_CURRICULUM, HOMEWORK, CLASSES, AI, BILLING, TECHNICAL

    [MaxLength(500)]
    public string Summary { get; set; } = string.Empty;

    [Required]
    public string Content { get; set; } = string.Empty;

    public string TagsJson { get; set; } = "[]";

    public bool IsPublished { get; set; }

    public Guid AuthorId { get; set; }

    [MaxLength(150)]
    public string AuthorName { get; set; } = "Support Team";

    public int ViewCount { get; set; }
}
