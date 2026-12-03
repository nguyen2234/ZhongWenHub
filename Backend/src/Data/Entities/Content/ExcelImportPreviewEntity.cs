using System;

namespace ZhongWenHub.Data.Entities.Content;

public class ExcelImportPreviewEntity
{
    public Guid Id { get; set; }
    public string Token { get; set; } = string.Empty;
    public string Module { get; set; } = string.Empty;
    public Guid ActorUserId { get; set; }
    public string DuplicateStrategy { get; set; } = "SKIP";
    public string PayloadHash { get; set; } = string.Empty;
    public string PayloadJson { get; set; } = "[]";
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? ConsumedAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
