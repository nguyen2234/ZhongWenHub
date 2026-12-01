# Frontend rebuild progress

Branch: codex/a05-admin-support-staff
Original baseline: ab71f9f65aba59236e2a497e37b8c495be9dc0bb
Current phase: Admin first
Next feature after review: A08
Status: A08-PRE IMPLEMENTED — AWAITING REVIEW

A00 introduces an Admin-only shell. Previous unapproved Student redesign tasks are not part of this baseline.

| Feature | Status | Evidence / limitations |
|---|---|---|
| A00 | approved / integrated | User approved visual direction and QA. Fixed desktop header truncation, collapsed student portal label, drawer collapse control, and AdminShell effect warning. Frontend build and lint passed. 522 unit tests passed. |
| A01 | approved / integrated | QA PASS & user approved. Rebuilt Admin Dashboard (`AdminDashboardPage.tsx`, `admin-dashboard.css`) with real backend data, 8 KPI groups, 7 chart metrics, filters, Teacher–Class relation, alerts navigation, and responsive 1440/768/375px. Fixed trailing KPI grid gap. Lint (0 errors), build, and 522 unit tests passed. Note for later review: verify backend semantics of `Tổng học viên` (15) vs `+35 mới` in period. |
| A02 | implemented — awaiting QA and review | Rebuilt Admin user list presentation with scoped summary, filters, desktop table and mobile rows. Existing API, search, server pagination, sorting, selection, create and lock actions retained. Build passed. Targeted lint passed with existing React Compiler warnings. 21 related tests passed. Browser QA remains with Antigravity. |
| A03 | implemented — awaiting QA and review | Rebuilt user detail, edit form, password reset, wallet adjustment, subscription update and account status confirmation. Existing API handlers, validation and role guards retained. Build passed. Targeted lint passed with existing React Compiler warnings. 14 related tests passed. Browser QA remains with Antigravity. |
| A04 | implemented — awaiting QA and review | Rebuilt Admin teacher overview, responsive list, sorting, selection, detail/edit drawer, creation and teaching status flows. Existing service handlers, validation and confirmation flows retained. Build and targeted lint passed; browser QA remains with Antigravity. |
| A05 | implemented — awaiting QA and review | Rebuilt Admin support staff directory with burgundy scoped presentation, KPI strip, filters, responsive table/cards, detail/edit drawer, create modal, work status, account lock and deactivation flows. Existing service, validation, handlers and permissions retained. Targeted lint/build checks run; browser QA remains with Antigravity. |
| A06 | implemented — awaiting QA and review | Rebuilt Admin roles and permissions workspace with role navigation, grouped permission catalog, role detail and description editing, read-only policy treatment, unsaved state, confirmation on role switching, loading/error/retry and result feedback. Permission catalog, RBAC semantics and backend contracts retained; only supported role description persistence is wired. |
| A07 | implemented — awaiting QA and review | Rebuilt Admin AI operations workspace with provider profiles, secure masked API key handling, provider CRUD and enable/disable controls, connection testing, timeout/daily limit settings, feature routing, usage metrics, recent errors, loading/empty/error feedback and burgundy Operations styling. Existing service contracts and backend provider configuration semantics retained. |
| A08-PRE | implemented — awaiting review | Removed the independent Support role workflow. Existing Support memberships are revoked by migration without deleting accounts; login and Admin user role assignment reject SUPPORT. Admin support requests use a simple email response and close flow. Support portal, staff management route, and role catalog entries were removed from active Admin UX. |
| A06–A12 | pending | Run sequentially after preceding reviews |
| Other roles | deferred | Do not implement until Admin approved and user selects next role |

Statuses: pending → implemented (awaiting review) → approved/integrated; blocked if meaningful implementation impossible. Only user approval counts. Each task updates one row with changed module, test results, screenshot references (if accessible), remaining limitations and next candidate. A new task must use the latest approved branch HEAD, not reset to original baseline. Do not claim tests or approvals that did not occur.
