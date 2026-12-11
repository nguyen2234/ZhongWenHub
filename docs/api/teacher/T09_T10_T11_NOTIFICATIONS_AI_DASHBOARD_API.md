# T09, T10 & T11 — Notifications, AI Analytics, Support & Dashboard API Contract

## 1. Notifications (`INotificationService` / `UserNotification`)
- `UserNotification.EventKey` (`nvarchar(200)`, nullable) with filtered unique index `idx_user_notifications_user_event_key_unique` on `(UserId, EventKey)` `WHERE [EventKey] IS NOT NULL`.
- `CreateIdempotentNotificationAsync` prevents duplicate notifications on retry for:
  - Package enrollment -> Teacher (`pkg-enroll:{enrollmentId}`)
  - Enrollment approval -> Student (`pkg-enroll-approved:{enrollmentId}`)
  - Grade publication -> Student (`grade-published:{submissionId}`)
  - AI Analytics provider failure -> Admin (`ai-analytics-error:{errorTag}:{yyyyMMddHH}`)

## 2. AI Analytics & Support (`/api/v1/teacher/analytics`, `TeacherAccess`)
- `GET /api/v1/teacher/analytics/student?studentId={guid}&from=&to=&includeAi=false` -> `StudentLearningAnalyticsDto`
- `GET /api/v1/teacher/analytics/class?classId={guid}&from=&to=&includeAi=false` -> `ClassLearningAnalyticsDto`
- Grounded on real attendance, submissions, and **published** grades (`IsResultPublished == true`) within Teacher's own classes.
- On AI provider timeout, malformed JSON, auth/rate-limit error, or unavailability:
  - `InterpretationStatus = "UNAVAILABLE"`
  - `InterpretationErrorCode = "AI_UNAVAILABLE"`
  - `InterpretationError = "AI_UNAVAILABLE"` (never exposes raw `ex.Message` or credentials)
  - Logs internally and sends idempotent Admin alert.
- Teacher Support Tickets: `POST /api/v1/support/tickets` and `GET /api/v1/support/tickets/me` (`SupportTicketsController`).

## 3. Teacher Dashboard (`GET /api/v1/teacher/dashboard`, `TeacherAccess`)
- `TeacherDashboardDto.Metrics` (`TeacherKpiMetricsDto`) includes:
  - `TotalClassesCount`, `ActiveClassesCount`, `TotalEnrolledStudents` (`ACTIVE` members), `UpcomingSessionsCount`, `ActiveAssignmentsCount`, `PendingSubmissionsCount`, `PublishedResultsCount`, `AssignmentCompletionRate`, `AverageAttendanceRate`, `PendingPackageEnrollmentsCount`, `PendingPackageApprovalsCount`, `AtRiskStudentsCount`, `UnreadSupportCount`, `UnreadNotificationsCount`, `WeeklyTeachingHours`.
- Average score charts and at-risk calculations use published grades (`Status == "GRADED" && IsResultPublished`) only.
