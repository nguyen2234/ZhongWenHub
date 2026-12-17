# ZhongWenHub — Machine Transfer Handover (`docs/handover/HANDOVER.md`)

**Ngày lập:** 2026-12-17  
**Workspace máy cũ:** `D:\ZhongWenHub`  
**Repository:** `https://github.com/nguyen2234/ZhongWenHub.git`  
**Branch bàn giao:** `codex/machine-transfer-20261217` (tạo từ `codex/learner-personalization` + WIP checkpoint)  
**Branch phát triển chính đang active:** `codex/learner-personalization` (base commit `106e983`) và `codex/sepay-live-fullstack` (`106e983`)  

---

## 1. Tổng quan dự án & Kiến trúc
- **Backend:** ASP.NET Core (.NET 10.0.405), Entity Framework Core, SQL Server Express (`.\SQLEXPRESS`), kiến trúc 3 lớp (`Backend/src/Data`, `Backend/src/Business`, `Backend/src/Api`).
- **Frontend:** React + TypeScript + Vite (`Fontend/`), quản lý package bằng Bun (`1.4.2`) / Node (`v24.19.0`).
- **Python tooling:** Python `3.14.7` phục vụ import transcript YouTube (`Backend/src/Business/Content/YouTubeTranscript/import_transcript.py`).

## 2. Trạng thái các Module
| Module | Trạng thái | Ghi chú kiểm chứng |
|---|---|---|
| Auth & Authorization (JWT, RBAC, SecurityStamp) | DONE | Unit tests pass; `JwtSettings:Secret` cấu hình qua User Secrets |
| Quản lý người dùng & phân quyền (Admin/Teacher/Student) | DONE | Đã tích hợp & test |
| Khóa học, Bài học, Giáo trình HSK, Từ vựng, Ngữ pháp, Chữ Hán, Pinyin | DONE | Đã tích hợp; đang mở rộng liên kết AI practice |
| Luyện nghe, nói, đọc, viết, Bài tập & Kiểm tra | DONE | Unit & FE tests pass |
| Theo dõi tiến độ & AI Learning Engine (Competency, Recommendation V2, Error Analysis) | IN PROGRESS | Có WIP chưa commit trên `codex/learner-personalization` (đã bảo toàn vào `codex/machine-transfer-20261217`) + 3 migrations mới |
| TTS / STT & Quản lý Audio, Hình ảnh, Video, YouTube Transcript | PENDING ACCEPTANCE | Đã viết code & test; cần nghiệm thu thực tế trên máy mới |
| Gói học tập & Subscription | DONE / PENDING ACCEPTANCE | Đã tích hợp với ví & SePay |
| Thanh toán SePay & Webhook / Polling | IN PROGRESS / PENDING ACCEPTANCE | Đã có `SePayPollingService`, `AdminSePayController`, `AdminVietQrPaymentsPage`; cần nghiệm thu thực tế |
| Trang quản trị (Admin Dashboard, Operations, Question Bank, Payments) | PENDING ACCEPTANCE | Đã build & test |

## 3. Kết quả Build & Test tại thời điểm bàn giao
- **Backend Build (`dotnet build Backend/src/Api/ZhongWenHub.Api.csproj --no-restore`):** Thành công (0 lỗi, 1 cảnh báo SixLabors.ImageSharp license ở Debug).
- **Backend Unit Tests (`dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-restore`):** **631 Passed, 29 Failed** (29 test fail đều là SQL Server integration tests yêu cầu `ZhongWenHub_Test` / `DefaultConnection`).
- **Frontend Build & Tests:** `bun run build` và `bun test src/tests` đã được chạy kiểm tra (chi tiết xem log bước kiểm thử).

## 4. Hướng dẫn kết nối CSDL & Khởi chạy trên máy mới
- Máy mới đã có CSDL `ZhongWenHub_Dev`. **Không** drop/reset/ghi đè CSDL.
- Kiểm tra `__EFMigrationsHistory` trên máy mới trước khi chạy `dotnet ef database update` vì nhánh bàn giao có 3 migration mới (`20261217075501_AddPracticeAttemptBehaviorTelemetry`, `20261217090245_AddLearnerBehaviorAndSessionSnapshots`, `20261217092038_AddAnswerRevisionTelemetry`).
- Xem chi tiết cài đặt tại [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md).

## 5. Thứ tự ưu tiên tiếp tục phát triển
1. Đối chiếu `__EFMigrationsHistory` trên `ZhongWenHub_Dev` máy mới và áp dụng 3 migration behavior telemetry (nếu an toàn).
2. Nghiệm thu luồng Learner Personalization & AI Practice vừa được bảo toàn từ `codex/learner-personalization`.
3. Nghiệm thu SePay polling/readiness và hoàn tất review/merge gate cho PR #60.
