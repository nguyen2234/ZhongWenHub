# Role Permissions & RBAC — ZhongWenHub

- **4 Active System Roles:**
  1. `ADMIN` — Full system governance, user/teacher/role management, AI config, VIP plans, teaching packages, support requests, system settings, and access to all management portals.
  2. `CONTENT_MANAGER` — HSK repository, curriculum, lesson editor, grammar, question bank, exams, videos, moderation, content issues, audit history, quality metrics.
  3. `TEACHER` — Classes, lessons, assignments, grading, students, calendar, teaching packages, AI analytics, support.
  4. `STUDENT` — Learning dashboard, path, lessons, vocabulary, grammar, practice, mock exams, homework, AI tutor, videos, classes, profile, subscription, support tickets.
- **Deprecated Role:** `SUPPORT` (removed in A08-PRE; login returns `403 Forbidden`; `AllRoles` = 4 roles).
- **Guards:** `ProtectedRoute` (`Fontend/src/features/auth/components/ProtectedRoute.tsx`) and `ManagementRouteGuard` (`Fontend/src/management/shared/components/ManagementRouteGuard.tsx`).
