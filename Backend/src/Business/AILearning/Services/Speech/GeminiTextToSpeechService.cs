using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace ZhongWenHub.Business.AILearning.Services.Speech;

public sealed class GeminiTextToSpeechService(HttpClient http, SpeechProviderProfileResolver profiles, ILogger<GeminiTextToSpeechService> logger) : ITextToSpeechService
{
    public async Task<SpeechSynthesisResult> SynthesizeChineseAsync(string text, CancellationToken ct = default)
    {
        var profile = await profiles.ResolveAsync(ct);
        if (profile is null || string.IsNullOrWhiteSpace(profile.ApiKey)) return new(false, null, "Gemini", "", "TTS_UNAVAILABLE");
        if (!string.Equals(profile.Provider, "Gemini", StringComparison.OrdinalIgnoreCase) || !profile.Model.StartsWith("gemini-", StringComparison.OrdinalIgnoreCase))
            return new(false, null, profile.Provider, profile.Model, "TTS_UNSUPPORTED_PROFILE");
        const string model = "gemini-3.8-flash-lite-tts";
        var payload = JsonSerializer.Serialize(new
        {
            model,
            input = new[] { new { type = "user_input", content = new[] { new { type = "text", text } } } },
            response_format = new { type = "audio" },
            generation_config = new { speech_config = new[] { new { voice = "Kore" } } }
        });
        var endpoint = profile.BaseUrl.EndsWith("/v1beta", StringComparison.OrdinalIgnoreCase)
            ? profile.BaseUrl + "/interactions"
            : profile.BaseUrl.TrimEnd('/') + "/v1beta/interactions";
        using var req = new HttpRequestMessage(HttpMethod.Post, endpoint) { Content = new StringContent(payload, Encoding.UTF8, "application/json") };
        req.Headers.TryAddWithoutValidation("x-goog-api-key", profile.ApiKey);
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(TimeSpan.FromSeconds(profile.TimeoutSeconds));
            using var response = await http.SendAsync(req, timeout.Token);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Gemini TTS returned HTTP {StatusCode}", (int)response.StatusCode);
                return new(false, null, "Gemini", model, "TTS_PROVIDER_ERROR");
            }
            using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync(timeout.Token));
            var root = doc.RootElement;
            string? audioData = null;
            if (root.TryGetProperty("output_audio", out var outputAudio) && outputAudio.TryGetProperty("data", out var outputData)) audioData = outputData.GetString();
            if (audioData is null && root.TryGetProperty("steps", out var steps))
                foreach (var step in steps.EnumerateArray())
                    if (step.TryGetProperty("content", out var content))
                        foreach (var block in content.EnumerateArray())
                            if (block.TryGetProperty("data", out var field)) audioData = field.GetString();
            if (string.IsNullOrWhiteSpace(audioData)) return new(false, null, "Gemini", model, "TTS_INVALID_AUDIO");
            var bytes = Convert.FromBase64String(audioData);
            if (bytes.Length < 44 || bytes.Length > 8 * 1024 * 1024 || Encoding.ASCII.GetString(bytes, 0, 4) != "RIFF" || Encoding.ASCII.GetString(bytes, 8, 4) != "WAVE")
                return new(false, null, "Gemini", model, "TTS_INVALID_AUDIO");
            return new(true, bytes, "Gemini", model);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return new(false, null, "Gemini", model, "TTS_TIMEOUT"); }
        catch (Exception ex) { logger.LogWarning(ex, "Gemini TTS response could not be processed"); return new(false, null, "Gemini", model, "TTS_PROVIDER_ERROR"); }
    }
}
