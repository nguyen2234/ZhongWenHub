namespace ZhongWenHub.Business.Wallet.SePay;

public sealed class SePayAdminConfigDto
{
    public string BaseUrl { get; set; } = string.Empty;
    public string? BankCode { get; set; }
    public string? BankName { get; set; }
    public string? AccountNumber { get; set; }
    public string? AccountHolder { get; set; }
    public string QrTemplate { get; set; } = "compact2";
    public bool PollingEnabled { get; set; }
    public bool LivePollingAuthorized { get; set; }
    public int PollIntervalSeconds { get; set; }
    public int PageSize { get; set; }
    public bool HasApiToken { get; set; }
    public string? MaskedApiToken { get; set; }
    public bool IsReady { get; set; }
    public DateTimeOffset? LastSyncAt { get; set; }
    public string? LastSyncStatus { get; set; }
    public string? LastSyncMessage { get; set; }
}

public sealed class UpdateSePayAdminConfigDto
{
    public string ApiToken { get; set; } = string.Empty;
    public string BankCode { get; set; } = string.Empty;
    public string BankAccountNumber { get; set; } = string.Empty;

    // Kept only for source compatibility with legacy internal callers. These
    // values are never bound from HTTP JSON and are ignored by token setup.
    [System.Text.Json.Serialization.JsonIgnore] public string? BaseUrl { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public string? BankName { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public string? AccountNumber { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public string? AccountHolder { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public string? QrTemplate { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public bool PollingEnabled { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public int PollIntervalSeconds { get; set; }
    [System.Text.Json.Serialization.JsonIgnore] public int PageSize { get; set; }
}

public sealed class ValidateSePayTokenRequestDto
{
    public string ApiToken { get; set; } = string.Empty;
}

public sealed record SePayTransactionPage(IReadOnlyList<SePayBankTransaction> Transactions, string? NextCursor);
public sealed record SePayBankAccount(string Id, string BankCode, string BankName, string AccountNumber, string AccountHolder, bool IsActive);
public sealed record SePayBankAccountOptionDto(string Id, string BankCode, string BankName, string AccountNumber, string AccountHolder, bool IsActive);
public sealed record SePayBankTransaction(
    [property: System.Text.Json.Serialization.JsonNumberHandling(System.Text.Json.Serialization.JsonNumberHandling.AllowReadingFromString)] long Id,
    string? Gateway,
    [property: System.Text.Json.Serialization.JsonPropertyName("transaction_date")] string? TransactionDate,
    [property: System.Text.Json.Serialization.JsonPropertyName("account_number")] string? AccountNumber,
    string? Code,
    [property: System.Text.Json.Serialization.JsonPropertyName("transaction_content")] string? Content,
    [property: System.Text.Json.Serialization.JsonPropertyName("amount_in")] decimal? AmountIn,
    [property: System.Text.Json.Serialization.JsonPropertyName("amount_out")] decimal? AmountOut,
    [property: System.Text.Json.Serialization.JsonPropertyName("reference_number")] string? ReferenceNumber,
    [property: System.Text.Json.Serialization.JsonPropertyName("bank_brand_name")] string? BankBrandName)
{
    public string TransferType => (AmountIn ?? 0m) > 0m ? "IN" : (AmountOut ?? 0m) > 0m ? "OUT" : string.Empty;
    public decimal TransferAmount => AmountIn is > 0m ? AmountIn.Value : AmountOut ?? 0m;
}

public sealed class SePayTransactionAdminDto
{
    public string ProviderTransactionId { get; set; } = string.Empty;
    public string? ReferenceCode { get; set; }
    public string? BankAccountNumber { get; set; }
    public string? Content { get; set; }
    public string TransferType { get; set; } = string.Empty;
    public decimal AmountVnd { get; set; }
    public DateTimeOffset? TransactionAt { get; set; }
    public string MatchStatus { get; set; } = string.Empty;
    public Guid? VietQrPaymentOrderId { get; set; }
    public DateTimeOffset ImportedAt { get; set; }
}
