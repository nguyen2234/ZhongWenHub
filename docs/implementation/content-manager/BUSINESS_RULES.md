# CONTENT MANAGER — OFFICIAL BUSINESS RULES (N01–N06)

1. **N01 — Role Separation:**
   - `PolicyConstants.ContentManagementAccess` is strictly `RoleConstants.ContentManager` (`CONTENT_MANAGER`).
   - `ADMIN` is NOT granted Content Manager permissions and does not approve learning content publication.
   - `TEACHER` and `STUDENT` cannot call Content Manager mutation APIs; read-only integration endpoints remain intact.
2. **N02 — Self Publishing:**
   - Content Manager can self-publish content directly (`DRAFT` -> `PUBLISHED` -> `ARCHIVED`, while keeping `PENDING_REVIEW` legacy compatible).
   - Remove author != reviewer (`UpdatedByUserId == reviewerUserId`) self-review block for Content Manager self-publishing in `ContentService` and `ExamService`.
   - Validation / release-readiness rules (required fields, valid answers, etc.) still apply before `PUBLISHED`.
   - Teacher Teaching Package Admin approval (`T03`) remains untouched.
3. **N03 — Remove Version History:**
   - Do not build or maintain Content Manager Version History / Restore Version.
   - Preserve Teacher/Student curriculum snapshot & version mechanisms (`TeachingClass.CurriculumSnapshotJson`, `CurriculumVersion`, `TeacherCurriculum.Version`).
4. **N04 — Curriculum Deletion & Archive:**
   - Hard-delete (`DELETE /api/v1/content/courses/{id}`) is allowed ONLY when `Status == "DRAFT"`, never published (`Lessons` not `PUBLISHED`), not used by any `TeachingClass`, `TeachingPackage`, `TeacherCurriculum`, and no `StudentLessonProgresses` exist.
   - Otherwise, reject hard delete (`400`/`409`) and require `ARCHIVE` (`Status = "ARCHIVED"`), preserving all class/teacher/student data.
5. **N05 — Real Quality Metrics:**
   - All metrics aggregated directly from DB/EF Core. No mock data, no hardcoded `94.6%`, no `pageSize=100` sampling.
   - Clear numerator/denominator and status when total items == 0.
6. **N06 — Excel Import/Export:**
   - `.xlsx` via `ClosedXML 0.105.1`.
   - Import: Vocabulary, Grammar, Question Bank, Structured Lesson metadata/links. Default `DRAFT` on new items.
   - Export: Vocabulary, Curriculum, Lessons, Grammar, Question Bank, Exams, Moderation/Audit, Quality Metrics.
   - Security: `.xlsx` signature check, size/row/col limits, formula-injection sanitization, preview + short-lived confirmation token, `SKIP` (default) / `UPDATE` duplicate strategy, atomic transaction.
