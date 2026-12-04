# Simple VietQR Acceptance Matrix

- **Branch:** `feat/simple-vietqr-payment`
- **Database:** `.\SQLEXPRESS` / `ZhongWenHub_Test` (`Testing` environment; `ZhongWenHub_Dev` untouched)
- **E2E Spec:** `Fontend/e2e/vietqr-payment-e2e.spec.ts`
- **Concurrency Spec:** `Backend/tests/ZhongWenHub.IntegrationTests/VietQrConcurrencySqlServerTests.cs`
- **E2E Report:** `qa/evidence/vietqr/playwright-report.json` (`4 passed, 0 failed`)
- **Concurrency TRX:** `qa/evidence/trx/vietqr-concurrency.trx` (`1 passed, 0 failed`)

| ID | Acceptance Criterion | Route / Endpoint / Test | Status | Evidence |
|---|---|---|---|---|
| VQR-01 | Admin configures VietQR bank account (`BankCode`, `BankName`, `AccountNumber`, `AccountHolder`) | `/management/admin/payments` (`PUT /api/v1/admin/payments/vietqr/bank-config`) | PASS | `qa/evidence/vietqr/admin-vietqr-bank-config.png` |
| VQR-02 | Student creates VIP & Teaching Package VietQR orders with exact server-computed price & QR URL | `/subscription`, `/packages` (`POST /api/v1/payments/vietqr/orders`) | PASS | `qa/evidence/vietqr/student-vietqr-qr-dialog.png` |
| VQR-03 | Student "Tôi đã chuyển khoản" only sets `AWAITING_VERIFICATION`; RBAC blocks self-confirm (`403`) | `POST .../mark-transferred`, `POST .../confirm` (as Student -> `403`) | PASS | `qa/evidence/vietqr/playwright-report.json` |
| VQR-04 | Admin confirms VIP order with required `BankTransactionReference`; VIP activates; wallet NOT debited | `/management/admin/payments` (`POST .../confirm`, `GET /api/v1/wallet/me`) | PASS | `qa/evidence/vietqr/admin-vietqr-confirmed.png` |
| VQR-05 | Duplicate `BankTransactionReference` across orders blocked (`409`); concurrent confirm allows only 1 success | `VietQrConcurrencySqlServerTests.cs` + E2E Test 3 (`409`) | PASS | `qa/evidence/trx/vietqr-concurrency.trx`, `qa/evidence/vietqr/playwright-report.json` |
| VQR-06 | Teacher views only own package transactions (platform VIP orders excluded) | `/management/teacher/payments` (`GET /api/v1/teacher/payments/vietqr/orders`) | PASS | `qa/evidence/vietqr/teacher-vietqr-revenue.png` |
| VQR-07 | Teacher rejects `PENDING` enrollment → `REFUND_REQUIRED` → Admin marks `REFUNDED` with `RefundReference` | `POST /api/v1/teacher/packages/enrollments/{id}/reject` → `POST .../refund` | PASS | `qa/evidence/vietqr/admin-vietqr-refunded.png` |
| VQR-08 | Admin revenue summary excludes `REFUND_REQUIRED` & `REFUNDED` from `totalConfirmedRevenueVnd` | `GET /api/v1/admin/payments/vietqr/revenue` | PASS | `qa/evidence/vietqr/playwright-report.json` |
| VQR-09 | Responsive layout at `1440px`, `768px`, `390px` (0 horizontal overflow) | `/management/admin/payments`, `/subscription`, `/packages`, `/management/teacher/payments` | PASS | `qa/evidence/vietqr/playwright-report.json` |
