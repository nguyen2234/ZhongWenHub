using System.Net;
using System.Net.Http.Json;
using System.Diagnostics;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.AILearning.Services.Speech;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Content;

public sealed record GeneratedSubtitle(int Order, int StartMs, int EndMs, string ChineseText, string Pinyin, string VietnameseText);
public sealed record SubtitleGenerationResult(IReadOnlyList<GeneratedSubtitle> Segments, AIProviderResponse Usage);

public sealed class SubtitleGenerationException(string message, int statusCode) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

public interface IVideoSubtitleGenerationService
{
    Task<SubtitleGenerationResult> GenerateAsync(string videoId, int durationSeconds, CancellationToken ct);
}

public sealed class GeminiVideoSubtitleGenerationService(HttpClient client, SpeechProviderProfileResolver profiles, ApplicationDbContext db)
    : IVideoSubtitleGenerationService
{
    public const int MaxDurationSeconds = 900;
    private static readonly Regex VideoIdPattern = new("\\A[A-Za-z0-9_-]{11}\\z", RegexOptions.CultureInvariant);
    private static readonly Regex ModelPattern = new("\\Agemini-[A-Za-z0-9._-]+\\z", RegexOptions.CultureInvariant);
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<SubtitleGenerationResult> GenerateAsync(string videoId, int durationSeconds, CancellationToken ct)
    {
        if (!VideoIdPattern.IsMatch(videoId) || durationSeconds is <= 0 or > MaxDurationSeconds)
            throw new SubtitleGenerationException("Cần ID YouTube hợp lệ và thời lượng video từ 1 đến 900 giây.", 400);

        var profile = await profiles.ResolveAsync(ct);
        if (profile is null || !string.Equals(profile.Provider, "Gemini", StringComparison.OrdinalIgnoreCase)
            || string.IsNullOrWhiteSpace(profile.ApiKey) || !ModelPattern.IsMatch(profile.Model)
            || !string.Equals(profile.BaseUrl, "https://generativelanguage.googleapis.com/v1beta", StringComparison.OrdinalIgnoreCase))
            throw new SubtitleGenerationException("Cần cấu hình Gemini chính thức cho AI Conversation trong cài đặt AI.", 503);

        if (profile.DailyLimit > 0)
        {
            var today = DateTime.UtcNow.Date;
            var count = await db.AiUsageLogs.AsNoTracking().CountAsync(x => x.CreatedAt >= today && x.Success, ct);
            if (count >= profile.DailyLimit)
                throw new SubtitleGenerationException("Đã đạt giới hạn lượt gọi AI trong ngày.", 429);
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://generativelanguage.googleapis.com/v1beta/interactions");
        request.Headers.Add("x-goog-api-key", profile.ApiKey);
        request.Headers.Add("Api-Revision", "2026-05-20");
        request.Content = JsonContent.Create(CreatePayload(profile.Model, videoId, durationSeconds), options: JsonOptions);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(profile.TimeoutSeconds));
        var elapsed = Stopwatch.StartNew();
        try
        {
            using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token);
            if (!response.IsSuccessStatusCode)
            {
                // Keep provider response bodies out of the UI and logs. They may contain sensitive details.
                throw response.StatusCode switch
                {
                    HttpStatusCode.TooManyRequests => new SubtitleGenerationException("Gemini đang giới hạn lượt sử dụng. Vui lòng thử lại sau.", 429),
                    HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => new SubtitleGenerationException("Gemini từ chối quyền truy cập. Kiểm tra khóa API, quyền mô hình và chế độ công khai của video.", 502),
                    HttpStatusCode.NotFound => new SubtitleGenerationException("Gemini không tìm thấy mô hình hoặc video. Kiểm tra cấu hình và liên kết YouTube.", 502),
                    HttpStatusCode.BadRequest => new SubtitleGenerationException("Gemini không nhận yêu cầu video. Kiểm tra video công khai và mô hình hỗ trợ phân tích video.", 502),
                    _ => new SubtitleGenerationException("Gemini không xử lý được video. Vui lòng thử lại sau.", 502)
                };
            }
            const int maxBytes = 2 * 1024 * 1024;
            if (response.Content.Headers.ContentLength > maxBytes)
                throw InvalidResponse();
            await using var stream = await response.Content.ReadAsStreamAsync(timeout.Token);
            using var buffer = new MemoryStream();
            var chunk = new byte[8192];
            int read;
            while ((read = await stream.ReadAsync(chunk, timeout.Token)) > 0)
            {
                if (buffer.Length + read > maxBytes) throw InvalidResponse();
                buffer.Write(chunk, 0, read);
            }
            var bytes = buffer.ToArray();
            var segments = ParseResponse(bytes, durationSeconds);
            return new SubtitleGenerationResult(segments, ParseUsage(bytes, profile.Model, elapsed.ElapsedMilliseconds));
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new SubtitleGenerationException("Gemini xử lý quá thời gian chờ. Vui lòng thử lại sau.", 504);
        }
        catch (HttpRequestException)
        {
            throw new SubtitleGenerationException("Không kết nối được Gemini. Vui lòng thử lại sau.", 502);
        }
    }

    public static AIProviderResponse ParseUsage(byte[] bytes, string model, long elapsedMs)
    {
        using var json = JsonDocument.Parse(bytes);
        var usage = json.RootElement.TryGetProperty("usage", out var value) && value.ValueKind == JsonValueKind.Object ? value : default;
        int Read(string name) => usage.ValueKind == JsonValueKind.Object && usage.TryGetProperty(name, out var item)
            && item.TryGetInt32(out var count) ? Math.Max(0, count) : 0;
        return new AIProviderResponse
        {
            Provider = "Gemini", Model = model, PromptTokens = Read("total_input_tokens"),
            CompletionTokens = Read("total_output_tokens"), TotalTokens = Read("total_tokens"),
            LatencyMs = (int)Math.Clamp(elapsedMs, 0, int.MaxValue)
        };
    }

    public static object CreatePayload(string model, string videoId, int durationSeconds)
    {
        if (!VideoIdPattern.IsMatch(videoId)) throw new ArgumentException("Invalid YouTube ID.", nameof(videoId));
        return new
        {
            model,
            store = false,
            input = new object[]
            {
                new { type = "text", text = $"Listen to the spoken Mandarin in this video. Produce accurate timed subtitles as JSON. " +
                    $"Use milliseconds from the start, within {durationSeconds * 1000} ms. Split into short, chronological, non-overlapping speech segments. " +
                    "For each segment provide the spoken Chinese in simplified characters, tone-marked pinyin, and a natural Vietnamese translation. " +
                    "Do not invent speech or transcribe on-screen text that is not spoken. Return an empty segments array if there is no Mandarin speech." },
                new { type = "video", uri = $"https://www.youtube.com/watch?v={videoId}" }
            },
            response_format = new
            {
                type = "text", mime_type = "application/json",
                schema = new
                {
                    type = "object", properties = new
                    {
                        segments = new
                        {
                            type = "array", items = new
                            {
                                type = "object", properties = new
                                {
                                    startMs = new { type = "integer" }, endMs = new { type = "integer" },
                                    chineseText = new { type = "string" }, pinyin = new { type = "string" }, vietnameseText = new { type = "string" }
                                },
                                required = new[] { "startMs", "endMs", "chineseText", "pinyin", "vietnameseText" }
                            }
                        }
                    }, required = new[] { "segments" }
                }
            }
        };
    }

    public static IReadOnlyList<GeneratedSubtitle> ParseResponse(byte[] bytes, int durationSeconds)
    {
        try
        {
            using var envelope = JsonDocument.Parse(bytes);
            var root = envelope.RootElement;
            if (!root.TryGetProperty("status", out var status) || status.GetString() != "completed"
                || !root.TryGetProperty("steps", out var steps) || steps.ValueKind != JsonValueKind.Array) throw InvalidResponse();
            string? output = null;
            foreach (var step in steps.EnumerateArray())
                if (step.TryGetProperty("type", out var type) && type.GetString() == "model_output"
                    && step.TryGetProperty("content", out var content) && content.ValueKind == JsonValueKind.Array)
                    foreach (var part in content.EnumerateArray())
                        if (part.TryGetProperty("type", out var partType) && partType.GetString() == "text"
                            && part.TryGetProperty("text", out var text)) output = text.GetString();
            if (string.IsNullOrWhiteSpace(output)) throw InvalidResponse();
            var segments = JsonSerializer.Deserialize<Output>(output, JsonOptions)?.Segments;
            if (segments is null || segments.Length == 0 || segments.Length > 2000) throw InvalidResponse();
            var result = new List<GeneratedSubtitle>();
            var previousEnd = 0;
            foreach (var segment in segments)
            {
                if (segment is null || segment.StartMs < previousEnd || segment.EndMs <= segment.StartMs
                    || segment.EndMs > (long)durationSeconds * 1000 || !ValidText(segment.ChineseText)
                    || !ValidText(segment.Pinyin) || !ValidText(segment.VietnameseText)) throw InvalidResponse();
                result.Add(new(result.Count, segment.StartMs, segment.EndMs, segment.ChineseText!.Trim(), segment.Pinyin!.Trim(), segment.VietnameseText!.Trim()));
                previousEnd = segment.EndMs;
            }
            return result;
        }
        catch (JsonException) { throw InvalidResponse(); }
        catch (InvalidOperationException) { throw InvalidResponse(); }
    }

    private static bool ValidText(string? value) => !string.IsNullOrWhiteSpace(value) && value.Length <= 1000;
    private static SubtitleGenerationException InvalidResponse() => new("Gemini chưa trả về phụ đề hợp lệ có mốc thời gian. Vui lòng thử lại hoặc nhập thủ công.", 502);
    private sealed record Output(GeneratedLine?[]? Segments);
    private sealed record GeneratedLine(int StartMs, int EndMs, string? ChineseText, string? Pinyin, string? VietnameseText);
}
