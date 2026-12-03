# T03 — Teaching Packages & Enrollment API Contract

## 1. Overview
- **Scope:** Teacher Package CRUD, Admin Package Approval Workflow, Student Enrollment, Teacher Enrollment Approval, and Automatic Schedule Locking.
- **Base Routes:**
  - `/api/v1/teacher/packages` (`TeacherPackagesController`, `PolicyConstants.TeacherAccess`)
  - `/api/v1/teaching-packages` (`StudentTeachingPackagesController`, `[Authorize]` / `[AllowAnonymous]` for published catalog)
  - `/api/v1/admin/operations/teaching-packages` (`AdminOperationsController`, Admin only)
- **SQL Dependencies:** Migration `20261203013952_T03ToT11TeacherBackendV2` (`SubmittedForApprovalAt`, `ReviewedByAdminId`, `ReviewedAt`, `RejectionReason`, and `idx_pkg_enrollments_active_unique`).

## 2. Package Lifecycle & Status Transitions
`DRAFT` -> `PENDING_APPROVAL` (Teacher `submit-approval`) -> `APPROVED` / `REJECTED` (Admin) -> `PUBLISHED` (Teacher `publish`, requires `APPROVED`) -> `ARCHIVED`.
- Editing significant fields (`Title`, `Description`, `HskLevelId`, `CourseId`, `FeeVnd`, `TotalSessions`, `ScheduleSummary`, `LinkedClassId`, `AssignmentTemplates`) on an `APPROVED` or `PUBLISHED` package resets `Status` to `DRAFT` (requires Admin re-approval).
- Packages with `APPROVED` enrollments cannot change `FeeVnd`, `TotalSessions`, `ScheduleSummary`, `LinkedClassId`, or `CourseId`.

## 3. Teacher Endpoints (`/api/v1/teacher/packages`)
- `GET /api/v1/teacher/packages` -> `TeachingPackageDto[]`
- `GET /api/v1/teacher/packages/{packageId}` -> `TeachingPackageDto`
- `POST /api/v1/teacher/packages` (`CreateTeachingPackageDto`) -> `201 Created` (`TeachingPackageDto`, `Status = "DRAFT"`)
- `PUT /api/v1/teacher/packages/{packageId}` (`UpdateTeachingPackageDto`) -> `200 OK` (`TeachingPackageDto`)
- `POST /api/v1/teacher/packages/{packageId}/submit-approval` -> `200 OK` (`Status = "PENDING_APPROVAL"`)
- `POST /api/v1/teacher/packages/{packageId}/publish` -> `200 OK` (`Status = "PUBLISHED"`). Returns error if `Status != "APPROVED"`.
- `POST /api/v1/teacher/packages/{packageId}/archive` -> `200 OK` (`Status = "ARCHIVED"`)
- `POST /api/v1/teacher/packages/{packageId}/apply/{classId}` (`ApplyTeachingPackageDto`) -> `200 OK` (`ApplyTeachingPackageResultDto`)
- `GET /api/v1/teacher/packages/enrollments` -> `TeachingPackageEnrollmentDto[]`
- `POST /api/v1/teacher/packages/enrollments/{enrollmentId}/approve` (`ReviewPackageEnrollmentDto`) -> `200 OK` (`TeachingPackageEnrollmentDto`)
  - Atomic transaction: enforces class ownership, no class-switching (`TargetClassId`), capacity check, creates/reactivates `TeachingClassMember` (`ACTIVE`), and generates/locks official class schedule (`IsScheduleConfirmed = true`). Idempotent on retry.
- `POST /api/v1/teacher/packages/enrollments/{enrollmentId}/reject` (`ReviewPackageEnrollmentDto`) -> `200 OK`

## 4. Admin Endpoints (`/api/v1/admin/operations/teaching-packages`)
- `GET /api/v1/admin/operations/teaching-packages` -> `AdminTeachingPackageOversightDto[]`
- `POST /api/v1/admin/operations/teaching-packages/{packageId}/approve` -> `200 OK` (`AdminTeachingPackageOversightDto`, `Status = "APPROVED"`, records `ReviewedByAdminId`, `ReviewedAt`)
- `POST /api/v1/admin/operations/teaching-packages/{packageId}/reject` (`{ "reason": "..." }`) -> `200 OK` (`Status = "REJECTED"`, requires non-empty `reason`)
- `PATCH /api/v1/admin/operations/teaching-packages/{packageId}/status` (`UpdateAdminTeachingPackageStatusDto`) -> `200 OK`

## 5. Student Endpoints (`/api/v1/teaching-packages`)
- `GET /api/v1/teaching-packages` (`AllowAnonymous`) -> `TeachingPackageDto[]` (`PUBLISHED` only)
- `GET /api/v1/teaching-packages/{packageId}` (`AllowAnonymous`) -> `TeachingPackageDto` (`PUBLISHED` only)
- `POST /api/v1/teaching-packages/{packageId}/enroll` (`EnrollPackageRequestDto`) -> `200 OK` (`TeachingPackageEnrollmentDto`, `Status = "PENDING"`). Sends idempotent notification to Teacher (`pkg-enroll:{enrollmentId}`).
- `GET /api/v1/teaching-packages/my-enrollments` -> `TeachingPackageEnrollmentDto[]`

## 6. Errors & Edge Cases
- `401 Unauthorized` / `403 Forbidden`: cross-teacher package/enrollment access, Teacher calling Admin endpoints, anonymous mutation.
- `400 Bad Request` / `409 Conflict`: publishing without `APPROVED`, empty rejection reason, capacity exceeded, duplicate active enrollment, closed/missing target class, class-switching attempt.
