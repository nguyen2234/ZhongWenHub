# Business Contracts — ZhongWenHub Frontend Greenfield

- **Baseline SHA:** `f354db3fcb380b204a56cbc384cdfe8e7625b7d3` (`backup/frontend-before-greenfield`, `archive/legacy-frontend`)
- **Backend API Base:** `/api/v1` (proxied to `http://localhost:5000` in Vite dev; `httpClient` in `Fontend/src/core/api/client/http-client.ts`)
- **Authentication:** JWT Bearer token (in-memory + refresh cookie `/api/v1/auth/refresh`), `AuthContext` (`Fontend/src/features/auth/context/AuthContext.tsx`), `authService` (`Fontend/src/features/auth/services/authService.ts`).
- **System Roles (4 active):** `ADMIN`, `CONTENT_MANAGER`, `TEACHER`, `STUDENT` (`SUPPORT` deprecated & removed in A08-PRE).
- **Database Safety:** `ZhongWenHub_Dev` is Zero-Write; integration/E2E tests run on `ZhongWenHub_Test`.
