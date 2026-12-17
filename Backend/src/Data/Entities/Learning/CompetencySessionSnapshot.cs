namespace ZhongWenHub.Data.Entities.Learning;

/// <summary>Point-in-time competency evidence recorded after a targeted learning session.</summary>
public sealed class CompetencySessionSnapshot : BaseEntity
{
    public Guid UserId { get; set; }
    public string SessionId { get; set; } = string.Empty;
    public string KnowledgePointId { get; set; } = string.Empty;
    public string TitleVi { get; set; } = string.Empty;
    public string SkillCategory { get; set; } = string.Empty;
    public int TotalAttempts { get; set; }
    public int IncorrectAttempts { get; set; }
    public double MasteryScore { get; set; }
    public double ConfidenceScore { get; set; }
    public string EvidenceStatus { get; set; } = "INSUFFICIENT_EVIDENCE";
    public DateTime AssessedAt { get; set; } = DateTime.UtcNow;
}
