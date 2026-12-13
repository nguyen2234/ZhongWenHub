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
