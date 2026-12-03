# CONTENT MANAGER API CONTRACT

- **Required Role:** `CONTENT_MANAGER` (`PolicyConstants.ContentManagementAccess`) — strictly separated from `ADMIN`, `TEACHER`, `STUDENT` (`401` anonymous, `403` wrong role).
- **Publishing Lifecycle (N02):** `DRAFT` -> `PUBLISHED` -> `ARCHIVED` (legacy `PENDING_REVIEW` still supported). Self-publishing allowed for `CONTENT_MANAGER` without Admin/second-reviewer approval.

## Core Endpoints
1. **Curriculum (`/api/v1/content/courses`):**
   - `GET /api/v1/content/courses?hskLevel=&status=` -> `CourseDto[]`
   - `GET /api/v1/content/courses/{id}` -> `CourseDto`
   - `POST /api/v1/content/courses` (`CreateCourseDto`) -> `201 Created`
   - `PUT /api/v1/content/courses/{id}` (`UpdateCourseDto`) -> `200 OK`
   - `POST /api/v1/content/courses/{id}/archive` -> `200 OK` (`Status = "ARCHIVED"`, preserves classes, teacher copies, and student progress)
   - `DELETE /api/v1/content/courses/{id}` -> `204 No Content` (ONLY if `DRAFT`, no `PUBLISHED` lessons, and not referenced by `TeachingClass`, `TeachingPackage`, `TeacherCurriculum`, or `StudentLessonProgress`; otherwise `409 Conflict` with `code: "COURSE_DELETE_BLOCKED"`)
2. **Lessons (`/api/v1/content/lessons`):**
   - `PUT /api/v1/content/lessons/{id}/status` (`UpdateContentStatusDto`) and `PUT /api/v1/content/lessons/{id}/review` (`ReviewContentDto`) -> allows direct `DRAFT` -> `PUBLISHED` by the same Content Manager when `EvaluateLessonReleaseReadiness` passes.
   - `DELETE /api/v1/content/lessons/{id}` -> blocks hard delete if `StudentLessonProgresses` exist (`400 Bad Request`).
3. **Exams (`/api/v1/exams`):**
   - `POST/PUT/DELETE` protected by `ContentManagementAccess`. Self-publish allowed when `questionCount > 0`.
4. **Quality Metrics (`/api/v1/content/quality-metrics`):**
   - See [QUALITY_METRICS_API.md](file:///d:/ZhongWenHub/docs/api/content-manager/QUALITY_METRICS_API.md).
5. **Excel Import/Export (`/api/v1/content/excel`):**
   - See [EXCEL_IMPORT_EXPORT_API.md](file:///d:/ZhongWenHub/docs/api/content-manager/EXCEL_IMPORT_EXPORT_API.md).
6. **Deprecated / Not Implemented (N03):**
   - No Content Manager Version History or Restore Version endpoints exist. Frontend `ContentAuditHistoryPage` & `restoreVersion` must be removed/retired in `CM10`.
