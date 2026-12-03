# T04 & T05 — Student Management & Attendance API Contract

## 1. Student Management (`/api/v1/teacher/students`, `TeacherAccess`)
- `GET /api/v1/teacher/students?search=&classId=&status=&performanceTier=&sortField=&sortDirection=&page=1&pageSize=15`
  - Returns `PagedResponse<TeacherStudentListItemDto>` (includes `StudentId`, `FullName`, `Email`, `Classes[]`, `JoinedAt`, `AssignedCount`, `CompletedCount`, `AverageScore` from published grades, `AttendanceRate`, `WeakFocusHint`).
- `GET /api/v1/teacher/students/{studentId}`
  - Returns `TeacherStudentDetailDto` (includes `Email`, class badges with `MemberStatus`, assignments, attendances, and teacher's own private `Notes`).
- `POST /api/v1/teacher/students/{studentId}/notes` (`CreateTeacherStudentNoteDto`: `{ classId?, category, note }`)
  - Validates non-empty `note`. If `classId` is provided, verifies Teacher owns `classId` AND `studentId` is a member of that exact `classId` (blocks forged `ClassId`).
  - Notes are private to the creating teacher and never exposed via Student APIs.
- `POST /api/v1/teacher/students/{studentId}/classes/{classId}/suspend` (`SuspendClassMemberDto`: `{ "reason": "..." }`)
  - Requires non-whitespace `reason` (max 1000 chars), Teacher ownership of `classId`, and existing membership.
  - Updates only `(classId, studentId)` membership `Status = "SUSPENDED"`, `SuspensionReason`, `SuspendedByTeacherId`, `SuspendedAt`. Does NOT suspend global `ApplicationUser`, delete membership, or affect other classes/history.
- `POST /api/v1/teacher/students/{studentId}/classes/{classId}/restore`
  - Restores `SUSPENDED` or `PAUSED` membership in `classId` to `ACTIVE`.
- **Errors:** `400` (empty reason/note), `403` (cross-teacher or forged `ClassId`), `404` (class/student membership not found), `409` (invalid restore state).

## 2. Attendance (`/api/v1/teacher/classes/{classId}/attendance`, `TeacherAccess`)
- `GET /api/v1/teacher/classes/{classId}/attendance?date={yyyy-MM-dd}` -> `ClassAttendanceRecordDto[]`
- `POST /api/v1/teacher/classes/{classId}/attendance` (`RecordClassAttendanceDto`: `{ attendanceDate, scheduleId?, records: [{ studentId, status, notes? }] }`)
  - Validations:
    - Teacher owns `classId`.
    - Every `studentId` in `records` must be an `ACTIVE` member of `classId`.
    - If `scheduleId` is provided: must exist, belong to `classId`, be an actual dated session (`SessionDate != null`, not a weekly template), and `SessionDate.Date == attendanceDate.Date`.
    - If `scheduleId` is omitted: auto-links if exactly 1 dated session exists on `attendanceDate`; rejects (`400`) if multiple sessions exist on that date or if `IsScheduleConfirmed == true` with 0 sessions on that date.
  - Supports multiple sessions on the same date without overwriting via filtered unique index `idx_teaching_class_attendances_class_student_schedule_unique` (`WHERE [ScheduleId] IS NOT NULL`) while preserving legacy `ScheduleId = null` records (`idx_teaching_class_attendances_class_student_date_legacy_unique`).
- `GET /api/v1/teacher/classes/{classId}/attendance/summary` -> `ClassAttendanceSummaryDto`
