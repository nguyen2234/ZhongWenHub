# AUTH-FUNCTIONAL-ACCEPTANCE-REPORT

- **Generated At**: 2026-11-27T19:28:00+07:00
- **Scope**: `AUTH-001` (Guest Redirect), `AUTH-002` (No Demo User Fallbacks), `AUTH-003` (Session Init & Refresh Concurrency)

## 1. Implementation & Verification Matrix

| Requirement | Implementation | Behavioral / Unit Test | Browser E2E (`ZhongWenHub_Test`) | Status |
|---|---|---|---|---|
| `AUTH-001` | `Fontend/src/layouts/StudentLayout.tsx` guards `isLoading` & `!isAuthenticated` -> `<Navigate to="/login" state={{ from: location }} replace />` | `Fontend/src/tests/auth-hardening.test.ts` (`AUTH-001`) | `e2e/auth-and-cm-acceptance.spec.ts` (`/` & `/dashboard` redirect to `/login`) | PASS |
| `AUTH-002` | `Fontend/src/management/shared/components/ManagementHeader.tsx` uses `useAuthContext().user` (`effectiveUserName`, `effectiveUserEmail`), removed `'Minh Anh'`, `'admin@zhongwenhub.edu.vn'`, `'Dashboard V2'` | `Fontend/src/tests/auth-hardening.test.ts` (`AUTH-002`) | `e2e/auth-and-cm-acceptance.spec.ts` + `teacher-workspace-acceptance.spec.ts` | PASS |
| `AUTH-003` | `Fontend/src/features/auth/services/authService.ts` (`inFlightRefreshPromise`), `Fontend/src/core/api/client/http-client.ts` (401 clears tokens without retry loop) | `Fontend/src/tests/auth-hardening.test.ts` (`AUTH-003`) | Verified in `AuthIntegrationTests` & live Playwright login/navigation | PASS |
