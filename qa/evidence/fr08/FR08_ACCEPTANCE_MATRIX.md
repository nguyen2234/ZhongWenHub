# FR-08 & Final Security Acceptance Matrix

- **Branch:** `codex/cloud-wallet-account-management`
- **Database:** `.\SQLEXPRESS` / `ZhongWenHub_Test` (`Testing` environment; `ZhongWenHub_Dev` untouched)
- **E2E Spec:** `Fontend/e2e/final-acceptance-gate-fr08.spec.ts`
- **Security Spec:** `Backend/tests/ZhongWenHub.IntegrationTests/StaticFilesSecurityIntegrationTests.cs`
- **E2E Report:** `qa/evidence/fr08/playwright-report.json` (`2 passed, 0 failed`)
- **Security TRX:** `qa/evidence/trx/static-files-security.trx` (`4 passed, 0 failed`)

## 1. Static Files & Media Authorization Matrix (`StaticFilesSecurityIntegrationTests.cs`)

| ID | Requirement / Assertion | Target / Endpoint | Expected Result | Status | Evidence |
|---|---|---|---|---|---|
| SEC-01 | `wwwroot` is not publicly exposed (arbitrary files & exam audio blocked) | `GET /secret-probe.txt`, `GET /uploads/exam-audio/probe.mp3` | `404 NotFound` | PASS | `qa/evidence/trx/static-files-security.trx` |
| SEC-02 | Scoped public avatar static files remain accessible | `GET /uploads/avatars/security-test/avatar.png` | `200 OK` | PASS | `qa/evidence/trx/static-files-security.trx` |
| SEC-03 | `Draft` video, thumbnail, and transcript PDF reject unauthenticated & non-staff users; allow Staff (`Admin`) | `GET /uploads/{videos,thumbnails,transcripts}/...` (`Status=Draft`) | Anon `401`, Student `403`, Admin `200` | PASS | `qa/evidence/trx/static-files-security.trx` |
| SEC-04 | `PENDING_REVIEW` video, thumbnail, and transcript PDF reject unauthenticated & non-staff users; allow Staff (`Admin`) | `GET /uploads/{videos,thumbnails,transcripts}/...` (`Status=PENDING_REVIEW`) | Anon `401`, Student `403`, Admin `200` | PASS | `qa/evidence/trx/static-files-security.trx` |
| SEC-05 | `Published` video, thumbnail, and transcript PDF are accessible to Student | `GET /uploads/{videos,thumbnails,transcripts}/...` (`Status=Published`) | Student `200` | PASS | `qa/evidence/trx/static-files-security.trx` |

## 2. Admin E2E Acceptance Matrix (`final-acceptance-gate-fr08.spec.ts`)

| ID | Requirement / Assertion | Route & Action | Expected Result | Status | Evidence |
|---|---|---|---|---|---|
| ADM-01 | Search & open Student User Detail | `/management/admin/users` -> search `student@zhongwenhub.edu.vn` -> click `Xem` | Navigates to `/management/admin/users/:id` | PASS | `qa/evidence/fr08/admin-users-1440.png` |
| ADM-02 | Admin Wallet Adjustment (exact Before/After balance) | `AdjustWalletModal` -> `+10.000 ₫` with `QA-FR08-WALLET-<ts>` -> `POST .../wallet/adjust` `200` | `afterBalance === beforeBalance + 10000`; ledger row & detail dialog show exact reason, before/after | PASS | `qa/evidence/fr08/admin-user-wallet-adjusted-1440.png` |
| ADM-03 | Admin Wallet Transactions Ledger & Detail | `/management/admin/wallet` -> `Giao dịch` -> open `Chi tiết` | `ADMIN_ADJUST` row & detail dialog match reason and before/after balance | PASS | `qa/evidence/fr08/admin-wallet-transactions-1440.png` |
| ADM-04 | Admin Wallet Audit API | `/management/admin/wallet` -> `Audit API` | Audit row matches `student@zhongwenhub.edu.vn`, reason, and `before → after`; no `NaN`/`Invalid Date` | PASS | `qa/evidence/fr08/admin-wallet-audit-1440.png` |
| ADM-05 | Admin Wallet Reconciliation | `/management/admin/wallet` -> `Đối chiếu số dư` | Student row shows `afterBalance`, `0 ₫` discrepancy, `Khớp` | PASS | `qa/evidence/fr08/admin-wallet-reconciliation-1440.png` |
| ADM-06 | Admin Responsive Layout | User Detail & Admin Wallet at `1440px`, `768px`, `390px` | `scrollWidth <= innerWidth + 2` (0 horizontal overflow) | PASS | `qa/evidence/fr08/playwright-report.json` |

## 3. Student E2E Acceptance Matrix (`final-acceptance-gate-fr08.spec.ts`)

| ID | Requirement / Assertion | Route & Action | Expected Result | Status | Evidence |
|---|---|---|---|---|---|
| STU-01 | Chatbot visible & interactive on allowed routes | `/dashboard`, `/vocabulary` | `button.ai-tutor-floating-btn` visible; opens & closes `.ai-tutor-drawer` | PASS | `qa/evidence/fr08/student-dashboard-chatbot-open-1440.png` |
| STU-02 | Student Wallet summary, filter & transaction detail | `/wallet` -> filter `ADMIN_ADJUST` -> click transaction | Balance matches `afterBalance`, `Nạp tiền` disabled, detail dialog matches reason & before/after | PASS | `qa/evidence/fr08/student-wallet-tx-detail-1440.png` |
| STU-03 | Avatar Upload + Reload Persistence | `/profile` -> upload PNG -> `POST /api/v1/auth/me/avatar` `200` -> `page.reload()` | `<img.profile-avatar-image>` has `/uploads/avatars/` `src` and `complete && naturalWidth > 0` | PASS | `qa/evidence/fr08/student-profile-avatar-1440.png` |
| STU-04 | Click "Nghe" anti-duplicate playback | `/vocabulary` -> rapid double-click same button; click second button | Same button starts only `1` playback; switching cancels previous (`activeAudioCount <= 1`) | PASS | `qa/evidence/fr08/student-vocabulary-audio-1440.png` |
| STU-05 | Chatbot & overlay hidden on non-overlay & real Runner routes | `/wallet`, `/profile`, `/lesson/:id/focus` (real published lesson), `/homework/:id/run` (real assignment), `/mock-exams` (real exam runner) | `button.ai-tutor-floating-btn` count = `0`; `.ai-tutor-drawer` hidden/absent | PASS | `qa/evidence/fr08/student-focus-lesson-no-chatbot-1440.png`, `qa/evidence/fr08/student-homework-runner-no-chatbot-1440.png`, `qa/evidence/fr08/student-exam-runner-no-chatbot-1440.png` |
| STU-06 | Student Responsive Layout | `/wallet`, `/profile`, Focus Lesson, Homework Runner, Exam Runner at `1440px`, `768px`, `390px` | `scrollWidth <= innerWidth + 2` (0 horizontal overflow) | PASS | `qa/evidence/fr08/playwright-report.json` |
