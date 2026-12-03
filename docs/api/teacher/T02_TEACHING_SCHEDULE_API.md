# T02 — Teacher Teaching Schedule API Contract

## 1. Overview
- **Scope:** Teacher & Student Teaching Schedule, Official Schedule Confirmation/Generation, Immutability Enforcement, and Attendance Relationship.
- **Base Routes:**
  - `/api/v1/teacher/classes/{classId}/schedules` (`TeacherClassesController`)
  - `/api/v1/teacher/calendar` (`TeacherCalendarController`)
  - `/api/v1/student/calendar` (`TeacherCalendarController`)
- **Authentication:** Bearer JWT (`[Authorize]`).
- **Authorization:**
  - Teacher endpoints: `PolicyConstants.TeacherAccess` (Teacher owns the class, or Admin).
  - Student endpoints: Authenticated student (`ACTIVE` member of the class).

---

## 2. Endpoints

### 2.1 Get Class Weekly Schedule Templates
- **Method & URL:** `GET /api/v1/teacher/classes/{classId}/schedules`
- **Authorization:** `TeacherAccess` (Owner or Admin)
- **Response (`200 OK`):** `ClassScheduleDto[]`

### 2.2 Update Class Weekly Schedule Templates (Initial Setup Only)
- **Method & URL:** `PUT /api/v1/teacher/classes/{classId}/schedules`
- **Authorization:** `TeacherAccess` (Owner or Admin)
- **Request Body:** `ClassScheduleDto[]`
```json
[
  {
    "dayOfWeek": "MONDAY",
    "startTime": "19:00",
    "endTime": "20:30",
    "timezone": "Asia/Ho_Chi_Minh",
    "locationType": "ONLINE",
    "meetingUrl": "https://meet.example.com/hsk1"
  }
]
```
- **Response (`200 OK`):** `ClassScheduleDto[]`
- **Errors:**
  - `400 Bad Request`: Invalid time range or day of week.
  - `403 Forbidden`: Teacher does not own the class.
  - `404 Not Found`: Class not found.
  - `409 Conflict`: Official schedule has already been confirmed (`IsScheduleConfirmed == true`).

### 2.3 Confirm & Generate Official Teaching Schedule
- **Method & URL:** `POST /api/v1/teacher/classes/{classId}/schedules/confirm`
- **Authorization:** `TeacherAccess` (Owner or Admin)
- **Behavior:**
  - Generates dated `TeachingClassSchedule` sessions (`SessionDate != null`, `Status = "SCHEDULED"`) from the class's weekly templates within `[StartDate, EndDate]`.
  - Sets `IsScheduleConfirmed = true` and `ScheduleConfirmedAt = DateTime.UtcNow`.
  - Idempotent: calling again when already confirmed returns the existing dated sessions without creating duplicates.
- **Response (`200 OK`):** `ClassScheduleDto[]` (all dated sessions ordered by `SessionDate`, `StartTime`).
- **Errors:**
  - `400 Bad Request`: Missing/invalid `EndDate` or no initial weekly templates configured.
  - `403 Forbidden`: Teacher does not own the class.
  - `404 Not Found`: Class not found.

### 2.4 Get Teacher Calendar
- **Method & URL:** `GET /api/v1/teacher/calendar?from={date}&to={date}&classId={guid}&status={status}`
- **Authorization:** `TeacherAccess` (returns only classes owned by the current teacher, unless Admin).
- **Response (`200 OK`):** `CalendarSessionItemDto[]`

### 2.5 Get Student Calendar
- **Method & URL:** `GET /api/v1/student/calendar?from={date}&to={date}`
- **Authorization:** `PolicyConstants.StudentAccess` (returns only `ACTIVE` enrolled classes, non-archived).
- **Response (`200 OK`):** `CalendarSessionItemDto[]`

### 2.6 Calendar Read-Only Policy
- Teaching Calendar (`TeacherCalendarController`) is strictly read-only (`GET /api/v1/teacher/calendar` and `GET /api/v1/student/calendar`).
- There are no calendar session create, reschedule, cancel, or delete endpoints. Both Teacher and Student calendars read from the same official `TeachingClassSchedule` source.

---

## 3. Business Rules & Breaking Changes
- **Official Schedule & Enrollment Immutability (`409 Conflict`):** Once `IsScheduleConfirmed == true` or the class has active official enrollment (`TeachingClassMembers` with `Status == "ACTIVE"`), `PUT /classes/{classId}/schedules` and `PUT /classes/{classId}` (with `Schedules` or changed `StartDate`/`EndDate`) throw `ScheduleConflictException` and return **HTTP 409 Conflict** (`ApiProblemDetailsDto`). Non-schedule business validation errors continue to return **HTTP 400 Bad Request**, and unexpected server errors return **HTTP 500 Internal Server Error**.
- **Concurrency & Idempotency:** `TeachingClass` uses an optimistic concurrency token (`RowVersion`). Schedule/duration mutation paths (`GenerateOfficialScheduleAsync`, `UpdateClassSchedulesAsync`, `UpdateClassAsync`) touch `TeachingClass.UpdatedAt` inside a relational transaction (`BeginTransactionAsync`) and map only `DbUpdateConcurrencyException` or recognized unique constraint violations (`23505` / `UNIQUE constraint failed`) to `ScheduleConflictException` (`409 Conflict`). `POST /classes/{classId}/schedules/confirm` is also protected by the unique filtered index `idx_teaching_class_schedules_class_date_start_unique` on `(ClassId, SessionDate, StartTime)` (`WHERE [SessionDate] IS NOT NULL`) and is idempotent.
- **Known Issue `TEACHER-SCHEDULE-001`:** Resolved by explicitly calling `_dbContext.TeachingClassSchedules.Add(...)` instead of `classEntity.Schedules.Add(...)` on a tracked `TeachingClass`. Original test `UpdateClassSchedulesAsync_LeavesAttendanceWhenReplacingItsSchedule` passes without modification.
- **Attendance Relationship:** `TeachingClassSchedule` -> `TeachingClass` uses `DeleteBehavior.Restrict` (changed from `Cascade`) to preserve schedule and attendance history. Archiving a class (`IsArchived = true`) preserves all schedules and attendance records.

## 4. SQL Migration Status & Backfill Policy
- **Migration:** `20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete`
- **Scripts:**
  - `Backend/src/Data/Persistence/Migrations/Scripts/T02_LegacyDuplicatePreflight.sql` (read-only diagnostic; run before deployment to detect duplicate dated sessions and linked attendance counts)
  - `Backend/src/Data/Persistence/Migrations/Scripts/20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete.up.sql` (includes fail-fast `THROW 50001` if duplicates exist, `RowVersion`, `IsScheduleConfirmed`, `ScheduleConfirmedAt`, backfill, unique filtered index, and `Restrict` FK)
  - `Backend/src/Data/Persistence/Migrations/Scripts/20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete.down.sql`
  - `Backend/src/Data/Persistence/Migrations/Scripts/AllMigrations.idempotent.sql`
- **Existing Data Backfill:** Classes that already have dated sessions (`SessionDate IS NOT NULL`), attendance records, or `IsArchived = 1` are backfilled to `IsScheduleConfirmed = 1` with `ScheduleConfirmedAt = COALESCE(ArchivedAt, GETUTCDATE())` (migration lock timestamp). Classes with only weekly templates (`SessionDate IS NULL`) and no attendance remain `IsScheduleConfirmed = 0`.
- **Status:** Generated, **not applied** to Dev/Production SQL Server. Relational SQL Server integration tests (`TeacherScheduleT02RelationalTests`) use `SqlServerFactAttribute` and are reported as **SKIPPED** when `ZHONGWENHUB_TEST_SQLSERVER_CS` is not configured.
