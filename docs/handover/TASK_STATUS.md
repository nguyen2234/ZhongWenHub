# Task Status (`docs/handover/TASK_STATUS.md`)

| Task ID | Module | Tên công việc | Trạng thái | Branch | Commit SHA | Bằng chứng kiểm thử | Blocker | Bước tiếp theo |
|---|---|---|---|---|---|---|---|---|
| T-01 | AI & Learning | Learner Personalization & Behavior Telemetry (3 migrations mới) | IN PROGRESS | `codex/machine-transfer-20261217` (từ `codex/learner-personalization`) | Handoff commit | Backend build pass; 631 unit tests pass | Chưa áp dụng 3 migration lên DB | Kiểm tra `__EFMigrationsHistory` & nghiệm thu |
| T-02 | Payments | SePay Live Fullstack, Polling & Admin Payments | PENDING ACCEPTANCE | `codex/sepay-live-fullstack` | `106e983` | `VietQrPaymentServiceTests`, `WalletAndCompanionTests` | Cần cấu hình SePay token cục bộ | Nghiệm thu sandbox/readiness & PR #60 |
| T-03 | Content / Video | YouTube Transcript Import & Subtitle Editor | PENDING ACCEPTANCE | `codex/sepay-live-fullstack` | `106e983` | `YouTubeTranscriptImportTests`, `video-subtitle-time.test.ts` | Cần Python `requirements.txt` | Nghiệm thu UI & E2E |
| T-04 | Release | PR #60 Final Review & Merge Gate | BLOCKED | `codex/sepay-live-fullstack` | `106e983` | Chưa kiểm tra trực tiếp qua `gh` (chưa cài `gh` CLI) | Thiếu `gh` CLI trên máy cũ | Kiểm tra PR #60 trên GitHub |
