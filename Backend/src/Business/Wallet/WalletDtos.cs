namespace ZhongWenHub.Business.Wallet;

public sealed record StudentWalletSummaryDto(
    Guid WalletId,
    decimal BalanceVnd,
    decimal ReservedBalanceVnd,
    string Currency,
    decimal TotalDepositedVnd,
    decimal TotalSpentVnd,
    decimal TotalRefundedVnd,
    decimal TotalAdjustedUpVnd,
    decimal TotalAdjustedDownVnd,
    int PendingDepositsCount,
    int FailedDepositsCount,
    int ExpiredDepositsCount,
    bool HasConfiguredPaymentProvider,
    string? ConfiguredPaymentProvider
);

public sealed record WalletTransactionItemDto(
    Guid Id,
    Guid WalletId,
    string TransactionType,
    string Status,
    decimal Amount,
    decimal BalanceBefore,
    decimal BalanceAfter,
    string? ReferenceCode,
    string? PaymentProvider,
    string Reason,
    DateTime CreatedAt,
    DateTime? ExpiresAt,
    DateTime? CompletedAt
);

public sealed record WalletTransactionDetailDto(
    Guid Id,
    Guid WalletId,
    Guid UserId,
    string TransactionType,
    string Status,
    decimal Amount,
    decimal BalanceBefore,
    decimal BalanceAfter,
    decimal ReservedBalanceBefore,
    decimal ReservedBalanceAfter,
    string? ReferenceCode,
    string? IdempotencyKey,
    string? PaymentProvider,
    string? ProviderTransactionId,
    string Reason,
    Guid? PerformedByAdminId,
    string? MetadataJson,
    DateTime CreatedAt,
    DateTime? ExpiresAt,
    DateTime? CompletedAt
);

public sealed record CreateDepositRequestDto(
    decimal AmountVnd,
    string? IdempotencyKey = null,
    string? Note = null
);

public sealed record CreateWithdrawalRequestDto(decimal AmountVnd, string BankCode, string BankName, string AccountNumber, string AccountHolder, bool IsOwnAccount, string? IdempotencyKey = null);
public sealed record ReviewWithdrawalRequestDto(string? Reason = null, string? PayoutTransactionReference = null);
public sealed record WithdrawalRequestDto(Guid Id, decimal AmountVnd, string Status, string BankCode, string BankName, string AccountNumber, string AccountHolder, string? AdminNote, Guid? ReviewedByAdminId, DateTime? ReviewedAt, string? PayoutTransactionReference, DateTime? PaidAt, DateTime CreatedAt);
public sealed record WithdrawalTransactionDetailDto(Guid Id, Guid WalletId, Guid UserId, string TransactionType, string Status, decimal Amount, decimal BalanceBefore, decimal BalanceAfter, decimal ReservedBalanceBefore, decimal ReservedBalanceAfter, string? ReferenceCode, string? IdempotencyKey, string? PaymentProvider, string? ProviderTransactionId, string Reason, Guid? PerformedByAdminId, string? MetadataJson, DateTime CreatedAt, DateTime? ExpiresAt, DateTime? CompletedAt);

public sealed record DepositRequestResultDto(
    Guid TransactionId,
    string ReferenceCode,
    decimal AmountVnd,
    string Currency,
    string Status,
    DateTime CreatedAt,
    DateTime ExpiresAt,
    bool ProviderConfigured,
    string? PaymentProvider,
    string? QrPayload,
    string? PaymentUrl,
    string IntegrationStatus,
    string Message
);

public sealed record PaymentWebhookConfirmationDto(
    string ReferenceCode,
    string ProviderTransactionId,
    decimal AmountVnd,
    string PaymentProvider,
    string Status,
    string Currency = "VND",
    string? RawPayloadJson = null
);

public sealed record StudentVipHistoryDto(
    string CurrentPlan,
    string CurrentStatus,
    DateTime? StartDate,
    DateTime? EndDate,
    IReadOnlyList<WalletTransactionItemDto> PaymentTransactions
);

public sealed record AdminWalletTransactionListItemDto(
    Guid Id,
    Guid WalletId,
    Guid UserId,
    string UserEmail,
    string UserDisplayName,
    string TransactionType,
    string Status,
    decimal Amount,
    decimal BalanceBefore,
    decimal BalanceAfter,
    string? ReferenceCode,
    string? PaymentProvider,
    string? ProviderTransactionId,
    string Reason,
    Guid? PerformedByAdminId,
    DateTime CreatedAt,
    DateTime? CompletedAt
);

public sealed record AdminWalletAuditLogDto(
    Guid Id,
    Guid? ActorId,
    Guid? TargetUserId,
    string TargetUserEmail,
    Guid? TransactionId,
    string Action,
    string Reason,
    decimal? BeforeBalance,
    decimal? AfterBalance,
    DateTime TimestampUtc,
    string CorrelationId
);

public sealed record AdminWalletAdjustRequestDto(
    Guid UserId,
    decimal AmountVnd,
    string Reason
);

public sealed record WalletReconciliationItemDto(
    Guid WalletId,
    Guid UserId,
    string UserEmail,
    decimal WalletBalance,
    decimal LedgerCompletedSum,
    decimal Discrepancy,
    decimal ReservedBalance,
    decimal LedgerReservedBalance,
    decimal ReservedDiscrepancy,
    bool IsBalanced
);

public sealed record WalletReconciliationReportDto(
    int TotalWalletsChecked,
    int BalancedCount,
    int MismatchedCount,
    DateTime CheckedAtUtc,
    IReadOnlyList<WalletReconciliationItemDto> Items
);

public sealed class PaymentProviderUnavailableException : InvalidOperationException
{
    public PaymentProviderUnavailableException(string message) : base(message) { }
}

public sealed class IdempotencyConflictException : InvalidOperationException
{
    public IdempotencyConflictException(string message) : base(message) { }
}
