# Resume Prompt (`docs/handover/RESUME_PROMPT.md`)

Sao chép prompt dưới đây gửi cho AI trên máy mới:

```text
Tôi vừa chuyển dự án ZhongWenHub sang máy mới để tiếp tục phát triển. Hãy thực hiện các bước tiếp nhận sau trước khi sửa code:

1. Kiểm tra workspace hiện tại, bảo toàn mọi thay đổi local nếu có.
2. Fetch từ `https://github.com/nguyen2234/ZhongWenHub.git` và checkout/đồng bộ đúng branch bàn giao `codex/machine-transfer-20261217` (tạo từ `codex/learner-personalization` + WIP checkpoint).
3. Đọc toàn bộ bộ tài liệu bàn giao trong `docs/handover/` (`HANDOVER.md`, `TASK_STATUS.md`, `TRANSFER_CHECKLIST.md`, `BRANCH_INVENTORY.md`, `ENVIRONMENT_SETUP.md`, `DATA_TRANSFER_MANIFEST.md`) và `AGENTS.md`.
4. Kiểm tra các branch liên quan (`codex/learner-personalization`, `codex/sepay-live-fullstack`, `main`) và trạng thái PR #60. Không tự ý merge vào `main` hoặc các branch khác.
5. Kiểm tra môi trường (.NET 10, Bun 1.4+, Node 24+, Python 3.14+), restore dependencies (`dotnet restore`, `bun install --frozen-lockfile`), kiểm tra User Secrets (`JwtSettings:Secret`) và cấu hình kết nối tới CSDL `ZhongWenHub_Dev` hiện có.
6. Kiểm tra schema và `__EFMigrationsHistory` trên `ZhongWenHub_Dev` bằng thao tác chỉ đọc (đặc biệt đối chiếu 3 migration ngày 20261217 về behavior telemetry). TUYỆT ĐỐI KHÔNG reset, drop, ghi đè hoặc tự động migrate/seed database.
7. Kiểm tra dữ liệu media/uploads trong `Backend/src/Api/wwwroot/uploads/`.
8. Build Backend (`dotnet build Backend/src/Api/ZhongWenHub.Api.csproj`), build Frontend (`cd Fontend; bun run build`), chạy unit tests (`dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj` và `bun test src/tests`) và kiểm tra khả năng khởi chạy ứng dụng.
9. Khôi phục đúng tiến độ SePay và Learner Personalization. Không tạo giao dịch thanh toán thật, không triển khai lại tính năng đã hoàn thành.
10. Báo cáo kết quả tiếp nhận đầy đủ trước khi bắt đầu phát triển tiếp.
```
