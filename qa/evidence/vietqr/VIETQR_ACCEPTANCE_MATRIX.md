# Simple VietQR Acceptance Matrix

- **Branch:** `feat/simple-vietqr-payment`
- **Database:** `.\SQLEXPRESS` / `ZhongWenHub_Test` (`Testing` environment; `ZhongWenHub_Dev` untouched)
- **E2E Spec:** `Fontend/e2e/vietqr-payment-e2e.spec.ts`
- **Concurrency Spec:** `Backend/tests/ZhongWenHub.IntegrationTests/VietQrConcurrencySqlServerTests.cs`
- **Latest E2E source:** `Fontend/e2e/vietqr-payment-e2e.spec.ts` (5 serial scenarios, desktop project)
- **E2E Report:** `qa/evidence/vietqr/playwright-report.json` is historical for the prior 4-scenario source; it is not evidence for the new reconciliation flow.
- **Concurrency TRX:** `qa/evidence/trx/vietqr-concurrency.trx` (`1 passed, 0 failed`)
- **Cloud verification:** `bun test src/tests` passed 612/612; targeted VietQR .NET unit tests passed 4/4; integration-test project build passed. The full Backend unit project reported 503/535 because its SQL Server-dependent tests could not connect to `ZhongWenHub_Test` and AI-provider tests could not resolve their configured external host in Cloud. SQL migration execution and live Backend E2E were not run.

| ID | Acceptance Criterion | Route / Endpoint / Test | Status | Evidence |
|---|---|---|---|---|
| VQR-01 | Admin configures VietQR bank account (`BankCode`, `BankName`, `AccountNumber`, `AccountHolder`) | `/management/admin/payments` (`PUT /api/v1/admin/payments/vietqr/bank-config`) | PASS | `qa/evidence/vietqr/admin-vietqr-bank-config.png` |
| VQR-02 | Student creates VIP (`/subscription`) & Teaching Package (`/packages` -> `Tìm hiểu & đăng ký` -> `Thanh toán VietQR`) orders via UI with exact server-computed price & QR URL | `/subscription`, `/packages` (`POST /api/v1/payments/vietqr/orders`) | PASS | `qa/evidence/vietqr/student-vietqr-qr-dialog.png`, `qa/evidence/vietqr/playwright-report.json` |
| VQR-03 | Student "Tôi đã chuyển khoản" only sets `AWAITING_VERIFICATION`; RBAC blocks self-confirm (`403`) | `POST .../mark-transferred`, `POST .../confirm` (as Student -> `403`) | PASS | `qa/evidence/vietqr/playwright-report.json` |
| VQR-04 | Admin confirms VIP order with required `BankTransactionReference`; VIP activates; wallet NOT debited | `/management/admin/payments` (`POST .../confirm`, `GET /api/v1/wallet/me`) | PASS | `qa/evidence/vietqr/admin-vietqr-confirmed.png` |
| VQR-05 | Duplicate open order reused; duplicate `BankTransactionReference` blocked (`409`); duplicate paid order routed to `REFUND_REQUIRED` without re-activating enrollment; concurrent create/confirm safe | `VietQrConcurrencySqlServerTests.cs`, `VietQrPaymentServiceTests.cs`, E2E Test 3 | PASS | `qa/evidence/trx/vietqr-concurrency.trx`, `qa/evidence/trx/backend-unit-tests.trx`, `qa/evidence/vietqr/playwright-report.json` |
| VQR-06 | Teacher views only own package transactions (platform VIP orders excluded) | `/management/teacher/payments` (`GET /api/v1/teacher/payments/vietqr/orders`) | PASS | `qa/evidence/vietqr/teacher-vietqr-revenue.png` |
| VQR-07 | Teacher rejects `PENDING` enrollment → `REFUND_REQUIRED` → Admin marks `REFUNDED` with `RefundReference` | `POST /api/v1/teacher/packages/enrollments/{id}/reject` → `POST .../refund` | PASS | `qa/evidence/vietqr/admin-vietqr-refunded.png` |
| VQR-08 | Admin revenue summary excludes `REFUND_REQUIRED` & `REFUNDED` from `totalConfirmedRevenueVnd` | `GET /api/v1/admin/payments/vietqr/revenue` | PASS | `qa/evidence/vietqr/playwright-report.json` |
| VQR-09 | Responsive layout at `1440px`, `768px`, `390px` (0 horizontal overflow) | `/management/admin/payments`, `/subscription`, `/packages`, `/management/teacher/payments` | PASS | `qa/evidence/vietqr/playwright-report.json` |
| VQR-10 | Migrations reconcile duplicate orders, repair legacy duplicate cancellations, preserve wallet balance/ledger, enforce the unique open-order index, and retain those invariants through rollback/reapply | `VietQrMigrationSqlServerTests.cs` (`ZhongWenHub_Clean_*`) | NOT VERIFIED IN CLOUD | Existing `qa/evidence/trx/vietqr-migration.trx` predates the updated balance/ledger assertions and legacy-repair scenario |
| VQR-11 | VIP duplicate orders cannot grant two terms; orders created after an existing term starts can renew normally | `VietQrPaymentServiceTests.VipDuplicateOrder_RequiresRefund_WhileLaterRenewalExtendsSubscription` | PASS (unit) | .NET targeted VietQR suite: 4 passed, 0 failed; full suite includes environment-dependent failures below |
| VQR-12 | Student sees an explicit status message and no QR/bank transfer instructions for reported, reconcile, confirmed, refund, rejected, or cancelled orders | `getVietQrOrderGuidance` + `PaymentOrderDialog` | PASS (frontend behavior) | `bun test src/tests`: 612 passed, 0 failed |
| VQR-13 | Admin can cancel an unreceived duplicate, record a duplicate receipt for manual refund, or confirm one paid order; duplicate VIP sibling is routed to refund | Playwright Test 5 + `VietQrReconciliationE2ESeedTests` | NOT VERIFIED IN CLOUD | Real SQL-backed seed and browser test source added; no current Playwright report |
| VQR-14 | Student classroom route/API behavior is unchanged from baseline `18b2e077` | `git diff 18b2e077..HEAD -- Fontend/src/features/classes` | VERIFIED UNCHANGED | No classroom module source was changed by this completion work; no runtime classroom API test was possible |
