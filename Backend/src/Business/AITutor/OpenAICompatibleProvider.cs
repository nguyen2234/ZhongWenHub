using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;
using ZhongWenHub.Business.AITutor.DTOs;

namespace ZhongWenHub.Business.AITutor;

/// <summary>
/// OpenAI-compatible Chat Completions provider (supports OpenAI, Azure/vLLM/LiteLLM/DeepSeek/etc.).
/// </summary>
public sealed class OpenAICompatibleProvider
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpClient _httpClient;
    private readonly ILogger<OpenAICompatibleProvider> _logger;

    public OpenAICompatibleProvider(HttpClient httpClient, ILogger<OpenAICompatibleProvider> logger)
    {
        _httpClient = httpClient;
        _logger = logger;
    }

    public async Task<AIProviderResponse> GenerateContentAsync(
        AIProviderRequest request,
        string baseUrl,
        string model,
        string apiKey,
        int timeoutSeconds = 30,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(apiKey))
        {
            throw AITutorException.MissingConfiguration();
        }

        var cleanBase = string.IsNullOrWhiteSpace(baseUrl)
            ? "https://api.openai.com/v1"
            : baseUrl.TrimEnd('/');
        try
        {
            await AiEndpointSafetyGuard.ValidatePublicAiBaseUrlAsync(cleanBase, cancellationToken);
        }
        catch (ArgumentException ex)
        {
            throw AITutorException.ProviderUnavailable(ex.Message);
        }

        var endpoint = cleanBase.EndsWith("/chat/completions", StringComparison.OrdinalIgnoreCase)
            ? cleanBase
            : $"{cleanBase}/chat/completions";

        var messages = new List<object>();
        if (!string.IsNullOrWhiteSpace(request.SystemInstruction))
        {
            messages.Add(new { role = "system", content = request.SystemInstruction });
        }

        foreach (var h in request.History)
        {
            var role = string.Equals(h.Role, "model", StringComparison.OrdinalIgnoreCase) ? "assistant" : "user";
            messages.Add(new { role, content = h.Content });
        }

        messages.Add(new { role = "user", content = request.UserPrompt });

        var payload = new
        {
            model = string.IsNullOrWhiteSpace(model) ? "gpt-4o-mini" : model.Trim(),
            messages,
            temperature = request.Temperature,
            max_tokens = request.MaxOutputTokens
        };

        using var httpReq = new HttpRequestMessage(HttpMethod.Post, endpoint);
        httpReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey.Trim());
        httpReq.Content = new StringContent(JsonSerializer.Serialize(payload, JsonOptions), Encoding.UTF8, "application/json");

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(timeoutSeconds, 5, 120)));

        HttpResponseMessage httpResp;
        try
        {
            httpResp = await _httpClient.SendAsync(httpReq, timeoutCts.Token);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw AITutorException.Timeout();
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning(ex, "OpenAI-compatible provider network error.");
            throw AITutorException.ProviderUnavailable();
        }

        using (httpResp)
        {
            var body = await httpResp.Content.ReadAsStringAsync(timeoutCts.Token);
            if (!httpResp.IsSuccessStatusCode)
            {
                if (httpResp.StatusCode == HttpStatusCode.TooManyRequests)
                    throw AITutorException.QuotaExceeded();
                if (httpResp.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
                    throw AITutorException.ProviderUnavailable("API key nhà cung cấp AI không hợp lệ hoặc bị từ chối.");
                throw AITutorException.ProviderUnavailable();
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            var content = root.GetProperty("choices")[0].GetProperty("message").GetProperty("content").GetString() ?? string.Empty;

            int promptTokens = 0, completionTokens = 0, totalTokens = 0;
            if (root.TryGetProperty("usage", out var usage))
            {
                if (usage.TryGetProperty("prompt_tokens", out var pt)) promptTokens = pt.GetInt32();
                if (usage.TryGetProperty("completion_tokens", out var ct)) completionTokens = ct.GetInt32();
                if (usage.TryGetProperty("total_tokens", out var tt)) totalTokens = tt.GetInt32();
            }

            return new AIProviderResponse
            {
                RawText = content,
                PromptTokens = promptTokens,
                CompletionTokens = completionTokens,
                TotalTokens = totalTokens,
                Provider = "OpenAI",
                Model = payload.model,
                IsMock = false
            };
        }
    }
}
