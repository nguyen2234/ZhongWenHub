namespace ZhongWenHub.Data.Entities.Learning;

public sealed class VideoLearningProgress : BaseEntity
{
    public Guid UserId { get; set; }
    public Guid VideoId { get; set; }
    public double PositionSeconds { get; set; }
    public double ViewedSeconds { get; set; }
    public bool IsCompleted { get; set; }
    public DateTime? CompletedAt { get; set; }
}
