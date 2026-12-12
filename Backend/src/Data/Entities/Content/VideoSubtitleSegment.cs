using System.ComponentModel.DataAnnotations;

namespace ZhongWenHub.Data.Entities.Content;

public sealed class VideoSubtitleSegment : BaseEntity
{
    public Guid VideoId { get; set; }
    public LearningVideo Video { get; set; } = null!;
    public int Order { get; set; }
    public int StartMs { get; set; }
    public int EndMs { get; set; }
    [Required, MaxLength(1000)] public string ChineseText { get; set; } = string.Empty;
    [MaxLength(1000)] public string? Pinyin { get; set; }
    [MaxLength(1000)] public string? VietnameseText { get; set; }
    public Guid? VocabularyId { get; set; }
    public VocabularyEntity? Vocabulary { get; set; }
}
