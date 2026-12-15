# P08 Support and Operations — Findings

## Scope and current verdict

**IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED.** Current evidence covers Student and Teacher support creation, a real Student notification, and Admin closure. This does not close P08.

## Verified

- Playwright exercised the isolated-database preflight and UI actions for separate Student, Admin, and Teacher contexts on desktop (1440px) and mobile (390px): **8/8 passed**.
- Student created a support ticket through `/support`; the backend generated its support notification. Student opened `/notifications`, verified the notification title and ticket subject, and marked it read through the UI.
- Admin found the ticket in the support workspace and closed it through the UI. Student returned to `/support` and saw the persisted `CLOSED` status.
- Teacher created and opened a support ticket in `/management/teacher/support`; the same Teacher was denied Admin support operations. SQL read-back confirmed `RequesterRole=TEACHER`, `Status=NEW`, and the generated ticket code. Student was also denied Admin support operations.
- SQL read-back on `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143` confirmed recent P08 ticket rows have `Status=CLOSED` and `ClosedAt` populated; the corresponding notification rows have `IsRead=1` and `ReadAt` populated.
- E2E database preflight reported `isTestDatabase=true`. No email or external response was sent.

## Remaining acceptance work

- Content Manager content-issue intake/triage, attachments, and email delivery behavior in a sandbox.
- Teacher-to-Teacher ticket privacy/ownership, and browser navigation via Teacher notifications.
- Notification deep-link correctness, privacy across accounts, and assignment/grading/class notification coverage where supported.
- Admin metrics, filters/search/pagination, and reversible safe settings operations.
- Technical regression and evidence for the remaining P08 routes/actions.

## Reproduction

## Latest targeted regression (2026-12-13)

- Browser: `support-workspace-acceptance.spec.ts` + `s14-student-notifications.spec.ts`, desktop-1440, **7/7 passed (44.2s)**. The run covered the isolated-DB preflight, Student report/read/close lifecycle, Student and Teacher denial from Admin support, Teacher ticket creation, and notification persistence/read/error states.
- Backend: `SupportAndNotificationServiceTests`, `SupportWorkspaceUpgradeTests`, `AdminSupportEmailFlowTests`: **10/10 passed (3s)**. Email behavior is deterministic/mock transport; no SMTP delivery was attempted.
- Read-only SQL on `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`: latest `support_reports` rows show the Student ticket `CLOSED` with `ClosedAt` and Teacher ticket `NEW`; matching Student notification has `IsRead=1` and `ReadAt` set.
- Scope remains **IN PROGRESS**: Content Manager intake, attachment validation, sandbox delivery/retry evidence, notification privacy/deep links, and admin metrics/settings are still outstanding.

### Teacher requester notification route fix (2026-12-13)

- `CreateTicketAsync` now routes requester notifications to the workspace matching the requester role (Teacher, Admin, or Student); added a three-role regression theory.
- Backend `SupportWorkspaceUpgradeTests`: **9/9 passed**.
- Targeted desktop browser suite `support-workspace-acceptance.spec.ts`: **4/4 passed** against isolated Testing DB `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`. Teacher ticket creation and Student/Admin lifecycle remain verified through separate UI contexts.
- Remaining work still prevents P08 acceptance; this change has no email or external side effect.

### Teacher notification navigation and cross-account privacy (2026-12-13)

- Extended the isolated browser case: Teacher A opens the created ticket notification from the header and lands on `/management/teacher/support`; separate Teacher B logs in and does not see A's ticket.
- Targeted desktop Playwright rerun: **4/4 passed** (32.5s), with DB preflight confirming the same disposable Testing DB. Teacher A/B used distinct browser contexts.
- Targeted mobile-390 rerun: **4/4 passed** (30.9s) with the same DB guard; Student/Admin flow, Teacher notification route and Teacher A/B list privacy also passed at the narrow viewport.
- Teacher ticket ownership is now covered for list visibility. Direct ticket/attachment denial and remaining P08 scope are still outstanding.

With the API reachable only through the Vite proxy at `http://127.0.0.1:5180` and the backend reporting the isolated database above:

```powershell
bunx playwright test e2e/support-workspace-acceptance.spec.ts --reporter=list
```

Run from `Fontend` with the isolated QA role credentials supplied via the local test environment. The suite checks database isolation before it writes.

### Isolated support lifecycle integration regression (2026-12-13)

- `SupportLifecycle_Concurrency_Privacy_Attachments_KbTemplates_AndAi_WorkEndToEnd`: **1/1 passed** against `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`.
- Real API assertions verified Student B cannot read Student A's ticket or download its attachment, while the owner can download it. Duplicate public `ClientMessageId` replies are idempotent; concurrent claims yield one success and one conflict; absent live AI configuration maps to `LIVE_AI_VERIFICATION_PENDING`.
- The test host used `MissingConfigurationAIProvider`; no external AI request, email, or financial action occurred.
- P08 remains **IN PROGRESS** for Content Manager intake/attachments, sandbox email retry evidence, broader notification privacy/deep links, and Admin metrics/settings.

## Basic notification follow-up — 2026-12-15

- Input: a persisted homework-submission notification for a synthetic Teacher account. Output: opening the bell and selecting it marked the notification read and navigated to the Teacher assignment workspace. Read-only SQL on the verified disposable Testing database confirmed `IsRead=1`, `ReadAt` set and `LinkUrl=/management/teacher/assignments`.
- The bell now clears cached messages on account changes and ignores stale responses. Management notification links accept internal workspace paths and reject external or encoded paths.
- `cd Fontend; bun test src/tests/management-notification-link.test.ts src/tests/student-notifications-center.behavior.test.ts src/tests/support-and-notifications.test.ts` passed 8/8; `bunx tsc --noEmit` passed.
- P08 remains open for Content Manager intake/attachments, sandbox email retry and remaining Admin metrics/settings coverage. No real email was sent.

## Local SMTP retry verification — 2026-12-15

- A loopback-only SMTP sandbox returned a temporary 451 on the first message and accepted the retry. The service recorded FAILED without resolving the ticket, then SENT/RESOLVED on retry. A duplicate response was rejected. The sandbox received two attempts addressed to the synthetic recipient.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/support-sandbox --filter "FullyQualifiedName~AdminSupportSmtpSandboxTests|FullyQualifiedName~AdminSupportEmailFlowTests" --verbosity quiet` passed **2/2**. This verifies local SMTP and service state with an in-memory test store. No external email was delivered.

## Content Manager ticket ownership and concurrency — 2026-12-15

- Escalation clears the previous assignee. The first Content Manager can claim the ticket, repeated claims by that manager are idempotent, and another manager receives a conflict. Once assigned, only that manager can resolve or change the ticket status. Closing requires a resolved ticket.
- Claim and status changes use conditional SQL updates. Resolution checks the original status, assignee and update time in the transaction. A stale write is rejected without sending a duplicate notification or recording a duplicate audit entry.
- Inputs included two synthetic managers, repeated claims and resolutions, an unauthorized status change, and a competing claim inserted before the resolution update. Outputs included one owner, conflict for the other manager, one resolution audit and notification, and no audit for the rejected stale resolution.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/role-membership --filter "FullyQualifiedName~SupportWorkspaceUpgradeTests|FullyQualifiedName~TeacherClassServiceTests" --verbosity quiet` passed **39/39**.
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --artifacts-path .tmp/artifacts/role-membership-integration --filter "FullyQualifiedName~ContentEscalationSqlServerTests" --verbosity quiet` passed **1/1** on a newly created guarded disposable SQL Server database. The test applies migrations and removes only its own database. The SQL test requires `ZHONGWENHUB_TEST_SQLSERVER_CS` pointing to a verified migration verification database.
- This verifies service behavior and SQL persistence. Content Manager attachment handling and browser acceptance remain separate checks.
- The final SQL rerun also seeded a synthetic Admin role and verified exactly one notification for the successful resolution. Combined SQL migration/ownership checks passed 2/2. The focused backend regression set passed 120/120 and the related frontend set passed 42/42 with type checking.

## Content Manager attachment and intake UI — 2026-12-15

- The Admin inbox now supports attaching a file and escalating an open request to Content Manager. The Content Manager queue refreshes after loading and displays attachments. Download requires the assigned Content Manager on a Content Manager escalation, with the existing owner/Admin access preserved.
- Browser input used a synthetic student report and text attachment. Separate Student, Admin and Content Manager sessions created, uploaded, escalated, claimed, downloaded and resolved the request. Downloaded bytes matched the input. Read-only SQL on the disposable Testing database confirmed `RESOLVED`, an assignee, attachment metadata, and one each of `ATTACHMENT_DOWNLOAD`, `ESCALATION` and `ESCALATION_RESOLVED` audit records.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/attachment-tests --filter FullyQualifiedName~SupportWorkspaceUpgradeTests --nologo` passed 11/11. `cd Fontend; bun test src/tests/content-manager-workspace.test.ts src/tests/support-and-notifications.test.ts; bunx tsc --noEmit` passed 11/11 and type checking.
- `cd Fontend; bunx playwright test --config ../.tmp/playwright-edge.config.cjs --project=desktop-1440 --grep 'Admin escalates an attachment' --reporter=list` passed 1/1 after the database preflight. The default Chromium executable was missing, so the local, uncommitted configuration used installed Edge. Credentials were supplied through environment variables.
- P08 remains open for broader notification privacy/deep links and remaining Admin metrics/settings acceptance. No external email was sent.

## Admin operations and notification follow-up — 2026-12-15

- Admin dashboard counts escalated and reopened tickets, uses UTC calendar boundaries for custom dates, and ignores stale filter responses. Invalid date ranges are blocked in the UI. Settings reads no longer create a file or hide read errors.
- Admin support search now ignores stale responses and displays 10 requests per page. Search and status changes reset the page. Pagination has unit coverage; the browser fixture did not contain enough requests to exercise multiple pages.
- Admin browser verification covered dashboard filters and a reversible system slogan save, reload and restoration on a separate Testing API. `AdminOperationsUnitTests` passed 9/9, new backend regressions 2/2, `bun test src/tests/admin-support-pagination.test.ts` 1/1, and TypeScript and API builds passed.
- The guarded P05 desktop workflow verified assignment and grade notification creation, opening via the bell, and persisted read state. Student B could not see or mark Student A's notifications. Read-only SQL confirmed both `IsRead=1`, `ReadAt` set and `LinkUrl=/homework`. The targeted Playwright run passed 1/1 using Edge. Class/enrollment notification UI coverage remains open.

## Free class enrollment notification — 2026-12-15

- Automatically approved free enrollment now sends the student one idempotent notification linking to `/classes` when a linked class exists.
- The guarded desktop test used synthetic class/package setup, Content Manager approval and Student UI enrollment. The student opened the notification and reached classes. A second student could not see or mark it. SQL confirmed APPROVED enrollment, ACTIVE membership, one notification and `IsRead=1` with `ReadAt` set.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/class-notify-tests --filter 'FullyQualifiedName~TeachingPackageServiceTests.StudentEnrollAndTeacherApprove_AddsStudentToLinkedClass' --verbosity quiet` passed 1/1.
- `cd Fontend; bunx playwright test --config ../.tmp/playwright-edge.config.cjs --project=desktop-1440 --grep 'Free class enrollment notifies' --reporter=list` passed 1/1 using Edge and the guarded Testing database. Separate schedule-change notification UI was not tested in this run.

## Official schedule confirmation — 2026-12-15

- Official schedule confirmation now sends one idempotent `/classes` notification to each active class member, including on retry. Official schedule editing/cancellation remains restricted by the existing workflow.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/schedule-notify-test --filter 'FullyQualifiedName~TeacherScheduleT02Tests' --verbosity quiet` passed 6/6.
- `cd Fontend; bunx playwright test --config ../.tmp/playwright-edge.config.cjs --project=desktop-1440 e2e/p08-schedule-confirmation-notification.spec.ts --reporter=list --retries=0` passed 1/1 on guarded Testing. Teacher created the class, enrolled a student and confirmed the schedule. The student opened the notification and a second student received 404 on marking it read. SQL confirmed five dated sessions, active membership and one read notification.
