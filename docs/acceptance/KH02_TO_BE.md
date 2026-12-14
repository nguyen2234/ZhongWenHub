# KH02 — Unified course target design

**Requirement source:** Master Issue [#39](https://github.com/nguyen2234/ZhongWenHub/issues/39), KH02 [#41](https://github.com/nguyen2234/ZhongWenHub/issues/41).
**Base:** `9b5fcb94f523349b75e8168a93b6c9ac3cf118cc`; branch `feature/course-unification`.

## Canonical identity

Use `TeachingPackage` as the commercial course/offering identity because it already owns teacher, fee, curriculum reference, approval state, enrollments and payment target IDs. `CourseEntity` remains the HSK/curriculum catalog and is never transformed into a commercial course. `TeachingClass` remains the learning cohort/runtime aggregate consumed by attendance, schedules, assignments and homework. One package maps to at most one linked class; create that cohort as part of CM approval when no unambiguous existing linked class is present. Existing linked classes remain attached. Do not merge multiple classes or packages automatically.

Public/student-facing language and routes will call this a course. Package IDs remain stable canonical IDs, preserving VietQR `TargetId`, enrollment history and existing API integrations. The package-to-cohort relation is an implementation bridge for learning services, not a second commercial enrollment choice.

## State model

Course lifecycle: `DRAFT -> PENDING_APPROVAL -> OPEN -> IN_PROGRESS -> COMPLETED`, with `PENDING_APPROVAL -> REJECTED -> DRAFT` resubmission, and permitted `OPEN/IN_PROGRESS -> CANCELLED` under cancellation/refund rules. Legacy `APPROVED/PUBLISHED` map to `OPEN`; `ARCHIVED` requires date/enrollment review and is not blindly mapped. Payment state is separate (`NONE/PENDING/CONFIRMED/REFUND_REQUIRED/REFUNDED/EXPIRED/CANCELLED`); enrollment state is separate (`PENDING_PAYMENT/ENROLLED/CANCELLED/COMPLETED`). Free enrollment becomes `ENROLLED` immediately. Paid enrollment becomes `ENROLLED` only after valid VietQR confirmation. No teacher review is required for an individual student.

CM approval directly changes the offering to `OPEN` and establishes its cohort. Teacher has no second publish action. Course start/end and capacity checks gate new enrollments; existing enrolled learners retain learning-history access after end/cancel according to the existing assignment/attendance ownership policies. Course cancellation does not silently erase paid orders or ledger history; received payment without a seat is routed to the existing auditable `REFUND_REQUIRED` reconciliation path.

## Ownership, fields and edits

Teacher owns drafts and may edit draft/rejected offerings. Submission freezes approval-relevant fields. CM owns approve/reject, with actor/time and rejection reason recorded. Rejection allows teacher edits and resubmission. Once open, financial, capacity, schedule and curriculum changes need an explicit policy/audit path; do not silently mutate fields that alter a confirmed student's purchase. Teacher owns teaching activity (schedule, homework, attendance and learning outcomes) for the generated/linked cohort. Admin remains responsible for account/RBAC, financial reconciliation, AI and operations, not course approval.

Required offering fields: teacher, title, description, HSK level, curriculum choice, capacity, fee (nonnegative; zero means free), start/end dates, session count, schedule summary, and modality/location constraints already used by the cohort. Enforce end >= start and positive capacity/session count. Keep all teacher/CM/admin endpoints role-gated and verify ownership in services.

## Migration and reconciliation

Add nullable/indexed canonical mapping fields only if required after schema review; keep package and class IDs stable. A backfill may set canonical mapping from an existing `LinkedClassId` only when that relationship is valid and owned by the same teacher. For packages with no linked class, create no class during migration; CM approval will create it transactionally. Packages with a missing/cross-owner link, multiple plausible classes, inconsistent curriculum, or financial/enrollment ambiguity are reported for manual reconciliation and left unchanged. Never delete or rewrite payment, ledger, audit, assignment, attendance, schedule or curriculum history.

Migration must be idempotent and additive, retain existing FK/index constraints, and support tested rollback in a disposable verification database. Rollback removes only newly introduced schema; it does not reverse row history or destructive data conversions.

## API/UI compatibility

Introduce course-facing names and endpoints/DTOs while keeping package-ID aliases during transition. Old teacher publish and student manual-enrollment/teacher-review paths must be disabled after callers migrate, returning an explicit conflict/legacy-route response rather than bypassing CM approval or payment. Student browse/detail and enroll must enforce open status, date window, capacity, duplicate enrollment and payment confirmation. Every write remains transactional and idempotent; SQL uniqueness/locking remains the cross-process capacity guard.

## Acceptance risks and unresolved policy inputs

- Existing refund mechanism is manual/admin audited; this plan does not introduce automated real-money refunds.
- For late, confirmed payments after the last seat/course closure, preserve the confirmed bank evidence and route to `REFUND_REQUIRED` instead of overbooking or marking the payment failed.
- Existing data may contain packages with several classes indirectly associated through enrollments; these will be inventoried and not collapsed automatically.
- KH01 browser/API reproduction remains outstanding, so KH01 is not PASS and full workflow regression remains required before final acceptance.
