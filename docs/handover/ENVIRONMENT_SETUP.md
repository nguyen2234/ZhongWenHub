# Environment Setup (`docs/handover/ENVIRONMENT_SETUP.md`)

## 1. Công cụ & Phiên bản đã xác minh trên máy cũ
- **.NET SDK:** `10.0.405`
- **Node.js:** `v24.19.0`
- **Bun:** `1.4.2`
- **Python:** `3.14.7` (phục vụ `Backend/src/Business/Content/YouTubeTranscript/import_transcript.py`)
- **Database:** SQL Server Express (`.\SQLEXPRESS`), database `ZhongWenHub_Dev`

## 2. Cấu hình cần thiết lập thủ công (KHÔNG đưa secret lên Git)
1. **Backend User Secrets (`Backend/src/Api`):**
   - `JwtSettings:Secret`: Chuỗi bí mật tối thiểu 32 ký tự (256-bit).
   - `Gemini:ApiKey`: API key cho tính năng AI (nếu kiểm thử AI).
2. **Connection String (`appsettings.Development.json` hoặc biến môi trường):**
   - `ConnectionStrings:DefaultConnection`: `Server=.\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;`
3. **SePay:** Cấu hình API token qua Admin UI (`/management/admin/payments`) hoặc cấu hình local; không bật LIVE polling khi chưa được phép.
4. **Frontend (`Fontend/.env.local`):** Chuyển thủ công nếu có cấu hình riêng.

## 3. Lệnh Build, Test & Khởi chạy
```powershell
# Backend
cd D:\ZhongWenHub
dotnet restore Backend/src/Api/ZhongWenHub.Api.csproj
dotnet build Backend/src/Api/ZhongWenHub.Api.csproj
dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj

# Frontend
cd D:\ZhongWenHub\Fontend
bun install --frozen-lockfile
bun run build
bun test src/tests
```
