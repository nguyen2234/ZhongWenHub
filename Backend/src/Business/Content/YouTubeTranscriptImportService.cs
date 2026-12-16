using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Configuration;

namespace ZhongWenHub.Business.Content;

public sealed record ImportedSubtitle(int Order, int StartMs, int EndMs, string ChineseText, string? Pinyin, string? VietnameseText);
public sealed class YouTubeTranscriptImportException(string message, int statusCode) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

public interface IYouTubeTranscriptImportService
{
    Task<IReadOnlyList<ImportedSubtitle>> ImportAsync(string videoId, int durationSeconds, CancellationToken ct);
}

public sealed class YouTubeTranscriptImportService(IConfiguration configuration) : IYouTubeTranscriptImportService
{
    private static readonly Regex VideoIdPattern = new("\\A[A-Za-z0-9_-]{11}\\z", RegexOptions.CultureInvariant);
    private readonly SemaphoreSlim slots = new(2, 2);

    public async Task<IReadOnlyList<ImportedSubtitle>> ImportAsync(string videoId, int durationSeconds, CancellationToken ct)
    {
        if (!VideoIdPattern.IsMatch(videoId) || durationSeconds is <= 0 or > 7200)
            throw new YouTubeTranscriptImportException("Cần ID YouTube hợp lệ và thời lượng từ 1 đến 7200 giây.", 400);
        var proxyUrl = configuration["YouTubeTranscript:ProxyUrl"];
        if (!string.IsNullOrWhiteSpace(proxyUrl) &&
            (!Uri.TryCreate(proxyUrl, UriKind.Absolute, out var proxyUri) ||
             (!string.Equals(proxyUri.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase) &&
              !string.Equals(proxyUri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase))))
            throw new YouTubeTranscriptImportException("Cấu hình YouTubeTranscript:ProxyUrl không hợp lệ. Hãy dùng địa chỉ proxy HTTP hoặc HTTPS.", 503);
        if (!await slots.WaitAsync(0, ct))
            throw new YouTubeTranscriptImportException("Đang có lượt nhập phụ đề khác. Vui lòng thử lại sau.", 429);
        try
        {
            var script = Path.Combine(AppContext.BaseDirectory, "YouTubeTranscript", "import_transcript.py");
            var start = new ProcessStartInfo
            {
                FileName = configuration["YouTubeTranscript:PythonExecutable"] ?? "python",
                UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
            };
            start.ArgumentList.Add("-I");
            start.ArgumentList.Add(script);
            start.ArgumentList.Add(videoId);
            start.ArgumentList.Add((durationSeconds * 1000).ToString(CultureInfo.InvariantCulture));
            if (!string.IsNullOrWhiteSpace(proxyUrl))
                start.Environment["YOUTUBE_TRANSCRIPT_PROXY"] = proxyUrl;
            using var process = new Process { StartInfo = start };
            try
            {
                if (!process.Start()) throw Unavailable();
            }
            catch (Win32Exception) { throw Unavailable(); }
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TimeSpan.FromSeconds(45));
            try
            {
                var output = ReadLimitedAsync(process.StandardOutput, 8_000_000, timeout.Token);
                var errors = ReadLimitedAsync(process.StandardError, 32_768, timeout.Token);
                await Task.WhenAll(output, errors, process.WaitForExitAsync(timeout.Token));
                if (process.ExitCode != 0)
                    throw process.ExitCode switch
                    {
                        3 => Unavailable(),
                        5 => new YouTubeTranscriptImportException("Video không có phụ đề tiếng Trung khả dụng.", 404),
                        7 => new YouTubeTranscriptImportException("YouTube không cung cấp bản dịch tiếng Việt cho phụ đề video này.", 422),
                        8 => new YouTubeTranscriptImportException("YouTube đang chặn yêu cầu từ mạng của máy chủ. Hãy cấu hình proxy HTTP/HTTPS được phép truy cập YouTube qua YouTubeTranscript__ProxyUrl hoặc thử lại sau.", 503),
                        _ => new YouTubeTranscriptImportException("Không lấy được phụ đề YouTube. Vui lòng kiểm tra video và thử lại.", 502)
                    };
                return ParseDraft(await output, durationSeconds);
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested)
            { throw new YouTubeTranscriptImportException("Nhập phụ đề YouTube quá thời gian chờ.", 504); }
            catch (JsonException)
            { throw new YouTubeTranscriptImportException("Dữ liệu phụ đề YouTube không hợp lệ.", 502); }
            catch (InvalidDataException)
            { throw new YouTubeTranscriptImportException("Dữ liệu phụ đề YouTube quá lớn.", 502); }
            finally
            {
                try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
                catch (InvalidOperationException) { }
                catch (Win32Exception) { }
            }
        }
        finally { slots.Release(); }
    }

    public static IReadOnlyList<ImportedSubtitle> ParseDraft(string json, int durationSeconds)
    {
        var segments = JsonSerializer.Deserialize<List<ImportedSubtitle>>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        if (segments is null || segments.Count is 0 or > 2000 || segments.Any(s => s is null || s.Order < 0 ||
            s.StartMs < 0 || s.EndMs <= s.StartMs || s.EndMs > (long)durationSeconds * 1000 ||
            string.IsNullOrWhiteSpace(s.ChineseText) || s.ChineseText.Length > 1000 || s.Pinyin?.Length > 1000 ||
            string.IsNullOrWhiteSpace(s.VietnameseText) || s.VietnameseText.Length > 1000) ||
            segments.Select(s => s.Order).Distinct().Count() != segments.Count)
            throw new JsonException("Invalid subtitle draft.");
        return segments;
    }

    private static async Task<string> ReadLimitedAsync(StreamReader reader, int limit, CancellationToken ct)
    {
        var result = new StringBuilder();
        var buffer = new char[4096];
        int count;
        while ((count = await reader.ReadAsync(buffer.AsMemory(), ct)) != 0)
        {
            if (result.Length + count > limit) throw new InvalidDataException();
            result.Append(buffer, 0, count);
        }
        return result.ToString();
    }

    private static YouTubeTranscriptImportException Unavailable() =>
        new("Dịch vụ nhập phụ đề YouTube chưa được cấu hình. Kiểm tra Python và các thư viện nhập phụ đề.", 503);
}
