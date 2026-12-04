# Wallet, Account & Companion API Integration Notes

Synchronized against `codex/cloud-wallet-account-management` (verified source SHA `0ccaf9b9ba33f92a4f8cfcff160aa2cbee0631ac`). Real payment providers remain fail-closed (`503 PAYMENT_PROVIDER_NOT_CONFIGURED`) until a verified adapter is configured.

## Student Wallet
- `GET /api/v1/wallet/me` → `StudentWalletSummaryDto`: `walletId`, `balanceVnd`, `currency`, `totalDepositedVnd`, `totalSpentVnd`, `totalRefundedVnd`, `totalAdjustedUpVnd`, `totalAdjustedDownVnd`, `pendingDepositsCount`, `failedDepositsCount`, `expiredDepositsCount`, `hasConfiguredPaymentProvider`, `configuredPaymentProvider`.
- `GET /api/v1/wallet/me/transactions` → `PagedResponse<WalletTransactionItemDto>`.
- `GET /api/v1/wallet/me/transactions/{transactionId}` → `WalletTransactionDetailDto`.
- `GET /api/v1/wallet/me/subscriptions` → `StudentVipHistoryDto`.
- `POST /api/v1/wallet/me/deposits` & `POST /api/v1/wallet/payments/webhook` → fail-closed (`503`) when no verified `IPaymentProviderAdapter` is ready. Expired pending deposits transition to `EXPIRED` and durably commit `WALLET_LATE_PAYMENT_RECONCILIATION_REQUIRED` audit records before throwing `InvalidOperationException`.

## Admin Wallet
- `POST /api/v1/admin/wallet/adjust` → canonical atomic adjustment (`Serializable` + balance + ledger + `AuthAuditRecord`). Legacy `POST /api/v1/admin/users/{id}/wallet/adjust` delegates to `IWalletService.AdminAdjustBalanceAsync`; Frontend `user.service.ts` calls `POST /api/v1/admin/wallet/adjust`.
- `GET /api/v1/admin/wallet/transactions` & `GET /api/v1/admin/wallet/transactions/{id}` → ledger queries.
- `GET /api/v1/admin/wallet/reconciliation` → `WalletReconciliationReportDto`.
- `GET /api/v1/admin/wallet/audit-logs` → `PagedResponse<AdminWalletAuditLogDto>` (`id`, `actorId`, `targetUserId`, `targetUserEmail`, `transactionId`, `action`, `reason`, `beforeBalance`, `afterBalance`, `timestampUtc`, `correlationId`).

## Avatar Upload
- `POST /api/v1/auth/me/avatar` → validates 2 MiB limit, extension/MIME, `SixLabors.ImageSharp` `4.1.4` format/dimensions (`<= 4096x4096`, `<= 16,777,216` px), full image decode, path-traversal guard, DB-failure new-file cleanup, and safe old-avatar cleanup.

## AI Learning Companion & Mock Guard
- `GET /api/v1/ai-companion/recommendations` → rule-based real-data recommendations (max 3 items) with optional AI rephrasing.
- `ConfigurableAIProvider` & `AdminOperationsService.UpdateAiProviderConfigAsync` enforce `IHostEnvironment`: `Mock` is permitted only in `Development` and `Testing`, and fails closed in `Production` and `Staging`.
