using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.DataProtection;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Wallet.SePay;

public sealed class SePayTransactionClient(HttpClient httpClient, IOptionsMonitor<SePayOptions> options, ApplicationDbContext db, IDataProtectionProvider protectionProvider) : ISePayTransactionClient
{
    private static readonly Uri ProviderBaseUri = new("https://my.sepay.vn/");
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly IDataProtector secretProtector = protectionProvider.CreateProtector("ZhongWenHub.SePay.ApiToken.v1");

    public Task<SePayTransactionPage> GetTransactionsAsync(string? cursor, CancellationToken cancellationToken = default)
        => GetTransactionsCoreAsync(cursor, null, cancellationToken);

    public Task<SePayTransactionPage> GetTransactionsBeforeAsync(string? cursor, DateTime maxTransactionDate, CancellationToken cancellationToken = default)
        => GetTransactionsCoreAsync(cursor, maxTransactionDate, cancellationToken);

    private async Task<SePayTransactionPage> GetTransactionsCoreAsync(string? cursor, DateTime? maxTransactionDate, CancellationToken cancellationToken)
    {
        var setting = await db.SystemSettings.AsNoTracking().FirstOrDefaultAsync(x => x.Key == "sepay_config", cancellationToken);
        var config = setting is null ? options.CurrentValue : JsonSerializer.Deserialize<SePayOptions>(setting.Value, JsonOptions) ?? new SePayOptions();
        config.LivePollingAuthorized = true;
        if (setting is not null && !string.IsNullOrWhiteSpace(config.ApiTokenProtected)) config.PollingEnabled = true;
        if (!string.IsNullOrWhiteSpace(config.ApiTokenProtected)) try { config.ApiToken = secretProtector.Unprotect(config.ApiTokenProtected); } catch (System.Security.Cryptography.CryptographicException) { config.ApiToken = null; }
        if (!config.IsReady) throw new InvalidOperationException("SePay polling chưa được cấu hình đầy đủ.");
        var uri = new Uri(ProviderBaseUri, $"userapi/transactions/list?limit=5000&account_number={Uri.EscapeDataString(config.AccountNumber!)}" +
            (long.TryParse(cursor, out var cursorId) && cursorId < long.MaxValue ? $"&since_id={cursorId + 1}" : string.Empty) +
            (maxTransactionDate.HasValue ? $"&transaction_date_max={Uri.EscapeDataString(maxTransactionDate.Value.ToString("yyyy-MM-dd HH:mm:ss", System.Globalization.CultureInfo.InvariantCulture))}" : string.Empty));
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", config.ApiToken);
        using var response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        if ((int)response.StatusCode == 429)
        {
            var retry = response.Headers.TryGetValues("x-sepay-userapi-retry-after", out var values)
                && int.TryParse(values.FirstOrDefault(), out var seconds) ? Math.Clamp(seconds, 1, 3600) : 30;
            throw new SePayRateLimitException(retry);
        }
        response.EnsureSuccessStatusCode();
        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var json = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        var root = json.RootElement;
        if (!root.TryGetProperty("transactions", out var rows) || rows.ValueKind != JsonValueKind.Array)
            throw new InvalidOperationException("SePay response không có mảng transactions theo contract mong đợi.");
        var transactions = rows.Deserialize<List<SePayBankTransaction>>(JsonOptions) ?? [];
        var nextCursor = transactions.Count > 0 ? transactions.Max(x => x.Id).ToString(System.Globalization.CultureInfo.InvariantCulture) : cursor;
        return new SePayTransactionPage(transactions, nextCursor);
    }

    public async Task<IReadOnlyList<SePayBankAccount>> GetBankAccountsAsync(string apiToken, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(apiToken)) throw new ArgumentException("Vui lòng nhập API Token SePay.", nameof(apiToken));
        using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(ProviderBaseUri, "userapi/bankaccounts/list"));
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiToken.Trim());
        using var response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        if (response.StatusCode is System.Net.HttpStatusCode.Unauthorized or System.Net.HttpStatusCode.Forbidden)
            throw new ArgumentException("API Token SePay không hợp lệ hoặc không có quyền xem tài khoản ngân hàng.");
        if (!response.IsSuccessStatusCode)
            throw new InvalidOperationException($"SePay không thể trả danh sách tài khoản (HTTP {(int)response.StatusCode}).");

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        var root = document.RootElement;
        if (TryProperty(root, "status", out var status) && status.ValueKind == JsonValueKind.Number && status.TryGetInt32(out var providerStatus) && providerStatus != 200
            || TryProperty(root, "messages", out var messages) && TryProperty(messages, "success", out var success) && success.ValueKind == JsonValueKind.False)
            throw new InvalidOperationException("SePay không chấp nhận yêu cầu lấy danh sách tài khoản. Vui lòng kiểm tra API Token và trạng thái tài khoản SePay.");
        var rows = FindAccountArray(root);
        if (rows is null)
            throw new InvalidOperationException("SePay trả dữ liệu tài khoản không đúng định dạng.");

        var accounts = new List<SePayBankAccount>();
        foreach (var row in rows.Value.EnumerateArray())
        {
            if (row.ValueKind != JsonValueKind.Object) continue;
            var accountNumber = ReadString(row, "account_number", "accountNumber", "bank_account", "account_no");
            var bankName = ReadString(row, "bank_short_name", "bank_full_name", "bank_brand_name", "bank_name", "bankName", "bank");
            var bankCode = ReadString(row, "bank_code", "bankCode", "bank_short_name", "short_name", "code") ?? bankName;
            var accountHolder = ReadString(row, "account_holder_name", "account_holder", "account_name", "accountHolder", "holder_name");
            if (string.IsNullOrWhiteSpace(accountNumber) || string.IsNullOrWhiteSpace(bankCode) || string.IsNullOrWhiteSpace(bankName)) continue;
            var id = ReadString(row, "id", "bank_account_id", "account_id") ?? $"{bankCode}:{accountNumber}";
            accounts.Add(new SePayBankAccount(id, bankCode, bankName, accountNumber, accountHolder ?? string.Empty, ReadActive(row)));
        }
        return accounts;
    }

    private static JsonElement? FindAccountArray(JsonElement root)
    {
        if (root.ValueKind == JsonValueKind.Array) return root;
        if (root.ValueKind != JsonValueKind.Object) return null;
        foreach (var name in new[] { "bankaccounts", "bank_accounts", "accounts", "data" })
        {
            if (!TryProperty(root, name, out var value)) continue;
            if (value.ValueKind == JsonValueKind.Array) return value;
            var nested = FindAccountArray(value);
            if (nested.HasValue) return nested;
        }
        return null;
    }

    private static string? ReadString(JsonElement row, params string[] names)
    {
        foreach (var name in names)
        {
            if (!TryProperty(row, name, out var value)) continue;
            if (value.ValueKind == JsonValueKind.String) return value.GetString()?.Trim();
            if (value.ValueKind == JsonValueKind.Number) return value.ToString();
        }
        return null;
    }

    private static bool ReadActive(JsonElement row)
    {
        if (!TryProperty(row, "active", out var value) && !TryProperty(row, "is_active", out value) && !TryProperty(row, "isActive", out value))
            return false;
        if (value.ValueKind == JsonValueKind.True) return true;
        if (value.ValueKind == JsonValueKind.False || value.ValueKind == JsonValueKind.Null) return false;
        var text = value.ToString();
        return text.Equals("1", StringComparison.OrdinalIgnoreCase) || text.Equals("true", StringComparison.OrdinalIgnoreCase) || text.Equals("active", StringComparison.OrdinalIgnoreCase);
    }

    private static bool TryProperty(JsonElement element, string name, out JsonElement value)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            foreach (var property in element.EnumerateObject())
            {
                if (property.Name.Equals(name, StringComparison.OrdinalIgnoreCase)) { value = property.Value; return true; }
            }
        }
        value = default;
        return false;
    }
}

public sealed class SePayRateLimitException(int retryAfterSeconds) : Exception("SePay đang giới hạn số lần gọi API.")
{
    public int RetryAfterSeconds { get; } = retryAfterSeconds;
}
