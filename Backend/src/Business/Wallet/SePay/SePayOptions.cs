namespace ZhongWenHub.Business.Wallet.SePay;

public sealed class SePayOptions
{
    public const string SectionName = "SePay";
    public string BaseUrl { get; set; } = "https://my.sepay.vn";
    public string? ApiToken { get; set; }
    public string? ApiTokenProtected { get; set; }
    public string? BankCode { get; set; }
    public string? BankName { get; set; }
    public string? AccountNumber { get; set; }
    public string? AccountHolder { get; set; }
    public string QrTemplate { get; set; } = "compact2";
    public bool PollingEnabled { get; set; }
    // Explicit deployment authorization gate; defaults closed until live testing is approved.
    [System.Text.Json.Serialization.JsonIgnore]
    public bool LivePollingAuthorized { get; set; }
    public int PollIntervalSeconds { get; set; } = 30;
    public int PageSize { get; set; } = 100;
    public int RequestTimeoutSeconds { get; set; } = 15;

    public bool IsReady => PollingEnabled && LivePollingAuthorized && Uri.TryCreate(BaseUrl, UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps && string.Equals(uri.Host, "my.sepay.vn", StringComparison.OrdinalIgnoreCase)
        && uri.Port == 443 && string.IsNullOrEmpty(uri.UserInfo) && uri.AbsolutePath == "/"
        && !string.IsNullOrWhiteSpace(ApiToken)
        && !string.IsNullOrWhiteSpace(BankCode) && !string.IsNullOrWhiteSpace(AccountNumber)
        && !string.IsNullOrWhiteSpace(AccountHolder);
}
