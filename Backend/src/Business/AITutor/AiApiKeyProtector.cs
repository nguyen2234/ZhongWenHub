using System.Security.Cryptography;
using Microsoft.AspNetCore.DataProtection;

namespace ZhongWenHub.Business.AITutor;

/// <summary>
/// Encrypts, decrypts, and masks AI provider API keys stored in SystemSettings.
/// Supports legacy plaintext keys on read while always encrypting new writes.
/// </summary>
public static class AiApiKeyProtector
{
    public const string EncryptedPrefix = "enc:dp:v1:";
    private const string Purpose = "ZhongWenHub.AiProviderConfig.ApiKey.v1";

    public static IDataProtector CreateProtector(IDataProtectionProvider? provider)
    {
        var effectiveProvider = provider ?? DataProtectionProvider.Create("ZhongWenHub");
        return effectiveProvider.CreateProtector(Purpose);
    }

    public static string Protect(string? rawKey, IDataProtectionProvider? provider = null)
    {
        if (string.IsNullOrWhiteSpace(rawKey))
        {
            return string.Empty;
        }

        var trimmed = rawKey.Trim();
        if (trimmed.StartsWith(EncryptedPrefix, StringComparison.Ordinal))
        {
            return trimmed;
        }

        var protector = CreateProtector(provider);
        return EncryptedPrefix + protector.Protect(trimmed);
    }

    public static string Unprotect(string? storedKey, IDataProtectionProvider? provider = null)
    {
        if (string.IsNullOrWhiteSpace(storedKey))
        {
            return string.Empty;
        }

        var trimmed = storedKey.Trim();
        if (!trimmed.StartsWith(EncryptedPrefix, StringComparison.Ordinal))
        {
            return trimmed;
        }

        try
        {
            var protector = CreateProtector(provider);
            return protector.Unprotect(trimmed[EncryptedPrefix.Length..]);
        }
        catch (CryptographicException)
        {
            return string.Empty;
        }
    }

    public static string Mask(string? storedOrPlainKey, IDataProtectionProvider? provider = null)
    {
        var plain = Unprotect(storedOrPlainKey, provider);
        if (string.IsNullOrWhiteSpace(plain))
        {
            return string.Empty;
        }

        return plain.Length <= 4 ? "****" : $"****{plain[^4..]}";
    }
}
