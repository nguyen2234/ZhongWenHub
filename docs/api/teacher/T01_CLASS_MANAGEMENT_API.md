# T01 Teacher Class Management API

This contract reflects `TeacherClassesController`, its DTOs and `TeacherClassService` in the current backend.

## Common behavior

- Base path: `/api/v1/teacher`.
- Send `Authorization: Bearer <access-token>` on every route. Routes listed below require the `TeacherAccess` policy. Student enrollment routes are included only as related read APIs; they require the authenticated student role.
- A teacher can list, read, update, manage members, update schedules and archive only their own classes. The API derives `TeacherId` from the authenticated principal; clients must not send it.
- JSON uses camelCase. Dates are ISO 8601. IDs are GUIDs.
- Problem responses use the application's `ApiProblemDetailsDto` shape: `status`, `title`, `detail` (and optional `errors`). Validation/business-rule errors are HTTP 400; unauthenticated is 401; unauthorized ownership is 403; missing resources are 404.

## Teacher routes

| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/classes` | Query `search`, `hskLevelId`, `status`, `locationType`, `page` (default 1), `pageSize` (default 10), `sortField` (default `startDate`), `sortDirection` (default `desc`) | 200 `PagedResponse<ClassSummaryDto>` |
| GET | `/classes/stats` | None | 200 `TeacherClassStatsDto` |
| GET | `/classes/{classId}` | GUID route parameter | 200 `ClassDetailDto`; 404 missing |
| POST | `/classes` | `CreateTeachingClassDto` | 201 `TeachingClassDto`; 400 invalid |
| PUT | `/classes/{classId}` | `UpdateTeachingClassDto` | 200 `TeachingClassDto`; 400 invalid; 404 missing |
| DELETE | `/classes/{classId}` | None | 200 archive result; 400 archive not eligible; 404 missing |
| POST | `/classes/{classId}/archive` | None | 200 archive result; 400 archive not eligible; 404 missing |
| GET | `/classes/{classId}/members` | Query `search`, `statusFilter` | 200 `IReadOnlyList<ClassMemberViewDto>` |
| POST | `/classes/{classId}/members` | `AddClassMemberDto` | 201 `ClassMemberViewDto`; 400 invalid/capacity; 404 missing |
| DELETE | `/classes/{classId}/members/{studentId}` | None | 200 removal result; 404 missing |
| GET | `/classes/{classId}/schedules` | None | 200 `IReadOnlyList<ClassScheduleDto>` |
| PUT | `/classes/{classId}/schedules` | JSON array of `ClassScheduleDto` | 200 `IReadOnlyList<ClassScheduleDto>`; 400 invalid; 409 conflict (official schedule confirmed or class has active enrollment) |
| GET | `/classes/{classId}/curriculum` | None | 200 `ClassCurriculumDto`; 404 missing |
| PUT | `/classes/{classId}/curriculum` | Curriculum request DTO | 200 result; 404 missing |
| GET | `/classes/{classId}/performance` | None | 200 `ClassPerformanceDto`; 404 missing |
| GET | `/dashboard` | Dashboard filters | 200 `TeacherDashboardDto` |

The legacy `PUT /classes/{classId}/schedules` route remains present in the backend. This contract does not define it as an official calendar-session editing workflow.

## DTO fields

### CreateTeachingClassDto

| Field | Type | Rules |
|---|---|---|
| `name` | string | Required, max 200 |
| `code` | string | Required, max 50; unique in service |
| `description` | string | Optional, max 2000 |
| `hskLevelId` | string | Required, max 50 |
| `courseId` | GUID or null | Optional |
| `capacity` | integer | 1–500; default 30 |
| `startDate` | ISO datetime | Required |
| `endDate` | ISO datetime or null | Optional; cannot precede `startDate` |
| `locationType` | string | `ONLINE`, `OFFLINE`, or `HYBRID` |
| `meetingUrl` | string or null | Max 500 |
| `roomLocation` | string or null | Max 200 |
| `schedules` | array of `ClassScheduleDto` | Optional; each interval validated and overlapping intervals rejected |

### UpdateTeachingClassDto

Has the create fields except `code`. Includes optional `status`, one of `DRAFT`, `UPCOMING`, `ACTIVE`, `COMPLETED`, `ARCHIVED`. Capacity cannot be lower than current `ACTIVE` enrollment. The service also validates course date ordering.

### TeachingClassDto response

`id`, `teacherId`, `teacherName`, `name`, `code`, `description`, `hskLevelId`, `courseId`, `courseName`, `status`, `capacity`, `startDate`, `endDate`, `locationType`, `meetingUrl`, `roomLocation`, `createdAt`, `updatedAt`.

### ClassScheduleDto

`id` (response), `dayOfWeek`, `startTime`, `endTime`, `timezone`, `locationType`, `meetingUrl`, `roomLocation`. Request values use a weekday name such as `MONDAY` and local `HH:mm` strings; start must be before end.

### Other response DTOs

- `ClassSummaryDto`: class identity/name/code, HSK/course, status, capacity, derived enrollment count, dates, location and schedule summary.
- `ClassDetailDto`: `classInfo` (`TeachingClassDto`), HSK/course labels, derived enrollment and attendance metrics, schedules and member status summary.
- `ClassMemberViewDto`: member/student identifiers and display details, membership status and enrollment information.
- List responses include the declared DTO collection or the application's paged response wrapper as listed above.

## JSON examples

Create request:

```json
{
  "name": "HSK 3 K24",
  "code": "HSK3-K24",
  "description": "Lớp giao tiếp HSK 3",
  "hskLevelId": "level-hsk-3",
  "courseId": null,
  "capacity": 25,
  "startDate": "2026-12-10T00:00:00Z",
  "endDate": "2027-02-10T00:00:00Z",
  "locationType": "ONLINE",
  "meetingUrl": "https://meet.example.test/class",
  "roomLocation": null,
  "schedules": [
    { "dayOfWeek": "MONDAY", "startTime": "19:00", "endTime": "20:30", "timezone": "Asia/Ho_Chi_Minh" }
  ]
}
```

Create response (representative):

```json
{
  "id": "e1b08c16-93cf-4a56-88ae-92bd2fa6d20f",
  "teacherId": "687a669b-0c81-46a6-a9e2-d8e68e348220",
  "teacherName": "Teacher",
  "name": "HSK 3 K24",
  "code": "HSK3-K24",
  "description": "Lớp giao tiếp HSK 3",
  "hskLevelId": "level-hsk-3",
  "courseId": null,
  "courseName": null,
  "status": "UPCOMING",
  "capacity": 25,
  "startDate": "2026-12-10T00:00:00Z",
  "endDate": "2027-02-10T00:00:00Z",
  "locationType": "ONLINE",
  "meetingUrl": "https://meet.example.test/class",
  "roomLocation": null,
  "createdAt": "2026-12-02T10:00:00Z",
  "updatedAt": null
}
```

Archive business-rule error (HTTP 400):

```json
{
  "status": 400,
  "title": "Bad Request",
  "detail": "Chỉ có thể xóa lớp khi khóa học đã hết hạn hoặc không còn học viên đang theo học."
}
```

## Capacity and membership rules

- Capacity is between 1 and 500. Create/add-member operations enforce capacity; update cannot set capacity below the number of `ACTIVE` members.
- Archive is a soft archive (`status=ARCHIVED`, `isArchived=true`, archived timestamps updated). It does not delete membership, attendance, assignment or submission history.
- Archive is eligible only if the course end date is before the current UTC date, or the class has no current members.
- `ACTIVE`, `PAUSED`, `SUSPENDED`, and any non-terminal membership status count as current. `DROPPED`, `COMPLETED`, and `REMOVED` are terminal and do not block archive.
- Archive authorization requires class ownership (unless the caller has the existing admin privilege).

## Breaking changes

No endpoint or request/response DTO breaking change is introduced by T01. The archive rule now rejects archiving an unexpired class while any current member remains, including `PAUSED` or `SUSPENDED` members. The class foreign keys for membership, attendance-to-class and assignment target now use restrict/no-action delete behavior so class deletion cannot cascade-delete learning history. Clients should use archive; physical class deletion is not exposed as a destructive workflow.

## Deployment and verification status (T01.3)

- EF migration `20261202120643_T01PreserveTeacherClassHistory` is present with Designer and synchronized Model Snapshot; EF reports no pending model changes.
- Generated upgrade and rollback SQL are under `Backend/src/Data/Persistence/Migrations/Scripts/`. `ZhongWenHub_Test` was inspected using read-only SQL Server metadata queries. The migration is not applied; current membership and assignment-target class FKs remain `CASCADE`, while attendance-to-class is already `NO_ACTION`.
- Apply the migration only through the approved deployment process after backing up and reviewing the target database. No Dev or Production database was modified. Relational write validation and rollback validation were not run.
- Known issue `TEACHER-SCHEDULE-001`: `UpdateClassSchedulesAsync_LeavesAttendanceWhenReplacingItsSchedule` throws `DbUpdateConcurrencyException` for `TeachingClassSchedule` under EF InMemory. The schedule replacement/detach logic is present in baseline `HEAD`, and T01 does not change the schedule-to-class FK. Baseline execution itself is **NOT VERIFIED** because the safe baseline test invocation was blocked by the command execution policy. This issue is deferred to T04; the test remains unchanged.
- Archive, membership and preservation checks were run with EF InMemory unit tests. They do not establish SQL Server relational behavior; that remains pending a separately authorized test-database execution.
