# Transfer Checklist (`docs/handover/TRANSFER_CHECKLIST.md`)

## Đã đồng bộ GitHub
- Toàn bộ source code trên `codex/learner-personalization` và WIP checkpoint (bao gồm 3 EF Core migrations mới) được commit và push lên branch `codex/machine-transfer-20261217`.
- Bộ tài liệu bàn giao trong `docs/handover/`.
- `HANDOVER.md`, `MACHINE_HANDOFF.md`, `RESUME_PROMPT.md` ở root.

## Cần chuyển thủ công
- `.NET User Secrets` cho `Backend/src/Api` (`JwtSettings:Secret`, `Gemini:ApiKey` nếu có).
- File `.env.local` trong `Fontend/` (nếu có cấu hình riêng).
- `Backend/src/Api/appsettings.Development.json` (nếu có thay đổi local không nằm trong Git).
- Thư mục upload runtime: `Backend/src/Api/wwwroot/uploads/avatars/deab2f01a2b74b19925225881333708b/` (2 files, 144,482 bytes).

## Cần xác minh trên máy mới
- Đối chiếu `__EFMigrationsHistory` của `ZhongWenHub_Dev` với 3 migration ngày `20261217`.
- Chạy `dotnet test` với `ZhongWenHub_Test` để xác minh 29 SQL Server integration tests.
- Kiểm tra trạng thái PR #60 trên GitHub.

## Không cần chuyển
- Cơ sở dữ liệu `ZhongWenHub_Dev` (máy mới đã có sẵn).
- Thư mục `.tmp/`, `bin/`, `obj/`, `node_modules/`.
