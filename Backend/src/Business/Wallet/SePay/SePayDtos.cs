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
    public string BaseUrl { get; set; } = "https://my.sepay.vn";
    public string? ApiToken { get; set; }
    public string? BankCode { get; set; }
    public string? BankName { get; set; }
    public string? AccountNumber { get; set; }
    public string? AccountHolder { get; set; }
    public string QrTemplate { get; set; } = "compact2";
    public bool PollingEnabled { get; set; }
    public int PollIntervalSeconds { get; set; } = 30;
    public int PageSize { get; set; } = 100;
}

public sealed record SePayTransactionPage(IReadOnlyList<SePayBankTransaction> Transactions, string? NextCursor);
public sealed record SePayBankTransaction(long Id, string? Gateway, string? TransactionDate, string? AccountNumber,
    string? Code, string? Content, string? TransferType, decimal? TransferAmount, string? ReferenceCode);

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
