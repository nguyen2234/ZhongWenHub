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
- Role-appropriate notifications for Teacher-created tickets.
- Teacher-to-Teacher ticket privacy/ownership, and notification behavior for Teacher-created tickets.
- Notification deep-link correctness, privacy across accounts, and assignment/grading/class notification coverage where supported.
- Admin metrics, filters/search/pagination, and reversible safe settings operations.
- Technical regression and evidence for the remaining P08 routes/actions.

## Reproduction

With the API reachable only through the Vite proxy at `http://127.0.0.1:5180` and the backend reporting the isolated database above:

```powershell
bunx playwright test e2e/support-workspace-acceptance.spec.ts --reporter=list
```

Run from `Fontend` with the isolated QA role credentials supplied via the local test environment. The suite checks database isolation before it writes.
