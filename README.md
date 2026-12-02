# ZhongWenHub — Nền tảng Tự học Tiếng Trung HSK

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, React Router 7, Lucide React (`Fontend/`, package manager: `bun`).
- **Backend:** ASP.NET Core (.NET 10), Entity Framework Core, SQL Server (`Backend/`).

## Repository Structure
- `Fontend/` — Ứng dụng Frontend (Student, Teacher, Content Manager, Admin, Auth).
- `Backend/src/` — `Api`, `Business`, `Data` (Entities, Migrations, DbContext).
- `Backend/tests/` — `ZhongWenHub.UnitTests` và `ZhongWenHub.IntegrationTests`.
- `docs/` — Tài liệu kiến trúc, database, setup và nghiệp vụ.

## Chạy Local
- **Backend (Testing DB):**
  ```powershell
  $env:ASPNETCORE_ENVIRONMENT='Testing'
  dotnet run --project Backend/src/Api/ZhongWenHub.Api.csproj --no-launch-profile --urls http://localhost:5000 --ConnectionStrings:DefaultConnection="Server=.\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true"
  ```
- **Frontend:**
  ```powershell
  cd Fontend
  bun install --frozen-lockfile
  bun run dev -- --port 5173
  ```

## Build & Test
- **Frontend:** `cd Fontend && bun run lint && bun run build && bun test src/tests`
- **Backend Unit Tests:** `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj`
- **Backend Integration Tests (chỉ chạy trên `ZhongWenHub_Test`):** `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj`
