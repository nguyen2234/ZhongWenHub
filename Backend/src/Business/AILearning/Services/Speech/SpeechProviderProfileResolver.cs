using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.AILearning.Services.Speech;

public sealed record SpeechProviderProfile(string Provider, string Model, string ApiKey, string BaseUrl, int TimeoutSeconds, int DailyLimit = 0);

/// <summary>Resolves the administrator's enabled AI_CONVERSATION profile for speech capabilities.</summary>
public sealed class SpeechProviderProfileResolver(ApplicationDbContext db, IDataProtectionProvider protection)
{
    public async Task<SpeechProviderProfile?> ResolveAsync(CancellationToken ct)
    {
        var setting = await db.SystemSettings.AsNoTracking()
            .FirstOrDefaultAsync(x => x.Key == ConfigurableAIProvider.AiConfigSettingKey, ct);
        if (setting?.Value is not { Length: > 0 } value) return null;
        try
        {
            using var json = JsonDocument.Parse(value);
            var root = json.RootElement;
            string? profileId = null;
            if (root.TryGetProperty("featureRouting", out var routes) && routes.ValueKind == JsonValueKind.Object)
                foreach (var route in routes.EnumerateObject())
                    if (string.Equals(route.Name, "AI_CONVERSATION", StringComparison.OrdinalIgnoreCase)) { profileId = route.Value.GetString(); break; }
            // The Admin UI explicitly documents an empty feature route as "use default provider".
            // Keep speech resolution consistent with that contract when AI_CONVERSATION is unset.
            if (string.IsNullOrWhiteSpace(profileId)) profileId = "default";
            if (string.IsNullOrWhiteSpace(profileId) || !root.TryGetProperty("providers", out var providers) || providers.ValueKind != JsonValueKind.Array) return null;
            foreach (var profile in providers.EnumerateArray())
            {
                if (!profile.TryGetProperty("id", out var id) || !string.Equals(id.GetString(), profileId, StringComparison.OrdinalIgnoreCase)) continue;
                if (profile.TryGetProperty("isEnabled", out var enabled) && enabled.ValueKind == JsonValueKind.False) return null;
                string Read(string name) => profile.TryGetProperty(name, out var field) ? field.GetString()?.Trim() ?? string.Empty : string.Empty;
                var key = AiApiKeyProtector.Unprotect(Read("apiKey"), protection);
                var timeout = profile.TryGetProperty("timeoutSeconds", out var seconds) && seconds.TryGetInt32(out var parsed) ? Math.Clamp(parsed, 5, 120) : 30;
                var baseUrl = Read("baseUrl");
                var dailyLimit = profile.TryGetProperty("dailyLimit", out var limit) && limit.TryGetInt32(out var count) ? Math.Max(0, count) : 0;
                return new SpeechProviderProfile(Read("provider"), Read("model"), key, string.IsNullOrEmpty(baseUrl) ? "https://generativelanguage.googleapis.com/v1beta" : baseUrl.TrimEnd('/'), timeout, dailyLimit);
            }
        }
        catch (JsonException) { }
        return null;
    }
}
