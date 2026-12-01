# Frontend rebuild roadmap — Admin first

Baseline: `ab71f9f65aba59236e2a497e37b8c495be9dc0bb` (original reference only; future tasks use latest approved HEAD of `redesign/vibe-coding`).
Inventory source: Fontend/src/app/router/{management,student,auth}.routes.tsx at baseline, plus admin module tree. This is a route-level inventory, not a full functional audit.

## Execution
One task = one approved feature ID. Start A00, then A01 and subsequent IDs in order. Never implement a whole role in one task. Read only relevant row, DESIGN_SYSTEM.md, REBUILD_PROGRESS.md, Evondev skill and needed references, then relevant source/dependencies. Review each feature; integrate approved changes into the development branch before next task. After role integration review, ask user which role next (proposed Content Manager, Teacher, Support, Student, shared Auth; order not binding).
Old FE is reference for information architecture, routes, functionality and behavior, not visual source to restyle. Replace presentation with newly designed layouts/components/styles, retaining real API/service/hooks/state/types/handlers/guards. Delete obsolete UI only after checking all consumers. No global reset, no backend/database/API changes. Scope new design tokens/styles to rebuilt surfaces to avoid regressions in other roles. No mock business data in production. No secrets or DB writes to Dev; follow AGENTS.md.

## Admin (first)
All paths below relative to /management/admin. Base module M = Fontend/src/management/admin/. S = Fontend/src/management/shared/. Each row is one task; if too large, split and record sub-IDs before implementation, never expand scope silently.

| ID | Scope / routes | Starting files or modules | Dependency | Acceptance / verification |
|---|---|---|---|---|
| A00 | New Admin foundation + shell, all admin routes shell only | Fontend/src/layouts/ManagementLayout.tsx, S/components, S/config, existing design-system and global style entry points | none | New Admin-only brand tokens, primitives as needed, sidebar/header/mobile nav, role switch/session/guards intact; other roles keep existing look; keyboard/mobile/desktop checks. Record chosen design in DESIGN_SYSTEM.md. |
| A01 | Dashboard /dashboard | M/pages/AdminDashboardPage.tsx, M/components, M/services/admin-dashboard.service.ts | A00 | New information hierarchy, metrics/chart/date filters/activity/support states; preserve real API and interactions. |
| A02 | User list /users | M/users/pages/AdminUsersPage.tsx, M/users/components, M/users/services | A00 | New list/table/filter/pagination/create UI; preserve existing search, actions, permissions, loading/error/empty states. |
| A03 | User detail/edit /users/:id, /users/:id/edit | M/users/pages/AdminUserDetailPage.tsx, AdminUserEditPage.tsx and relevant components/services | A02 | New detail/edit and existing account actions including wallet/subscription/password if present; validation, confirmations and API intact. |
| A04 | Teachers /teachers | M/teachers | A00 | New directory, filters, detail drawer and existing create/status actions; verify permissions and state handling. |
| A05 | Support staff /support-staff | M/support-staff | A00 | New directory, detail and existing create/status actions; preserve real workflows. |
| A06 | Roles /roles | M/roles | A00 | New permission management UI; preserve exact RBAC semantics, unsaved changes and save behavior; test unauthorized access. |
| A07 | AI /ai-management (+ /ai redirect) | M/pages/AdminOperationsPage.tsx, M/pages/operations/AdminAIManagementView.tsx, M/services/admin-operations.service.ts | A00 | New AI controls/status UI; preserve existing settings and validation. |
| A08 | Support requests /support-requests | M/pages/operations/AdminSupportRequestsView.tsx and operations wrapper/service | A07 (shared wrapper only) | New support list/detail/actions; verify existing workflow and states. |
| A09 | System settings /settings (+ /system redirect) | M/pages/operations/AdminSystemSettingsView.tsx and wrapper/service | A07 | New settings forms, validation, save/error states; no changes to backend configuration semantics. |
| A10 | VIP plans /vip-plans | M/pages/operations/AdminVipPlansView.tsx and wrapper/service | A07 | New plan management UI, preserve existing create/edit/status actions where present. |
| A11 | Teaching packages /teaching-packages | M/pages/operations/AdminTeachingPackagesView.tsx and wrapper/service | A07 | New package management UI; preserve current CRUD/validation. |
| A12 | Admin integration review | admin routes + shell + relevant shared components/tests | A00–A11 approved | Verify all 12 primary routes, redirects, unauthorized access, responsive and cross-role regressions; remove only proven unused Admin visual files; build/lint/tests; report E2E limitations. |

Admin legacy content routes (hsk-repository, curriculum, curriculum/lessons/:lessonId/edit, grammar, exercises, exams, videos, moderation) are guarded redirects into Content Manager; do not rebuild these destination pages during Admin. Keep redirect and permission semantics. Admin can access other management workspaces by existing guards, but they remain separate phases.

## Subsequent role inventory (deferred, not authorized to implement yet)
Each group is an initial feature candidate; split complex workflows before coding; confirm order at A12 review. Prefix paths as in router. Preserve existing guards and dynamic routes.

| ID | Role | Relative route scope |
|---|---|---|
| C00–C11 | CONTENT_MANAGER | shell/dashboard; hsk-repository; curriculum; curriculum/lessons/:lessonId/edit; grammar; question-bank; exams; videos; moderation; issues; audit-history + quality-metrics; integration review |
| T00–T10 | TEACHER | shell/dashboard; calendar; classes + classes/:classId; students + students/:studentId; lessons; assignments; grading; packages; ai-analytics; support + settings; integration review |
| P00–P08 | SUPPORT | shell/dashboard; tickets + my-tickets + escalations; inbox; users; knowledge-base; templates; analytics; notifications + settings; integration review |
| S00–S14 | STUDENT | shell/dashboard; learning-path; lesson + lesson/:lessonId + focus variants; vocabulary; grammar; practice; mock-exams; games; videos + videos/:videoId; classes + packages; homework + detail/run/result; AI routes (split tutor/live/conversation, grading/analytics, learning/exercises/diagnostic); learning-results/progress/leaderboard/achievements; subscription/support/profile/settings (split); integration review |
| F01 | Shared auth | /login, /register, /forgot-password, /reset-password, /onboarding; split into features before implementation |
| G01 | Global | cross-role integration, route coverage, design consistency, legacy UI cleanup, final verification |

Student /design-system is an existing showcase route, account for it in foundation/integration rather than inventing a learning feature. Future task IDs above are reserved ranges; refine to individual rows with dependencies and acceptance before that role. Do not read all future modules now.

## Common acceptance for every feature
New UI, not a cosmetic CSS patch; responsive, accessible, real existing data/handlers preserved; Codex performs lightweight implementation checks (targeted type/build checks if feasible), reports actual results and limitations, and hands off on a separate feature branch when authorized. Antigravity performs full local build/lint/test, browser and responsive verification, screenshots, actual API/RBAC flows, cross-role regressions, and small QA fixes; E2E only against isolated test DB per AGENTS.md. User approves before integration. Avoid duplicating full QA in Cloud. Update progress as implemented (not approved); stop for review. No automatic commit/push/merge by Codex.
