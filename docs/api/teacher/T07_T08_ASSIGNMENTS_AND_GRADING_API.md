# T07 & T08 — Assignments, Deadlines & Grading Publication API Contract

## 1. Assignments (`/api/v1/teacher/assignments`, `TeacherAccess`)
- `CreateAssignmentDto` / `UpdateAssignmentDto` support:
  - `ClassIds`: `Guid[]` (class-wide targets, `StudentId = null`)
  - `IndividualTargets`: `{ classId, studentId, dueDate? }[]` (individual student targets; validates teacher owns `classId` and `studentId` is `ACTIVE` in `classId`)
- SQL Server uniqueness:
  - `idx_assignment_targets_class_wide_unique` on `(AssignmentId, ClassId)` `WHERE [StudentId] IS NULL`
  - `idx_assignment_targets_individual_unique` on `(AssignmentId, ClassId, StudentId)` `WHERE [StudentId] IS NOT NULL`

## 2. Student Homework & Hard Deadlines (`/api/v1/student/homework`, `StudentAccess`)
- `GET /api/v1/student/homework?status=` -> `StudentHomeworkSummaryDto[]`
  - Deduplicates per `AssignmentId` (prefers individual target and its `DueDate` over class-wide target).
  - `BestScore` and `IsPassed` are computed **only** from submissions with `IsResultPublished == true` (otherwise `null`).
- `POST /api/v1/student/homework/{assignmentId}/start` -> `StudentAssignmentTakingDto`
  - Enforces hard deadline using `DateTime.UtcNow > effectiveTarget.DueDate`: returns `400 Bad Request` (`InvalidOperationException`) and blocks new attempts, resumes, and retakes after deadline.
- `POST /api/v1/student/homework/submissions/{submissionId}/submit` (`SubmitHomeworkDto`) -> `StudentHomeworkResultDto`
  - Enforces hard deadline (`DateTime.UtcNow > effectiveTarget.DueDate` -> `400 Bad Request`).
  - Auto-grades objective questions in DB (`Status = "GRADED"` or `"GRADING"`), with `IsResultPublished = false`.
- `GET /api/v1/student/homework/submissions/{submissionId}/result` -> `StudentHomeworkResultDto`
  - **Publication Security Gate:** Whenever `submission.IsResultPublished == false` (regardless of whether `Status` is `GRADING`, `SUBMITTED`, or auto-`GRADED`), returns `Score = 0`, `IsPassed = false`, `FeedbackNote = null`, `ShowReview = false`, `ReviewQuestions = null`.

## 3. Grading & Publication (`/api/v1/teacher/assignments`, `TeacherAccess`)
- `POST /api/v1/teacher/assignments/submissions/{submissionId}/grade` (`GradeSubmissionDto`)
- `POST /api/v1/teacher/assignments/submissions/{submissionId}/publish` -> sets `IsResultPublished = true`, `PublishedAt = DateTime.UtcNow`, and sends idempotent notification (`grade-published:{submissionId}`) to the Student.
- `GET /api/v1/teacher/assignments/grading-queue` -> `PagedResponse<TeacherGradingQueueItemDto>`
