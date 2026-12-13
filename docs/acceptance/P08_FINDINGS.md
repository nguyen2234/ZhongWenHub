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
