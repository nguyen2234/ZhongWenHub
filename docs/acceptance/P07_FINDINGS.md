# P07 Findings — Wallet and Payments

Date: 2026-12-14. Status: **IMPLEMENTATION IN PROGRESS — NOT ACCEPTED**.

## Existing verified baseline

Historical isolated-runtime evidence remains as recorded below and in the linked Issue #54 comments: VietQR reconciliation desktop/mobile and targeted backend flows previously passed on a guarded MigrationVerify database. These results predate the SePay implementation and do not verify it. No real settlement was attempted.

## SePay Local API Polling source implementation

- Reuses `VietQrPaymentOrder`, `WalletTransaction`, existing VIP/payment fulfillment and canonical paid teaching-package enrollment paths; no parallel order/ledger system was introduced.
- Added typed `ISePayTransactionClient`/`SePayTransactionClient`, configuration DTOs/API at `GET/PUT /api/v1/admin/payments/sepay/config`, a hosted local polling worker, durable cursor/status in existing `system_settings`, and additive `sepay_transactions` inbox schema/migration.
- Poll period defaults to 30 seconds (admin-configurable 30–3600), page size is configurable (1–500), timeout is bounded, worker does not overlap per process and retries with capped delay. Provider transaction IDs are unique in SQL.
- Order QR uses the configured receiving account and existing unique order code. Wallet top-up creates the existing canonical VietQR order; matched exact wallet deposits settle once into wallet ledger/balance. VIP/course transfer matches enter the existing Admin verification/fulfillment path; no learner self-confirm or synthetic proof is accepted. Wrong amount/late transfer is retained for reconciliation.
- Admin config response masks the API token. The API token is protected with ASP.NET Core Data Protection before persistence in `system_settings`; production replicas must share a durable Data Protection key ring. Logs omit token and response body.
- Admin can inspect imported provider transactions and sync status; exact matched VIP/course transfers can be confirmed via existing admin order review flow with the SePay transaction ID. Late/cancelled, wrong amount, and unmatched transactions remain visible as reconciliation cases.
- The SePay transaction response contract in source expects `transactions[]` and `last_id`, with fields `id`, `transactionDate`, `accountNumber`, `content`, `transferType`, `transferAmount`, and `referenceCode`. Official SePay docs and the AITutor reference repository could not be accessed from this Cloud environment; no live request was made. Codex Local must confirm endpoint/auth/pagination and JSON fields against current SePay docs before enabling polling.

## Migration and local configuration

- Additive migration: `20261214090000_AddSePayPollingInbox`; not applied.
- No database was written and no migration was executed.
- Configure via Admin > VietQR/SePay: HTTPS base URL, API token, bank code/name, recipient account/name, QR template, interval/page size, polling toggle. Prefer injecting token through a protected deployment secret mechanism; do not commit it. Token replacement is optional on updates and blank input preserves current value.
- Local service can poll outbound HTTPS without webhook, public domain, tunnel or hosting. Keep polling disabled until local code review verifies provider contract and secret-at-rest policy.

## Files/API and remaining limitations

- Backend adds `Business/Wallet/SePay/*`, `AdminSePayController`, `SePayTransaction` and migration; updates `VietQrPaymentService` to use SePay as the single receiving-account config and `ApplicationDbContext`/DI.
- Frontend adds SePay Admin config service/section and enables student wallet top-up QR/order status refresh through the canonical VietQR API.
- Existing admin confirm path still fulfills VIP and teaching-package orders (including seat/duplicate/refund-required policy); auto-detection does not bypass those business guards. Provider payout/refund API is not implemented; refunds remain manually reconciled as existing contract expects.
- Official provider contract, shared Data Protection key-ring configuration, concurrency across multiple app processes, polling pagination/catch-up semantics and transactional wallet/ledger fulfillment need Local review.

## Verification status for this Cloud handoff

- Tests, lint, typecheck, build, browser QA, SQL integration, migration, and SePay live calls: **NOT RUN by instruction**.
- No issue is accepted/closed; P07 remains open. No readiness/pass claim is made.
