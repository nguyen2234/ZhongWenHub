# FRONTEND HANDOVER — CONTENT MANAGER (`CM08`–`CM12`)

## 1. Bug Traceability (FE Actions Required)
- **CM-BUG-01 (`CM08`):** Update `Fontend/src/app/router/management.routes.tsx` lines 347–445 so `/management/content-manager/*` `ManagementRouteGuard` requires `requiredRole="CONTENT_MANAGER"` (remove `'ADMIN'`).
- **CM-BUG-02 (`CM08`):** Update `ContentModerationPage` / lesson & exam publish UI to allow `CONTENT_MANAGER` to self-publish directly from `DRAFT` (no Admin/second-reviewer prompt).
- **CM-BUG-05 (`CM08`):** Fix `AdminLessonEditorPage.tsx` (lines 398, 408) and `GrammarTab.tsx` (line 155) to navigate to `/management/content-manager/grammar` and `/management/content-manager/question-bank` when `isContentManager` is true (never `/management/admin/*`).
- **CM-BUG-03 (`CM10`):** Remove fake `ContentAuditHistoryPage` / `VersionDiffDrawer` / `restoreVersion` client-side version history UI and routes (`/management/content-manager/audit-history`).
- **CM-BUG-06 & CM-BUG-07 (`CM10`):** Remove hardcoded `94.6%` in `ContentQualityMetricsPage.tsx` and remove `pageSize=100` sampling in `content-audit.service.ts`; integrate `GET /api/v1/content/quality-metrics`.
- **CM-BUG-04 (`CM09`):** Wire curriculum Archive button to `POST /api/v1/content/courses/{id}/archive` and display `409 Conflict` (`COURSE_DELETE_BLOCKED`) message when hard-deleting a published or referenced course.
- **CM-BUG-08 (`CM10`, `CM12`):** Clean up `exhaustive-deps` and `set-state-in-effect` warnings in `management/content-manager/`.

## 2. Excel UI Integration (`CM11`)
- Build shared `ExcelImportExportModal` / toolbar using `/api/v1/content/excel/{module}/*`:
  - Import supported on: `vocabularies`, `grammar`, `question-bank`, `lessons`.
  - Export supported on: `vocabularies`, `grammar`, `question-bank`, `lessons`, `curriculum`, `exams`, `moderation`, `quality-metrics`.
  - Do NOT add Excel buttons to Dashboard or Video Management.
