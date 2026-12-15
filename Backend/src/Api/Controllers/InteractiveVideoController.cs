using System.Security.Claims;
using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Api.Controllers;

[Route("api/v1/videos")]
public sealed class InteractiveVideoController(ApplicationDbContext db) : BaseApiController
{
    [HttpPost("manage/{videoId:guid}/subtitles/import-youtube"), Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> ImportYouTubeSubtitles(Guid videoId, [FromServices] IYouTubeTranscriptImportService importer, CancellationToken ct)
    {
        var video = await db.LearningVideos.AsNoTracking().Where(v => v.Id == videoId)
            .Select(v => new { v.SourceType, v.YouTubeVideoId, v.DurationSeconds }).FirstOrDefaultAsync(ct);
        if (video is null) return NotFound();
        if (!string.Equals(video.SourceType, "YouTube", StringComparison.OrdinalIgnoreCase) || string.IsNullOrWhiteSpace(video.YouTubeVideoId))
            return BadRequest(new { message = "Chỉ hỗ trợ nhập phụ đề cho video YouTube đã lưu." });
        try { return Ok(await importer.ImportAsync(video.YouTubeVideoId, video.DurationSeconds, ct)); }
        catch (SubtitleGenerationException ex) { return StatusCode(ex.StatusCode, new { message = ex.Message }); }
    }

    [HttpPost("manage/{videoId:guid}/subtitles/generate"), Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> GenerateSubtitles(Guid videoId, [FromServices] IVideoSubtitleGenerationService generator,
        [FromServices] IAIUsageLogger usage, CancellationToken ct)
    {
        var video = await db.LearningVideos.AsNoTracking().Where(v => v.Id == videoId)
            .Select(v => new { v.SourceType, v.YouTubeVideoId, v.DurationSeconds }).FirstOrDefaultAsync(ct);
        if (video is null) return NotFound();
        if (!string.Equals(video.SourceType, "YouTube", StringComparison.OrdinalIgnoreCase) || string.IsNullOrWhiteSpace(video.YouTubeVideoId))
            return BadRequest(new { message = "Tạo phụ đề AI hiện hỗ trợ video YouTube công khai đã lưu." });
        var userId = GetUserId();
        try
        {
            await usage.EnsureWithinDailyBudgetAsync(userId, ct);
            var draft = await generator.GenerateAsync(video.YouTubeVideoId, video.DurationSeconds, ct);
            await usage.LogAsync(userId, "AI_VIDEO_SUBTITLES", draft.Usage, true, null, ct);
            return Ok(draft.Segments);
        }
        catch (SubtitleGenerationException ex)
        {
            if (ex.StatusCode is 502 or 504)
                await usage.LogAsync(userId, "AI_VIDEO_SUBTITLES", new AIProviderResponse { Provider = "Gemini", Model = "unknown" }, false, $"HTTP_{ex.StatusCode}", ct);
            return StatusCode(ex.StatusCode, new { message = ex.Message });
        }
        catch (AITutorException ex) { return StatusCode(ex.StatusCode, new { message = ex.Message }); }
    }

    [HttpGet("{videoId:guid}/learning-data"), Authorize(Policy = PolicyConstants.StudentAccess)]
    public async Task<IActionResult> GetLearningData(Guid videoId, CancellationToken ct)
    {
        var video = await db.LearningVideos.AsNoTracking().FirstOrDefaultAsync(v => v.Id == videoId && v.Status == "Published", ct);
        if (video is null) return NotFound();
        var userId = GetUserId();
        var subtitles = await db.VideoSubtitleSegments.AsNoTracking()
            .Where(s => s.VideoId == videoId).OrderBy(s => s.Order)
            .Select(s => new SubtitleDto(s.Id, s.Order, s.StartMs, s.EndMs, s.ChineseText, s.Pinyin, s.VietnameseText, s.VocabularyId,
                s.Vocabulary == null ? null : s.Vocabulary.Hanzi,
                s.Vocabulary == null ? null : s.Vocabulary.Pinyin,
                s.Vocabulary == null ? null : s.Vocabulary.MeaningVi))
            .ToListAsync(ct);
        var progress = await db.VideoLearningProgress.AsNoTracking().FirstOrDefaultAsync(p => p.VideoId == videoId && p.UserId == userId, ct);
        return Ok(new { subtitles, progress = progress is null ? null : new ProgressDto(progress.PositionSeconds, progress.ViewedSeconds, progress.IsCompleted, progress.UpdatedAt, progress.CompletedAt) });
    }

    [HttpPut("{videoId:guid}/progress"), Authorize(Policy = PolicyConstants.StudentAccess)]
    public async Task<IActionResult> SaveProgress(Guid videoId, [FromBody] SaveProgressRequest request, CancellationToken ct)
    {
        var video = await db.LearningVideos.FirstOrDefaultAsync(v => v.Id == videoId && v.Status == "Published", ct);
        if (video is null) return NotFound();
        if (request.PositionSeconds < 0 || request.PositionSeconds > Math.Max(video.DurationSeconds, 1) + 5 || request.ViewedDeltaSeconds is < 0 or > 30)
            return BadRequest(new { message = "Vị trí hoặc thời lượng xem không hợp lệ." });
        var userId = GetUserId();
        var strategy = db.Database.CreateExecutionStrategy();
        var saved = await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var progress = await db.VideoLearningProgress.FirstOrDefaultAsync(p => p.VideoId == videoId && p.UserId == userId, ct);
            if (progress is null)
            {
                progress = new VideoLearningProgress { VideoId = videoId, UserId = userId };
                db.VideoLearningProgress.Add(progress);
            }
            progress.PositionSeconds = request.PositionSeconds;
            progress.ViewedSeconds += request.ViewedDeltaSeconds;
            progress.UpdatedAt = DateTime.UtcNow;
            if (!progress.IsCompleted && request.MarkCompleted)
            {
                progress.IsCompleted = true;
                progress.CompletedAt = DateTime.UtcNow;
            }
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return new ProgressDto(progress.PositionSeconds, progress.ViewedSeconds, progress.IsCompleted, progress.UpdatedAt, progress.CompletedAt);
        });
        return Ok(saved);
    }

    [HttpPut("manage/{videoId:guid}/subtitles"), Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> ReplaceSubtitles(Guid videoId, [FromBody] List<SaveSubtitleRequest> subtitles, CancellationToken ct)
    {
        var video = await db.LearningVideos.AsNoTracking().Where(v => v.Id == videoId).Select(v => new { v.DurationSeconds }).FirstOrDefaultAsync(ct);
        if (video is null) return NotFound();
        var maxMs = video.DurationSeconds > 0 ? (long)video.DurationSeconds * 1000 : long.MaxValue;
        if (subtitles.Count > 2000 || subtitles.Any(s => s.Order < 0 || s.StartMs < 0 || s.EndMs <= s.StartMs || s.EndMs > maxMs || string.IsNullOrWhiteSpace(s.ChineseText) || s.ChineseText.Length > 1000))
            return BadRequest(new { message = "Dữ liệu phụ đề không hợp lệ (tối đa 2000 dòng)." });
        if (subtitles.Select(s => s.Order).Distinct().Count() != subtitles.Count)
            return BadRequest(new { message = "Thứ tự phụ đề không được trùng." });
        var vocabularyIds = subtitles.Where(s => s.VocabularyId.HasValue).Select(s => s.VocabularyId!.Value).Distinct().ToArray();
        if (vocabularyIds.Length > 0 && await db.Vocabularies.CountAsync(v => vocabularyIds.Contains(v.Id) && v.Status == "PUBLISHED", ct) != vocabularyIds.Length)
            return BadRequest(new { message = "Một hoặc nhiều từ vựng không tồn tại hoặc chưa được xuất bản." });
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            db.VideoSubtitleSegments.RemoveRange(db.VideoSubtitleSegments.Where(s => s.VideoId == videoId));
            db.VideoSubtitleSegments.AddRange(subtitles.Select(s => new VideoSubtitleSegment
            {
                VideoId = videoId, Order = s.Order, StartMs = s.StartMs, EndMs = s.EndMs,
                ChineseText = s.ChineseText.Trim(), Pinyin = s.Pinyin?.Trim(), VietnameseText = s.VietnameseText?.Trim(), VocabularyId = s.VocabularyId
            }));
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        });
        return Ok(new { count = subtitles.Count });
    }

    [HttpGet("manage/{videoId:guid}/subtitles"), Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> GetManagedSubtitles(Guid videoId, CancellationToken ct)
    {
        if (!await db.LearningVideos.AnyAsync(v => v.Id == videoId, ct)) return NotFound();
        var subtitles = await db.VideoSubtitleSegments.AsNoTracking().Where(s => s.VideoId == videoId).OrderBy(s => s.Order)
            .Select(s => new SubtitleDto(s.Id, s.Order, s.StartMs, s.EndMs, s.ChineseText, s.Pinyin, s.VietnameseText, s.VocabularyId,
                s.Vocabulary == null ? null : s.Vocabulary.Hanzi,
                s.Vocabulary == null ? null : s.Vocabulary.Pinyin,
                s.Vocabulary == null ? null : s.Vocabulary.MeaningVi)).ToListAsync(ct);
        return Ok(subtitles);
    }

    private Guid GetUserId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(value, out var id) ? id : throw new UnauthorizedAccessException();
    }

    public sealed record SubtitleDto(Guid Id, int Order, int StartMs, int EndMs, string ChineseText, string? Pinyin, string? VietnameseText, Guid? VocabularyId, string? VocabularyHanzi, string? VocabularyPinyin, string? VocabularyMeaningVi);
    public sealed record ProgressDto(double PositionSeconds, double ViewedSeconds, bool IsCompleted, DateTime? UpdatedAt, DateTime? CompletedAt);
    public sealed record SaveProgressRequest(double PositionSeconds, double ViewedDeltaSeconds, bool MarkCompleted = false);
    public sealed record SaveSubtitleRequest(int Order, int StartMs, int EndMs, string ChineseText, string? Pinyin, string? VietnameseText, Guid? VocabularyId);
}
