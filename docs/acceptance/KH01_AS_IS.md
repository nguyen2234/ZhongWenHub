# KH01 — AS-IS audit

**Branch/base:** `feature/course-unification` from `integration/zhongwenhub-consolidated` at `9b5fcb94f523349b75e8168a93b6c9ac3cf118cc` (base matched `origin/integration/zhongwenhub-consolidated`).
**Database inspected:** `ZhongWenHub_Test` on local `DESKTOP-CFII6FK\SQLEXPRESS`, read-only SQL queries. No database writes performed.
**Audit date:** 2026-12-13 (Asia/Bangkok).

## Existing local changes preserved

Before creating this branch, the integration branch had user changes in:

- `Backend/src/Business/Teacher/Services/TeacherAssignmentService.cs`
- `Fontend/e2e/p05-teaching-homework-acceptance.spec.ts`
- `.tmp/`
- `Backend/src/Api/wwwroot/uploads/videos/`
- `Fontend/e2e/p06-ai-exercise-runtime.spec.ts`
- `Fontend/e2e/p06-path-competency-runtime.spec.ts`

They remain unstaged and unmodified.

## Current model and workflow

- `TeachingPackage` is the teacher offering: title, fee/session data, optional curriculum `CourseId`, and optional `LinkedClassId` (`Backend/src/Data/Entities/Teacher/TeachingPackage.cs`). Its states include draft, approval and publication states. The Teacher package API/service still permits creating/editing packages and submitting them for approval; a separate teacher publish action follows approval (`Backend/src/Business/Teacher/Services/TeachingPackageService.cs`).
- `TeachingClass` is the learning cohort with teacher, capacity, dates, status, schedules and members (`Backend/src/Data/Entities/Teacher/TeachingClass.cs`). It is the entity consumed by attendance, assignments, homework, analytics and learning authorization.
- `CourseEntity`/`courses` is referenced as curriculum by packages/classes and should remain distinct from a commercial teaching offering.
- `TeachingPackageEnrollment` currently records `PackageId`, `StudentId`, optional `TargetClassId`, status, notes and timestamps. A unique filtered active enrollment index exists. `TeachingClassMember` has a unique class/student index.
- VietQR orders reference users and identify target type/id; confirmation creates an enrollment and ledger/audit rows. Existing refund-required paths preserve duplicate/financial reconciliation.

## DB inventory (read-only snapshot)

`ZhongWenHub_Test` reports 47 EF migrations; latest is `20261212063624_UseMillisecondVideoSubtitles`.

| Table | Rows | Status distribution |
|---|---:|---|
| teaching_packages | 7 | DRAFT 1, PUBLISHED 6 |
| teaching_classes | 98 | ARCHIVED 14, UPCOMING 84 |
| teaching_package_enrollments | 10 | APPROVED 5, REJECTED 5 |
| teaching_class_members | 49 | ACTIVE 49 |
| vietqr_payment_orders | 25 | CANCELLED 6, CONFIRMED 10, PENDING 1, RECONCILE_DUPLICATE 3, REFUNDED 5 |

The inspected schema has package → optional linked-class and curriculum FKs; class → curriculum and teacher FKs; enrollment → package, optional target class and student FKs; memberships → class and student FKs; payment orders → user FK. Existing uniqueness includes active package enrollments, class/student membership, class code and several payment references/order keys. This confirms the class/package split has downstream links that must be retained during any canonical course transition.

## Student and payment flow (source trace)

- `StudentTeachingPackagesController` exposes published listing/details anonymously. `POST /api/v1/teaching-packages/{packageId}/enroll` requires authentication at controller level, derives the student ID from claims, then calls `EnrollAsync`; there is no explicit Student role attribute on this endpoint. `GET .../my-enrollments` is also authenticated without an explicit role attribute.
- `TeachingPackageService.EnrollInternalAsync` requires a `PUBLISHED` package, checks linked-class closure/capacity and duplicate active enrollment, then creates `TeachingPackageEnrollment` with `PENDING`, even for the free path. The teacher approval service later requires package ownership, pending state and class assignment, then creates/activates class membership.
- `VietQrPaymentService` confirms a paid package order by checking duplicate enrollment/confirmed order, then creates `TeachingPackageEnrollment` with `PENDING` and records the order/enrollment link. It writes a zero-value wallet ledger entry for non-top-up payment and an audit event; this avoids double-debiting wallet balance. Teacher approval remains a later step.
- The Teacher package UI (`Fontend/src/management/teacher/pages/TeacherPackagesPage.tsx`) includes a linked-class selection. This is evidence of the legacy separate offering/class flow, not yet a live browser acceptance result.

## Findings and next design constraints

1. KH02 must define a canonical teaching offering/cohort identity without repurposing `CourseEntity` curriculum rows.
2. CM approval and Teacher publication are currently distinct actions; the target approval transition needs to open registration directly while preserving authorized review/audit.
3. Free enrollment currently waits for teacher approval, and paid confirmation also waits for teacher approval. Target behavior requires immediate free enrollment and paid enrollment after valid confirmation, with class membership and learning access consistent.
4. Existing package/class/enrollment/payment relationships and 98 test classes make destructive or heuristic merges unsafe. Migration must be additive/idempotent and report ambiguous mappings without deleting rows.
5. Student role enforcement needs review across authentication policies and any broader endpoint filters before classifying this as an exploitable authorization defect.

## Evidence and limitations

- Git synchronization: fetched integration branch; local HEAD and origin HEAD matched the base commit above.
- SQL evidence: direct read-only SQL Server queries to `ZhongWenHub_Test` for migration history, row counts/statuses, foreign keys and indexes. No P05 result data was inserted or modified.
- Source evidence: controller, package service, VietQR confirmation service, entities and Teacher package UI inspected.
- Browser/API as-is CRUD and payment verification has not yet been executed in this report; counts are test database state, not operation-level acceptance evidence. This remains QA work under KH01 and must be completed before KH01 PASS.
