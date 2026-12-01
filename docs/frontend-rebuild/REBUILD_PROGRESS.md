# Frontend rebuild progress

Branch: redesign/vibe-coding
Original baseline: ab71f9f65aba59236e2a497e37b8c495be9dc0bb
Current phase: Admin first
Next feature after review: A03 — User detail and edit
Status: A02 IMPLEMENTED — AWAITING QA AND REVIEW

A00 introduces an Admin-only shell. Previous unapproved Student redesign tasks are not part of this baseline.

| Feature | Status | Evidence / limitations |
|---|---|---|
| A00 | approved / integrated | User approved visual direction and QA. Fixed desktop header truncation, collapsed student portal label, drawer collapse control, and AdminShell effect warning. Frontend build and lint passed. 522 unit tests passed. |
| A01 | approved / integrated | QA PASS & user approved. Rebuilt Admin Dashboard (`AdminDashboardPage.tsx`, `admin-dashboard.css`) with real backend data, 8 KPI groups, 7 chart metrics, filters, Teacher–Class relation, alerts navigation, and responsive 1440/768/375px. Fixed trailing KPI grid gap. Lint (0 errors), build, and 522 unit tests passed. Note for later review: verify backend semantics of `Tổng học viên` (15) vs `+35 mới` in period. |
| A02 | implemented — awaiting QA and review | Rebuilt Admin user list presentation with scoped summary, filters, desktop table and mobile rows. Existing API, search, server pagination, sorting, selection, create and lock actions retained. Build passed. Targeted lint passed with existing React Compiler warnings. 21 related tests passed. Browser QA remains with Antigravity. |
| A03–A12 | pending | Run sequentially after preceding reviews |
| Other roles | deferred | Do not implement until Admin approved and user selects next role |

Statuses: pending → implemented (awaiting review) → approved/integrated; blocked if meaningful implementation impossible. Only user approval counts. Each task updates one row with changed module, test results, screenshot references (if accessible), remaining limitations and next candidate. A new task must use the latest approved branch HEAD, not reset to original baseline. Do not claim tests or approvals that did not occur.
