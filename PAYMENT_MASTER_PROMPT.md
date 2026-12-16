# MASTER PROMPT — ZhongWenHub Live Payments (PAY00–PAY08)

## Mission
You are Codex, authorized to autonomously implement, review, fix and verify the remaining payment functionality in ZhongWenHub. Execute source changes, not just planning. Continue PAY00 through PAY08 without requesting approval at every phase. Reuse the current implementation; do not rebuild a second wallet/payment system. Work on `codex/sepay-live-fullstack` and existing draft PR #60. Read `AGENTS.md`, `MACHINE_HANDOFF.md`, #50, #54, #46 and the latest PR/reports first. Existing course requirements #39–#48 and system gates remain in force; this prompt refines payment implementation and does not invalidate historical evidence or authorize real settlement.

## Non-negotiable constraints
- Follow AGENTS.md as sole workflow. Local workspace D:\ZhongWenHub only; no new clone/worktree, destructive reset/clean/stash, force push, auto-merge or deployment. Fetch and verify current remote HEAD; preserve unrelated changes. Commit/push explicit files only.
- Before DB writes verify environment, SQL instance, DB name and DatabaseSafetyGuard. All migrations, seed, integration/E2E use a dedicated disposable SQL Server DB. ZhongWenHub_Dev, shared and production databases are read-only during QA. Never fabricate outcomes via direct SQL status edits.
- No real bank transfers, real payment settlement, live polling/webhook activation, paid calls or real withdrawals during implementation/QA. Keep live processing disabled by default; final live smoke test requires separate explicit authorization and verified secure deployment/config. Do not expose credentials, bank PII, bearer tokens or production data in Git/logs/screenshots.
- Preserve role permissions, ownership, course approval, existing history, ledger integrity and other modules. Admin does not approve normal topups, VIP or course/teaching-package purchases. Admin approves/rejects withdrawal requests and resolves abnormal transactions, with audit. Content Manager retains approved academic/course approval responsibilities; no finance permissions by default.
- Do not assume policy for fees, revenue split, settlement delay, refund eligibility or withdrawal rights. Reuse approved existing policy and document gaps; no invented commission or irreversible financial changes. For unapproved decisions, block only the affected operation and continue independent phases. No claim of regulated payment readiness based on software tests alone.

## PAY00 — Baseline / inventory
- Verify branch, HEAD, PR #60, existing reports, migrations, relevant controllers/services/entities and FE routes. Inventory wallet/ledger, VietQR, SePay, VIP, course/teaching-package purchases, revenue, withdrawals, refunds, reconciliation, RBAC and hidden/legacy APIs.
- Compare actual behavior with #46 and #54. Identify implemented, partial, missing, obsolete and conflicting flows; do not repeat evidence valid at current HEAD. Resolve conflict with legacy manual confirmation: ordinary live topup must be automatic; do not remove legitimate sandbox/audit history or introduce a live manual-credit bypass.
- Record baseline and targeted implementation plan in the existing finance checkpoint (or PAYMENT_PROGRESS.md only if none exists). Then implement immediately.

## PAY01 — Financial foundation
- Reuse existing tables/services/migrations; introduce additive schema changes only where justified. Integer-VND semantics (no float, no fractional VND), validated positive amounts and bounded limits; server authoritative pricing.
- Available, reserved and eligible-withdrawable balances; immutable ledger with unique transaction/reference constraints and audit, atomic order/ledger/balance updates, concurrency-safe nonnegative balances; idempotency on retry and unique provider event/reference. Reconcile historical balances without destructive rewrite or direct adjustment bypass.
- Gate: targeted unit + isolated SQL rollback/concurrency/duplicate/insufficient funds tests; prove ledger and balances agree.

## PAY02 — SePay connection and security
- Verify supported SePay API, auth, response mapping, webhook signature/API-key mechanism and polling against current official docs (https://docs.sepay.vn/); do not invent endpoint/fields. Use existing provider abstraction; verify incoming direction, receiving account, reference, amount and provider transaction ID. Handle paging/cursor, retry/backoff, timeouts and duplicate webhook/poll overlap.
- Admin payment configuration in a simple popup: API token input, connect/test, auto-discover eligible bank account (choose only if multiple), masked connection state, disconnect. Invalid replacement must not destroy last valid config. Secrets server-side and protected at rest; never echo token. Webhook secret separate from API token where required. Polling/webhook share one idempotent settlement path; sandbox fixtures only, live polling guarded and off by default.
- Gate: mocked/synthetic provider contract tests, auth rejection, disabled processing, cursor and reconnect tests; document operator setup and prerequisites. No real provider calls without approval.

## PAY03 — VietQR topup and reconciliation
- Student/eligible Teacher creates amount/order; unique transfer content and correct bank details/QR; server UTC expiry exactly 30 minutes, countdown derived from server time. Pending -> paid/canceled/expired transitions atomic; user can cancel pending orders; UI refresh/relogin restores status. Provider-confirmed valid timely incoming transfer credits wallet exactly once and updates order in same DB transaction.
- Wrong account/amount/content, duplicate ID, canceled/late transfer: never silently credit or discard real funds; retain event and route to exception/reconciliation with traceable evidence and resolution policy; distinguish delayed delivery from actual bank transfer time when trustworthy. Do not allow client/manual mark-paid to grant funds. Handle race between cancel/expiry/settlement and provider retries.
- Gate: synthetic API/provider -> real service -> SQL ledger read-back -> UI status, replay, expiry/cancel/race, wrong amount/account/reference, cross-user access denial. No live money.

## PAY04 — VIP/Premium wallet checkout
- Preserve actual ZhongWenHub VIP catalog and entitlements. Simple unified VIP/wallet layout: show wallet balance, plan cards and payment button. Server checks price/eligibility; insufficient funds opens modal with exact deficit and primary action to topup; no “Để sau” button. Never deduct until successful checkout; do not auto-charge after topup without an explicit authorized purchase flow.
- Atomic wallet debit + subscription/entitlement activation, snapshot price/benefits, UTC expiry, renewal rules per existing policy; prevent duplicate purchase/activation and unauthorized access. No Admin approval.
- Gate: sufficient/insufficient funds, double-click/retry, concurrent purchases, expiration/renewal and RBAC tests, real browser flow.

## PAY05 — Course / teaching-package checkout and teacher revenue
- Respect existing unified-course requirements #39–#48 and actual product model (do not reintroduce legacy classroom/package duplication). Verify published/approved course, available seat and valid price; atomically debit wallet, enroll exactly once and record revenue via existing policy. Handle duplicate purchase, last-seat concurrency, teacher ownership, free courses, cancellation/refund policy. Never invent fee/commission split.
- Teacher views own enrollments, revenue and available/pending funds; Admin sees finance/reconciliation totals; Content Manager retains academic approval only. No Admin approval of a valid purchase.
- Gate: Student A/B, Teacher A/B, last seat, insufficient balance, rollback, role isolation and SQL order/ledger/enrollment/revenue chain; reuse #46 evidence when applicable.

## PAY06 — Withdrawals and refunds
- Only policy-eligible funds/users can withdraw; validate bank details server-side, reserve balance atomically, prevent double-spend. Status transitions requested/review/approved/rejected/paid (map to current domain), rejection releases reserve, approval is NOT evidence of bank payout. Mark completed only after authorized verified payout evidence; unique payout reference and audit, protect bank data. No auto transfer or real payout in QA.
- Refund against original transaction, enforce remaining refundable amount and prevent duplicate/over-refund; distinguish wallet refund from bank payout, preserve entitlement/enrollment consequences according to approved policy. Abnormal deposits handled in auditable reconciliation, not arbitrary balance edits.
- Gate: parallel withdrawal/purchase, repeated approve/reject/refund, balance release, ownership/RBAC, traceable SQL and UI. Block undefined policy, not unrelated tasks.

## PAY07 — FE / four-role consistency
- Implement the minimum necessary UI alongside each phase; PAY07 is final polish and integration, not a wholesale redesign. Use repository AGENTS.md palette/design tokens; Vietnamese error messages, loading/empty/error/success, responsive 375/768/1440. No decorative AI icons, no unnecessary modal fields, no route-level lazy loading introduced. Optimize actual API queries, server-side pagination, indexes and avoid N+1; no unbounded lists.
- Student: wallet/topup/history, VIP, approved course purchase, eligible withdrawal/refund.
- Teacher: own wallet/revenue/history/withdrawal; Admin: SePay popup, transactions/exceptions, audit, withdrawal approval and existing VIP settings; Content Manager: preserve existing academic UI, no new finance access.
- Audit API coverage, navigation, accessibility, ownership and legacy routes; no hidden manual-credit or approval bypass. Browser QA across roles; no PII in artifacts.

## PAY08 — Final acceptance / handoff
- Run focused checks during implementation, then appropriate final BE build/unit/integration, FE lint/build/tests, EF pending model changes, isolated fresh/upgrade migration, SQL financial/concurrency tests and Playwright real UI actions. Use repository commands and actual environment; do not skip/relax assertions. Check regression in existing course/learning/admin/teacher/student flows; use existing SYS04/SYS09 gates and reports.
- Record exact commands, counts, cases, commit, branch, redacted evidence, blockers and statuses PASS/FAIL/BLOCKED/NOT RUN/N/A. Separate source completion, sandbox technical acceptance, demo readiness and live readiness. Real banking smoke test and production/regulatory/operational readiness remain NOT RUN/BLOCKED unless separately authorized and verified.
- Update existing finance/acceptance tracker, #54, #46 when relevant, #59 and PR #60 with concise evidence; close only issues with actual criteria met. Keep PR draft/unmerged until owner approves. Never mark READY simply because builds pass.

## Execution / checkpoint
For each phase, inspect only relevant files, implement missing pieces, run targeted tests, fix in-scope defects, update tracker and commit/push a coherent batch. If a genuine blocker persists after three reasonable attempts, report exact reason and continue independent work. Broad suites once at meaningful boundaries. Commit examples: `feat(pay03): settle VietQR topups idempotently`, `fix(pay06): reserve withdrawal balance atomically`. Avoid duplicate PR/issues/reports. Final report must include phase matrix, changed routes/schema, test evidence, unresolved risks, operator setup checklist and verified remote HEAD. Start PAY00 now and proceed through PAY08 autonomously.
