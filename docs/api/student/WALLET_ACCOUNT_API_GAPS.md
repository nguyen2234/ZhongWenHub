# Wallet, Account & Companion API integration notes

Updated against `feature/wallet-account-backend` SHA `0c5b30c0d8447d07d299909dcbeb3bd7606eb069`. This records the current API contract and known gaps for Frontend/Backend handoff. It does not enable a real payment provider.

## Student wallet

Authenticated routes derive the user from the current principal; the client must not send a user ID for Student-owned reads.

| Route | Response / behavior |
|---|---|
| `GET /api/v1/wallet/me` | `StudentWalletSummaryDto`: `walletId`, `balanceVnd`, `currency`, `totalDepositedVnd`, `totalSpentVnd`, `pendingDepositsCount`, `hasConfiguredPaymentProvider`, `configuredPaymentProvider`. Totals are based on completed ledger entries; only VND is surfaced by the current implementation. |
| `GET /api/v1/wallet/me/transactions` | `PagedResponse<WalletTransactionItemDto>`; filters `page`, `pageSize`, `transactionType`, `status`, `from`, `to`. Items include `id`, type/status, signed `amount`, `balanceBefore/After`, reference/provider, reason, `createdAt`, `expiresAt`, `completedAt`. |
| `GET /api/v1/wallet/me/transactions/{transactionId}` | `WalletTransactionDetailDto`; query is scoped by both transaction ID and current user ID. |
| `GET /api/v1/wallet/me/subscriptions` | `StudentVipHistoryDto`: current plan/status/start/end plus up to 50 payment-related ledger rows. It is a bounded transaction-derived history, not a complete immutable subscription event history. |
| `POST /api/v1/wallet/me/deposits` | Accepts `amountVnd`, optional `idempotencyKey`, optional `note`; returns transaction/reference, amount/currency, status, creation/expiry, provider flag, optional QR/payment URL and integration message. |

Frontend displays the API balance/totals/status and server-paged history. Pending deposits are not included in available balance. Filters/page values are sent to the Backend; empty and request-error states remain distinct.

### Deposit/payment readiness

The current Backend implementation does **not** produce a QR payload or payment URL: `BuildDepositResult` returns both as `null`. `hasConfiguredPaymentProvider`/`providerConfigured` currently mean only that `PaymentProvider:Name` is non-empty; they do not verify an adapter, merchant credentials, a supported payment method, or callback verification. `POST /deposits` creates a `PENDING` transaction even when the provider name is absent. The Frontend therefore keeps deposit creation disabled and does not call POST while the API cannot provide usable payment instructions. Existing pending counts are shown as Backend data.

Before enabling deposits, Backend must expose a trustworthy readiness signal and create intents only when a working provider flow is available, validate key reuse against the original request payload, and return real payment instructions. Client retries must reuse the same idempotency key and must never cause a second wallet credit.

`POST /api/v1/wallet/payments/webhook` is anonymous and currently authenticates with a shared static `X-Webhook-Secret`. This is not a production payment-provider integration or signed callback verification. No real payment flow should be enabled until provider-specific signature verification, timestamp/replay policy, amount/currency/reference checks, and operational credentials are reviewed against the provider's official documentation.

There is no separate Student payment-status endpoint; owned transaction list/detail can be refreshed for current persisted state. Backend currently lacks an explicit, scheduled expiry transition for pending deposits, and confirmation does not reject an already-expired pending transaction. Do not present expiry as an enforced server transition until that behavior exists.

## Admin wallet

The new Admin controller is protected by `PolicyConstants.AdminAccess`.

| Route | Response / behavior |
|---|---|
| `GET /api/v1/admin/wallet/transactions` | Paged ledger rows with `page`, `pageSize`, `search`, `transactionType`, `status`, `userId`, `from`, `to`. |
| `GET /api/v1/admin/wallet/transactions/{id}` | One ledger row with account, provider reference, balance snapshots, reason and admin actor ID. |
| `GET /api/v1/admin/wallet/reconciliation` | All wallet/ledger sums, optionally filtered by `userId`; returns counts, check time and discrepancies. This response is not paginated. |
| `GET /api/v1/admin/wallet/audit-logs` | **Contract mismatch:** currently delegates to the transaction query and returns `AdminWalletTransactionListItemDto`, not audit records. |

Balance adjustments continue through the existing audited Admin user operation (`POST /api/v1/admin/users/{id}/wallet/adjust`); the new Admin wallet controller does not add another adjustment route. Do not build a second direct balance mutation path.

`GET .../audit-logs` must be changed to return actual audit entries (actor, action, target, reason, timestamp, result) or renamed before the UI can claim a complete audit history. The current UI labels it as an API ledger view and warns that it is not a standalone audit log.

## Avatar upload

`POST /api/v1/auth/me/avatar` accepts multipart field `file`, derives ownership from the current principal, accepts JPG/JPEG/PNG/WebP up to 2 MiB, checks declared MIME/extension and leading file signature, saves under a per-user avatar directory, updates the current profile, and returns `UserDto` including `avatarUrl`. Frontend performs the same type/size/signature checks, sends `FormData` through `httpClient` without setting `Content-Type`, previews locally, and only displays same-origin/configured-API avatar URLs or the allowlisted `/uploads/avatars/` path.

Backend security review notes: upload checks only leading signatures; it does not decode/re-encode image pixels or bound image dimensions, and replacing an avatar does not delete the previous stored file. Add image decoder validation/dimension limits and a cleanup/retention policy. Verify static file serving and storage permissions in deployment. These are storage/security hardening items; the Frontend does not accept arbitrary remote image origins.

## Account and VIP data

`GET /api/v1/auth/me` and `PUT /api/v1/auth/me` remain the profile read/update contract. Update accepts supported profile properties (display name and avatar URL); uploaded avatar values are persisted by the upload route. The UI updates AuthContext after upload so the profile and Student shell refresh together. Existing password/change settings remain on their existing routes.

`GET /api/v1/wallet/me/subscriptions` supports current VIP state and recent related ledger rows. It does not provide a complete subscription lifecycle/payment history, and its current query includes deposits alongside subscription transaction types. Treat it as the API-provided history view and do not infer extra subscription events or payments.

## AI Learning Companion

`GET /api/v1/ai-companion/recommendations` is authenticated and derives the learner ID from claims. `LearningCompanionResponseDto` fields: `source`, `aiEnhanced`, `aiUnavailableReason`, `greeting`, `adviceSummary`, `generatedAtUtc`, and up to three recommendation items (`id`, `priority`, `category`, `title`, `reason`, `targetRoute`). Rules-based recommendations use persisted learner/activity data; the optional AI provider only rephrases the rules result. Frontend labels `RULE_BASED` clearly, validates each target against an internal route allowlist, maps `/my-classes` to the existing `/classes`, aborts requests on account changes, and never navigates to an arbitrary URL.

The endpoint may call the configured backend AI provider. Frontend must not call Gemini directly or issue duplicate requests on component rerenders.

## Ledger integrity review findings for Backend follow-up

- Deposit idempotency lookup scopes by user/key but does not compare a reused key's amount/note with the original request; a reused key returns the first intent regardless of changed amount.
- Deposit confirmation is wrapped in a serializable transaction and provider transaction/reference columns are unique. However, confirmation does not reject `ExpiresAt <= now`, does not validate callback provider against an enabled provider adapter, and marks any non-`COMPLETED` callback status as `FAILED`.
- Shared-secret webhook validation is not a signed provider webhook and has no timestamp/HMAC replay window. Unique provider transaction ID gives duplicate-ID protection only; it does not verify provider origin.
- VIP purchase uses a serializable transaction for wallet debit, ledger insert and subscription update. Its idempotency marker is embedded in `Reason`; the same key reused with a different plan/duration is treated as already processed without payload comparison, and has no dedicated unique idempotency constraint.
- Existing Admin wallet adjustment writes balance and ledger together through `SaveChanges`, and checks student/teacher role plus non-negative result. It does not wrap the subsequent audit record write in the same transaction. `UserWallet.RowVersion` is configured, so concurrent saves can conflict, but the Admin adjustment path does not explicitly retry/report optimistic concurrency in a bounded manner.
- Existing subscription purchase and Admin user subscription grant/update are separate balance/subscription mutation paths. Current source scan found wallet balance writes in `WalletService` (deposit), `SubscriptionService` (VIP debit), and `AdminUserService` (admin adjustment); `DbInitializer` only seeds initial wallets. Continue auditing any newly added writer against ledger and audit atomicity.

These integrity issues require Backend remediation and SQL Server concurrency/integration tests before payment or full merge readiness. No Dev/Production database was accessed or modified during this integration.
