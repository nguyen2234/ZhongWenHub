# P07 Findings — Wallet and Payments

Date: 2026-12-14. Status: **IMPLEMENTATION IN PROGRESS — NOT ACCEPTED**.

## Existing verified baseline

Historical isolated-runtime evidence remains as recorded below and in the linked Issue #54 comments: VietQR reconciliation desktop/mobile and targeted backend flows previously passed on a guarded MigrationVerify database. These results predate the SePay implementation and do not verify it. No real settlement was attempted.

## SePay Local API Polling source implementation

- Reuses `VietQrPaymentOrder`, `WalletTransaction`, existing VIP/payment fulfillment and canonical paid teaching-package enrollment paths; no parallel order/ledger system was introduced.
- Added typed `ISePayTransactionClient`/`SePayTransactionClient`, configuration DTOs/API at `GET/PUT /api/v1/admin/payments/sepay/config`, a hosted local polling worker, durable cursor/status in existing `system_settings`, and additive `sepay_transactions` inbox schema/migration.
- Poll period defaults to 30 seconds (admin-configurable 30–3600), page size is configurable (1–500), timeout is bounded, worker does not overlap per process and retries with capped delay. Provider transaction IDs are unique in SQL.
- Order QR uses the configured receiving account and existing unique order code. Wallet top-up, VIP, and teaching-package orders are automatically fulfilled once for an exact valid SePay transfer. Admin does not confirm routine payments; Admin handles withdrawal requests and abnormal/reconciliation cases only. Wrong amount, ambiguous, duplicate, late, cancelled, or invalid target payments are retained for review/refund.
- Admin config response masks the API token. The API token is protected with ASP.NET Core Data Protection before persistence in `system_settings`; production replicas must share a durable Data Protection key ring. Logs omit token and response body.
- LIVE polling is fail-closed by default. Enabling it requires the separate deployment setting `SePay__LivePollingAuthorized=true`; the Admin API rejects activation and the UI disables the toggle unless this gate is set. Keep it absent/false until a SePay account exists and live testing is authorized.
- Admin can inspect imported provider transactions and sync status; valid exact matches are fulfilled by polling. Confirm endpoint returns Conflict to reject the obsolete manual confirmation path. Duplicate additional bank transfers are flagged in the SePay inbox while preserving the original confirmed order, revenue, and fulfillment.
- **Fixed in local review:** source now maps the official classic API v1 `transactions[]` fields (`transaction_date`, `account_number`, `amount_in`, `amount_out`, `transaction_content`, `reference_number`, `bank_brand_name`), accepts string transaction IDs, derives direction from amounts, and advances with `since_id` (next ID). No `last_id` field is assumed. Verified against [SePay transaction API](https://docs.sepay.vn/api-giao-dich.html) and [API token guide](https://docs.sepay.vn/tao-api-token.html); classic endpoint uses Bearer token at `my.sepay.vn/userapi/transactions/list`. Production API credentials still required for provider test; none was used.
- **Fixed in local review:** admin endpoint is restricted to official `https://my.sepay.vn`, avoiding bearer-token disclosure to arbitrary HTTPS hosts. Payment order and wallet deposit matches now require a unique alphanumeric token boundary match; ambiguous references are retained for review. Missing transaction timestamps no longer settle wallet deposits.

## Migration and local configuration

- Additive migration: `20261214090000_AddSePayPollingInbox`; migration metadata/model snapshot synchronization is included in the local review changes. The isolated SQL Server migration verification **PASS**ed on a disposable GUID-named database; no shared/main database was written.
- Configure via Admin > VietQR/SePay: HTTPS base URL, API token, bank code/name, recipient account/name, QR template, interval/page size, polling toggle. Prefer injecting token through a protected deployment secret mechanism; do not commit it. Token replacement is optional on updates and blank input preserves current value.
- Local service can poll outbound HTTPS without webhook, public domain, tunnel or hosting. Keep LIVE polling disabled until an account is configured and live-money testing is authorized.

## Files/API and remaining limitations

- Backend adds `Business/Wallet/SePay/*`, `AdminSePayController`, `SePayTransaction` and migration; updates `VietQrPaymentService` to use SePay as the single receiving-account config and `ApplicationDbContext`/DI.
- Frontend adds SePay Admin config service/section and enables student wallet top-up QR/order status refresh through the canonical VietQR API.
- Existing admin confirm endpoint is disabled for routine orders. VIP/course auto-fulfillment retains existing amount, plan/package, enrollment, date, and capacity guards. Provider payout/refund API is not implemented; refunds remain manually reconciled as existing contract expects.
- Shared Data Protection key-ring configuration across production replicas remains deployment work. The polling overlap guard is process-local; SQL uniqueness and serializable transactions protect duplicate inbox/ledger writes, but SQL Server multi-process behavior still needs isolated integration evidence.

## Verification status for this Cloud handoff

- Focused unit tests: **PASS** `VietQrPaymentServiceTests` (14/14), including official snake_case/string ID/direction parsing, automatic topup/VIP settlement, provider replay idempotency, duplicate-transfer preservation of original fulfillment/revenue, late top-up review without wallet credit, delayed import of an on-time top-up credited exactly once, and rejection of polling activation without the deployment authorization gate. Naive SePay v1 timestamps are interpreted as Vietnam time. Review confirmed `REJECTED` cannot reach fulfillment: the polling status guard permits only `PENDING`/`EXPIRED`; rejected orders are retained for review/refund.
- Backend unit suite: **PASS** 576/576 (`dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-restore`).
- Frontend build: **PASS**; frontend suite: **PASS** 617/617. Prior responsive verification exists for pre-SePay VietQR only; SePay browser acceptance is **BLOCKED** because no verified isolated runtime and role accounts are available.
- SQL Server migration integration: **PASS** `VietQrMigrationSqlServerTests` (1/1), including apply/rollback/reapply on a disposable GUID-named verification DB. No shared/main database was written. Concurrent withdrawal and SQL idempotency checks are **BLOCKED** because the configured target is the shared `ZhongWenHub_Test` database and no verified disposable SQL target is configured.
- Course and withdrawal SQL workflows and 30-minute expiry against SQL Server: **NOT RUN**. Student/Admin/Teacher browser role acceptance: **BLOCKED** because no verified isolated API/UI runtime and separate role accounts were available.
- SePay LIVE API/settlement: **NOT RUN** by explicit instruction; no account was configured and polling was not enabled. No issue is accepted/closed; P07 remains open.

## Basic payment acceptance — 2026-12-15

- Fixed deployment authorization for SePay polling and webhook imports, course payment eligibility, and capacity checks. The user reports a successful real bank transfer; no live provider call was made during this verification.
- PASS: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path "$env:TEMP\zhw-payment-unit" --no-restore --filter "FullyQualifiedName~VietQrPaymentServiceTests|FullyQualifiedName~TeachingPackageServiceTests|FullyQualifiedName~LearnerWorkspaceUpgradeTests"` (32/32 before the final capacity change); payment-only rerun 18/18.
- PASS: `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path "D:\ZhongWenHub\Backend\tests\ZhongWenHub.IntegrationTests\bin\isolated-artifacts" --no-restore --filter "FullyQualifiedName~VietQrConcurrencySqlServerTests|FullyQualifiedName~WalletFinancialConcurrencySqlServerTests|FullyQualifiedName~TeacherEnrollmentRetryTests"` (8/8 on an isolated MigrationVerify database).
- PASS: `bun test src/tests/subscription-vip.test.ts src/tests/vietqr-payment-service.test.ts src/tests/wallet-ledger-model.test.ts src/tests/student-teaching-packages.behavior.test.ts` (15/15), and `bun x tsc --noEmit -p tsconfig.app.json` from Fontend.
- An additional wallet/companion test failed on an existing lesson route expectation. Full system acceptance and live settlement were not run. P07 remains open for the wider criteria.

## Basic finance follow-up — 2026-12-15

- Fixed VietQR order response timestamps: SQL Server datetime2 loses the UTC kind on read. Order creation, expiry, review and refund timestamps now carry the UTC zone to the browser. Added a read-back/JSON regression using an in-memory synthetic order.
- Input/output checked in focused tests: a server-priced course order plus an exact synthetic SePay transfer produces one confirmed order, one approved enrollment, one active linked-class membership and one ledger entry. Replaying the transfer does not duplicate these records. A full class produces REFUND_REQUIRED with no enrollment or ledger credit. Wallet top-up and VIP tests cover their respective ledger and entitlement results.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path "$env:TEMP\zhw-finance-unit" --no-restore --filter "FullyQualifiedName~VietQrPaymentServiceTests|FullyQualifiedName~TeachingPackageServiceTests|FullyQualifiedName~LearnerWorkspaceUpgradeTests" --verbosity quiet` passed 35/35.
- `cd Fontend; bun test src/tests/subscription-vip.test.ts src/tests/vietqr-payment-service.test.ts src/tests/wallet-ledger-model.test.ts src/tests/student-teaching-packages.behavior.test.ts src/tests/wallet-fullstack-integration.test.ts` passed 19/19. `bunx tsc --noEmit -p tsconfig.app.json` passed.
- This follow-up used in-memory unit tests only. No provider call, real transfer or SQL write was performed. Live provider verification and broader P07 acceptance remain open.
## VIP fulfillment and legacy route follow-up — 2026-12-15

- VietQR and SePay fulfillment now update the user's single subscription row. Same-plan renewals extend remaining time; a changed or expired plan starts its purchased term. Orders and ledger entries retain payment history.
- Legacy direct-wallet upgrade and renewal routes return 410 for students. Cancellation requires Student access. Administrative grants remain available.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/vip-controller-audit --filter 'FullyQualifiedName~SubscriptionLegacyControllerTests|FullyQualifiedName~VietQrPaymentServiceTests|FullyQualifiedName~SubscriptionServiceTests' --verbosity quiet` passed 32/32.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/vip-fulfillment-audit --filter FullyQualifiedName~VipFulfillmentSqlServerTests --verbosity quiet` passed 1/1. A guarded disposable SQL Server database verified plan changes, cancellation, renewal and replay with synthetic transactions. No live payment was made.


## 2026-12-15 — Admin connection versus learner QR readiness

- Read-only runtime check at `GET http://localhost:5000/api/v1/system/database-environment` confirmed Development / ZhongWenHub_Dev / isTestDatabase=false.
- Read-only SQL projection of `system_settings` for `sepay_config` confirmed PollingEnabled=false, HasProtectedToken=1, HasAccount=1. No secrets or account details were selected.
- Learner QR creation is rejected by VietQrPaymentService when SePay readiness is false despite an existing token. Admin previously displayed connection success without checking readiness.
- Admin heading, saved-connection notice and configuration badge now use readiness and display actionable guidance when synchronization is disabled.
- `cd Fontend; bun run build` PASS. Existing bundle size and mixed static/dynamic import warnings remain. No browser acceptance or live payment test was performed.
- User explicitly authorized live SePay polling and the SePay configuration write on ZhongWenHub_Dev. Enabled LivePollingAuthorized in local Development configuration for both source and the running binary directory, then transactionally changed only PollingEnabled from false to true in the existing sepay_config row (one row updated). Local environment configuration is excluded from the commit.
- Runtime reloaded configuration without restart. SQL read-back confirmed PollingEnabled=true and a fresh sepay_poll_status of OK at 2026-12-15T14:46:31.1293306+00:00, demonstrating the running worker passed the same IsReady predicate used by learner QR creation and completed a provider poll. No new payment order or bank transfer was created for verification. Learner browser acceptance remains unperformed.
