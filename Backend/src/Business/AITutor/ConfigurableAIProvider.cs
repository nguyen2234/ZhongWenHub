using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.AITutor;

/// <summary>
/// Explicit AI provider router based on SystemSettings or GeminiOptions ("Gemini", "OpenAI", or "Mock").
/// Never falls back silently to another provider.
/// </summary>
public sealed class ConfigurableAIProvider : IAIProvider
{
    public const string AiConfigSettingKey = "ai_provider_config_json";

    private readonly GeminiProvider _geminiProvider;
    private readonly OpenAICompatibleProvider _openAiProvider;
    private readonly MockAIProvider _mockProvider;
    private readonly GeminiOptions _options;
    private readonly ApplicationDbContext? _dbContext;
    private readonly IHostEnvironment? _hostEnvironment;
    private readonly IDataProtectionProvider? _dataProtectionProvider;

    public ConfigurableAIProvider(
        GeminiProvider geminiProvider,
        MockAIProvider mockProvider,
        IOptions<GeminiOptions> options,
        OpenAICompatibleProvider? openAiProvider = null,
        ApplicationDbContext? dbContext = null,
        IHostEnvironment? hostEnvironment = null,
        IDataProtectionProvider? dataProtectionProvider = null)
    {
        _geminiProvider = geminiProvider;
        _mockProvider = mockProvider;
        _options = options.Value;
        _openAiProvider = openAiProvider ?? new OpenAICompatibleProvider(
            new HttpClient(AiEndpointSafetyGuard.CreatePinnedPublicHttpHandler()),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<OpenAICompatibleProvider>.Instance);
        _dbContext = dbContext;
        _hostEnvironment = hostEnvironment;
        _dataProtectionProvider = dataProtectionProvider;
    }

    public async Task<AIProviderResponse> GenerateContentAsync(
        AIProviderRequest request,
        CancellationToken cancellationToken = default)
    {
        var providerName = _options.Provider?.Trim() ?? "Gemini";
        var baseUrl = _options.BaseUrl ?? string.Empty;
        var model = _options.Model ?? string.Empty;
        var apiKey = _options.ApiKey ?? string.Empty;
        var timeoutSeconds = _options.TimeoutSeconds;
        var dailyLimit = 0;

        if (_dbContext != null)
        {
            var setting = await _dbContext.SystemSettings
                .AsNoTracking()
                .FirstOrDefaultAsync(s => s.Key == AiConfigSettingKey, cancellationToken);

            if (setting != null && !string.IsNullOrWhiteSpace(setting.Value))
            {
                try
                {
                    using var doc = JsonDocument.Parse(setting.Value);
                    var root = doc.RootElement;
                    if (root.TryGetProperty("provider", out var p) && !string.IsNullOrWhiteSpace(p.GetString()))
                        providerName = p.GetString()!.Trim();
                    if (root.TryGetProperty("baseUrl", out var b) && !string.IsNullOrWhiteSpace(b.GetString()))
                        baseUrl = b.GetString()!.Trim();
                    if (root.TryGetProperty("model", out var m) && !string.IsNullOrWhiteSpace(m.GetString()))
                        model = m.GetString()!.Trim();
                    if (root.TryGetProperty("apiKey", out var k) && !string.IsNullOrWhiteSpace(k.GetString()))
                        apiKey = AiApiKeyProtector.Unprotect(k.GetString(), _dataProtectionProvider);

                    // Check per-feature routing (case-insensitive with canonical aliases)
                    string? routedProfileId = null;
                    if (!string.IsNullOrWhiteSpace(request.Feature) &&
                        root.TryGetProperty("featureRouting", out var routingEl) &&
                        routingEl.ValueKind == JsonValueKind.Object)
                    {
                        var featureKey = request.Feature.Trim();
                        foreach (var prop in routingEl.EnumerateObject())
                        {
                            if (string.Equals(prop.Name, featureKey, StringComparison.OrdinalIgnoreCase))
                            {
                                routedProfileId = prop.Value.GetString();
                                break;
                            }
                        }

                        if (string.IsNullOrWhiteSpace(routedProfileId))
                        {
                            var fallbackAlias = featureKey.ToUpperInvariant() switch
                            {
                                "TEACHER_GRADING_ASSIST" or "TEACHER_ANALYTICS" or "TEACHER_LESSON_GEN" or "TEACHER_ASSIGNMENT_GEN" => "AI_EXERCISE_GEN",
                                "SUPPORT_ASSISTANT" or "AI_ERROR_ANALYSIS" => "AI_LEARNING_EXPLAIN",
                                _ => null
                            };
                            if (fallbackAlias != null)
                            {
                                foreach (var prop in routingEl.EnumerateObject())
                                {
                                    if (string.Equals(prop.Name, fallbackAlias, StringComparison.OrdinalIgnoreCase))
                                    {
                                        routedProfileId = prop.Value.GetString();
                                        break;
                                    }
                                }
                            }
                        }
                    }

                    if (root.TryGetProperty("providers", out var providersEl) &&
                        providersEl.ValueKind == JsonValueKind.Array)
                    {
                        JsonElement? matchedProfile = null;
                        if (!string.IsNullOrWhiteSpace(routedProfileId))
                        {
                            foreach (var prof in providersEl.EnumerateArray())
                            {
                                var pid = prof.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
                                var enabled = !prof.TryGetProperty("isEnabled", out var enEl) || enEl.GetBoolean();
                                if (enabled && string.Equals(pid, routedProfileId, StringComparison.OrdinalIgnoreCase))
                                {
                                    matchedProfile = prof;
                                    break;
                                }
                            }
                            // An explicit route must never fall back to a different, potentially paid provider.
                            if (matchedProfile is null) throw AITutorException.ProviderUnavailable();
                        }
                        else
                        {
                            // Apply default/first enabled profile timeout when feature has no specific routing
                            foreach (var prof in providersEl.EnumerateArray())
                            {
                                var enabled = !prof.TryGetProperty("isEnabled", out var enEl) || enEl.GetBoolean();
                                if (enabled)
                                {
                                    if (prof.TryGetProperty("timeoutSeconds", out var pt) && pt.TryGetInt32(out var ts))
                                        timeoutSeconds = Math.Clamp(ts, 5, 120);
                                    if (prof.TryGetProperty("dailyLimit", out var pdl) && pdl.TryGetInt32(out var dl))
                                        dailyLimit = Math.Max(0, dl);
                                    break;
                                }
                            }
                        }

                        if (matchedProfile is { } mp)
                        {
                            // Credentials belong to the selected profile's endpoint only.
                            apiKey = string.Empty;
                            if (mp.TryGetProperty("provider", out var pp) && !string.IsNullOrWhiteSpace(pp.GetString()))
                                providerName = pp.GetString()!.Trim();
                            if (mp.TryGetProperty("baseUrl", out var pb))
                                baseUrl = pb.GetString()?.Trim() ?? string.Empty;
                            if (mp.TryGetProperty("model", out var pm) && !string.IsNullOrWhiteSpace(pm.GetString()))
                                model = pm.GetString()!.Trim();
                            if (mp.TryGetProperty("apiKey", out var pk) && !string.IsNullOrWhiteSpace(pk.GetString()))
                                apiKey = AiApiKeyProtector.Unprotect(pk.GetString(), _dataProtectionProvider);
                            if (string.IsNullOrWhiteSpace(apiKey) && !string.Equals(providerName, "Mock", StringComparison.OrdinalIgnoreCase))
                                throw AITutorException.MissingConfiguration();
                            if (mp.TryGetProperty("timeoutSeconds", out var pt) && pt.TryGetInt32(out var ts))
                                timeoutSeconds = Math.Clamp(ts, 5, 120);
                            if (mp.TryGetProperty("dailyLimit", out var pdl) && pdl.TryGetInt32(out var dl))
                                dailyLimit = Math.Max(0, dl);
                        }
                    }
                    else if (!string.IsNullOrWhiteSpace(routedProfileId))
                    {
                        throw AITutorException.ProviderUnavailable();
                    }
                }
                catch (AITutorException)
                {
                    throw;
                }
                catch (Exception)
                {
                    // A broken stored configuration must not silently bypass routing or limits.
                    throw AITutorException.ProviderUnavailable();
                }
            }
        }

        if (dailyLimit > 0 && _dbContext != null)
        {
            var todayStartUtc = DateTime.UtcNow.Date;
            var todayUsageCount = await _dbContext.AiUsageLogs
                .AsNoTracking()
                .CountAsync(u => u.CreatedAt >= todayStartUtc && u.Success, cancellationToken);
            if (todayUsageCount >= dailyLimit)
            {
                throw new AITutorException(
                    Microsoft.AspNetCore.Http.StatusCodes.Status429TooManyRequests,
                    "Vượt quá giới hạn AI trong ngày",
                    $"Đã đạt giới hạn {dailyLimit} lượt gọi AI trong ngày.");
            }
        }

        if (string.Equals(providerName, "Mock", StringComparison.OrdinalIgnoreCase))
        {
            var isAllowedEnv = _hostEnvironment != null
                && (_hostEnvironment.IsDevelopment() || _hostEnvironment.IsEnvironment("Testing"));
            if (!isAllowedEnv)
            {
                throw new InvalidOperationException("MockAIProvider chỉ được phép sử dụng trong môi trường Development hoặc Testing.");
            }
            return await _mockProvider.GenerateContentAsync(request, cancellationToken);
        }

        if (string.Equals(providerName, "OpenAI", StringComparison.OrdinalIgnoreCase))
        {
            return await _openAiProvider.GenerateContentAsync(request, baseUrl, model, apiKey, timeoutSeconds, cancellationToken);
        }

        return await _geminiProvider.GenerateContentAsync(request, baseUrl, model, apiKey, timeoutSeconds, cancellationToken);
    }
}
