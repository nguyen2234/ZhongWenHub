# ZhongWenHub Backend — BE-1 Foundation

ASP.NET Core Web API 8.0 + Microsoft SQL Server + Entity Framework Core + ASP.NET Core Identity + JWT + RBAC.

## 1. Yêu Cầu Môi Trường
* .NET SDK 8.0 LTS (`dotnet --version`)
* Microsoft SQL Server (hoặc SQL Server Express / Docker)
* Công cụ EF Core CLI (`dotnet tool install --global dotnet-ef` hoặc đã có sẵn)

## 2. Cấu Trúc Solution & 3-Tier Layered Architecture
```text
ZhongWenHub.sln
├── src/
│   ├── Api/                           # ZhongWenHub.Api: Controllers, Middleware, Auth/Health Endpoints, OpenAPI/Swagger
│   ├── Business/                      # ZhongWenHub.Business: Authentication, Services, Authorization Policies, DTOs
│   └── Data/                          # ZhongWenHub.Data: SQL Server EF DbContext, Identity Entities, Migrations, Seeding
├── tests/
│   ├── ZhongWenHub.UnitTests/         # Unit Tests (JWT, Token, Pagination, Policies)
│   └── ZhongWenHub.IntegrationTests/  # Integration Tests (SQL Server, Identity, Login, Refresh, RBAC)
├── docs/                              # Kiến trúc, Bảo mật, Ma trận phân quyền, Báo cáo
├── docker-compose.yml                 # Database container orchestration
├── .env.example                       # Biến môi trường mẫu an toàn
└── README.md
```

## 3. Khởi Chạy Database
Kết nối trực tiếp SQL Server cục bộ (`.\SQLEXPRESS` hoặc `localhost`).
Database phát triển mặc định: `ZhongWenHub_Dev`.

## 4. Chạy Migrations
Áp dụng migrations vào SQL Server:
```bash
dotnet ef database update --project src/Data/ZhongWenHub.Data.csproj --startup-project src/Api/ZhongWenHub.Api.csproj
```

## 5. Chạy API
```bash
dotnet run --project src/Api/ZhongWenHub.Api.csproj
```
Truy cập Swagger UI tại:
* `http://localhost:5000/swagger` (hoặc cổng cấu hình)
* Health check: `http://localhost:5000/health`
* System info: `http://localhost:5000/api/v1/system/info`

## 6. Chạy Kiểm Thử
```bash
dotnet test
```

### Nhập phụ đề YouTube cho video tương tác

Content Manager có thể nhập phụ đề tiếng Trung từ video YouTube đã lưu trong màn hình quản lý phụ đề. Hệ thống tạo Pinyin và trả về bản nháp để biên tập, bổ sung nghĩa tiếng Việt rồi lưu bằng luồng hiện có. Video cần có phụ đề tiếng Trung khả dụng và thời lượng tối đa 7200 giây.

Máy chạy API cần Python 3 và các thư viện trong `YouTubeTranscript/requirements.txt` được sao chép vào thư mục output khi build/publish. Tạo môi trường ảo và cài bằng `python -m pip install -r <đường-dẫn>/YouTubeTranscript/requirements.txt`. Đặt `YouTubeTranscript__PythonExecutable` thành đường dẫn tuyệt đối tới Python trong môi trường ảo nếu Python mặc định không chứa thư viện. Nếu YouTube chặn IP mạng máy chủ, có thể cấu hình một proxy HTTP/HTTPS được phép truy cập YouTube qua `YouTubeTranscript__ProxyUrl` (nên cấp bằng environment variable hoặc secret store, không ghi thông tin xác thực vào Git). Không cấu hình proxy hoặc dùng proxy không được YouTube chấp nhận thì tính năng vẫn không thể tải phụ đề từ IP đang bị chặn. API cần truy cập mạng tới YouTube. YouTube có thể giới hạn truy cập hoặc thay đổi giao diện, vì vậy hãy kiểm tra quyền sử dụng nội dung và khả năng truy cập tại môi trường triển khai.

## 7. Tài Khoản Seed Mặc Định (Môi trường Dev/Test)
* **Super Admin:** `superadmin@zhongwenhub.edu.vn` / `SuperAdmin123!` (Role: `SUPER_ADMIN`)
* **Admin:** `admin@zhongwenhub.edu.vn` / `AdminPassword123!` (Role: `ADMIN`)
* **Content Manager:** `contentmanager@zhongwenhub.edu.vn` / `ContentManager123!` (Role: `CONTENT_MANAGER`)
* **Teacher:** `teacher@zhongwenhub.edu.vn` / `TeacherPassword123!` (Role: `TEACHER`)
* **Support:** `support@zhongwenhub.edu.vn` / `SupportPassword123!` (Role: `SUPPORT`)
* **Student:** `student@zhongwenhub.edu.vn` / `StudentPassword123!` (Role: `STUDENT`)
