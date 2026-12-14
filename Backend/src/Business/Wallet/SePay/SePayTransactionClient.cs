using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.DataProtection;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Wallet.SePay;

public sealed class SePayTransactionClient(HttpClient httpClient, IOptionsMonitor<SePayOptions> options, ApplicationDbContext db, IDataProtectionProvider protectionProvider) : ISePayTransactionClient
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly IDataProtector secretProtector = protectionProvider.CreateProtector("ZhongWenHub.SePay.ApiToken.v1");

    public async Task<SePayTransactionPage> GetTransactionsAsync(string? cursor, CancellationToken cancellationToken = default)
    {
        var setting = await db.SystemSettings.AsNoTracking().FirstOrDefaultAsync(x => x.Key == "sepay_config", cancellationToken);
        var config = setting is null ? options.CurrentValue : JsonSerializer.Deserialize<SePayOptions>(setting.Value, JsonOptions) ?? new SePayOptions();
        config.LivePollingAuthorized = options.CurrentValue.LivePollingAuthorized;
        if (!string.IsNullOrWhiteSpace(config.ApiTokenProtected)) try { config.ApiToken = secretProtector.Unprotect(config.ApiTokenProtected); } catch (System.Security.Cryptography.CryptographicException) { config.ApiToken = null; }
        if (!config.IsReady) throw new InvalidOperationException("SePay polling chưa được cấu hình đầy đủ.");
        var baseUri = new Uri(config.BaseUrl.TrimEnd('/') + "/", UriKind.Absolute);
        var uri = new Uri(baseUri, $"userapi/transactions/list?limit={Math.Clamp(config.PageSize, 1, 500)}" +
            (long.TryParse(cursor, out var cursorId) && cursorId < long.MaxValue ? $"&since_id={cursorId + 1}" : string.Empty));
        using var request = new HttpRequestMessage(HttpMethod.Get, uri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", config.ApiToken);
        using var response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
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
}
