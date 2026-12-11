# CODEX FRONTEND PROMPT — CONTENT MANAGER (`CM08`–`CM12`)

Implement the Frontend completion for `CONTENT_MANAGER` on branch `feature/content-manager-backend-v2` in `D:\ZhongWenHub\Fontend` (do NOT modify `Backend/`).

## Official Business Rules (N01–N06)
- **N01 Role Separation:** `/management/content-manager/*` is strictly for `CONTENT_MANAGER` (`requiredRole="CONTENT_MANAGER"`). Remove `'ADMIN'` from those route guards.
- **N02 Self-Publishing:** Content Manager self-publishes (`DRAFT -> PUBLISHED -> ARCHIVED`). No Admin approval or second-reviewer flow.
- **N03 Remove Version History:** Remove fake Version History / Restore Version UI (`ContentAuditHistoryPage`, `VersionDiffDrawer`, `restoreVersion`).
- **N04 Curriculum Archive & Delete:** Use `POST /api/v1/content/courses/{id}/archive` for published/referenced courses and handle `409 Conflict` (`COURSE_DELETE_BLOCKED`) on `DELETE /api/v1/content/courses/{id}`.
- **N05 Real Quality Metrics:** Replace `content-audit.service.ts` sampling and hardcoded `94.6%` in `ContentQualityMetricsPage.tsx` with `GET /api/v1/content/quality-metrics` (note: invalid `hskLevel`/`contentType`/`status`/`from > to` returns `400 BadRequest`).
- **N06 Excel Import/Export:** Integrate `/api/v1/content/excel/{module}/template`, `preview`, `confirm` (send same `duplicateStrategy` as preview or omit it; strategy mismatch returns `400 BadRequest`), and `export` (supports `hskLevel`, `status`, `search`, `from`, `to`, `contentType`, `selectedIds`; `moderation` exports all 6 content types). Only show Excel UI on supported modules (`vocabularies`, `grammar`, `question-bank`, `lessons`, `curriculum`, `exams`, `moderation`, `quality-metrics`).

## Required Fixes
1. Fix `AdminLessonEditorPage.tsx` (`398, 408`) and `GrammarTab.tsx` (`155`) so `CONTENT_MANAGER` navigates to `/management/content-manager/grammar` and `/management/content-manager/question-bank` instead of `/management/admin/*`.
2. Preserve `#681C35` burgundy design system, handle loading/empty/error/success states, and verify `bun run lint`, `bun run build`, `bun test src/tests`, and responsive viewports (`375px`, `768px`, `1440px`).
3. Read [CONTENT_MANAGER_API_CONTRACT.md](file:///d:/ZhongWenHub/docs/api/content-manager/CONTENT_MANAGER_API_CONTRACT.md), [EXCEL_IMPORT_EXPORT_API.md](file:///d:/ZhongWenHub/docs/api/content-manager/EXCEL_IMPORT_EXPORT_API.md), [QUALITY_METRICS_API.md](file:///d:/ZhongWenHub/docs/api/content-manager/QUALITY_METRICS_API.md), and [FRONTEND_HANDOVER.md](file:///d:/ZhongWenHub/docs/implementation/content-manager/FRONTEND_HANDOVER.md).
