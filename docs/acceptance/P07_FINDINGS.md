# P07 Findings — Wallet and Payments

Date: 2026-12-13. Status: **IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED**.

## Verified in isolated runtime

- Environment: `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`, guarded Testing API on port 5019 via FE port 5180. No writes to Dev/production; no transfer or settlement occurred.
- Dedicated Playwright reconciliation spec: desktop 1440 **5/5 PASS** (`P07BATCH20261213`) and mobile 390 **5/5 PASS** (`P07MOBILE20261213`). Real student and admin login/UI interactions exercised create/open/report/reconcile flows.
- Read-only SQL confirmed for each run: cancellation -> `CANCELLED`; confirmed -> `CONFIRMED` with bank reference; duplicate reference/refund paths -> `REFUNDED` with the expected bank and refund references. Each run-scoped paid package enrollment was `APPROVED` exactly once.
- FE lint and production build passed (existing warnings remain). First FE unit run detected the intentional contract that teacher enrollment-review routes must remain absent. Removed the conflicting route/UI addition and reran the suite: **617/617 passed**.
- Backend UnitTests: **551/551 passed**.
- Evidence screenshots: `qa/evidence/vietqr/` (bank config, confirmed detail, reconciliation detail, QR dialog, teacher revenue).

## Scope still open

Issue #54 requires more than reconciliation. Wallet top-up ledger/balance, invalid amount, expiration, wrong amount, concurrent/double confirmation, VIP purchase/entitlement/renewal/cancel/expiry, paid course checkout capacity/refund, and Teacher/Admin revenue reporting still need the full browser/API/SQL evidence. Real bank settlement remains NOT RUN. Keep Issue #54 and P07 open until these criteria pass.

## Regression correction

`teacher-v2-packages-attendance.test.ts` explicitly asserts no legacy teacher publish/apply-to-class/enrollment-review frontend routes. The temporary enrollment-review UI/API exposure violated that contract, so it was removed; paid enrollment remains on the existing canonical payment flow.

## Isolated VietQR end-to-end rerun

- Added an in-spec database preflight so the write-enabled payment suite fails before fixture writes unless the runtime reports the unique isolated `MigrationVerify` database.
- Repaired the package checkout browser step to follow the actual UI: open **Xem chương trình**, then select **Thanh toán VietQR** in the package details dialog. The former selector targeted a CTA absent from the rendered card and timed out.
- Seeded dedicated role accounts and reconciliation-only orders through the guarded integration fixture; used a fresh student to avoid inherited enrollment state. No pre-seeded payment result or bank settlement was used.
- Playwright `vietqr-payment-e2e.spec.ts`, desktop 1440: **6/6 PASS** (database guard, Admin config, Student VIP/package order and self-confirm denial, Admin confirm/duplicate-reference rejection, Teacher revenue/Student enrollment, duplicate reconciliation). Total 46.3s.
- Backend `WalletAndCompanionTests` + `VietQrPaymentServiceTests`: **16/16 PASS**. SQL read-back for run `FASTQA20261213A` confirmed the expected `CONFIRMED`, `CANCELLED`, and `REFUNDED` order states and the `APPROVED` enrollment; database queried was the isolated MigrationVerify database above.
- Financial behavior is sandbox-only: no actual bank transfer or settlement occurred. Remaining Issue #54 scope listed above is still open, so P07 is not accepted.
