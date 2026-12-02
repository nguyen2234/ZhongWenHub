# Route Inventory — ZhongWenHub

## Public / Auth (`auth.routes.tsx`)
- `/login`, `/register`, `/forgot-password`, `/reset-password`

## Student (`student.routes.tsx`, guard: `ProtectedRoute`)
- `/dashboard`, `/learning-path`, `/lessons/:lessonId`, `/vocabulary`, `/grammar`, `/practice`, `/mock-exams`, `/games`, `/videos`, `/videos/:id`, `/classes`, `/packages`, `/homework`, `/homework/:assignmentId`, `/ai-tutor`, `/ai-live`, `/ai-writing`, `/ai-analytics`, `/diagnostic-assessment`, `/results`, `/achievements`, `/leaderboard`, `/profile`, `/settings`, `/subscription`, `/support`

## Management (`management.routes.tsx`, guard: `ManagementRouteGuard`)
- **Admin (`ADMIN`):** `/management/admin/dashboard`, `/users`, `/users/:id`, `/users/:id/edit`, `/teachers`, `/roles`, `/ai-management`, `/support-requests`, `/vip-plans`, `/teaching-packages`, `/settings`
- **Content Manager (`CONTENT_MANAGER`, `ADMIN`):** `/management/content-manager/dashboard`, `/hsk-repository`, `/curriculum`, `/curriculum/lessons/:lessonId/edit`, `/grammar`, `/question-bank`, `/exams`, `/videos`, `/moderation`, `/issues`, `/audit-history`, `/quality-metrics`
- **Teacher (`TEACHER`, `ADMIN`):** `/management/teacher/dashboard`, `/classes`, `/classes/:classId`, `/lessons`, `/assignments`, `/grading`, `/students`, `/students/:studentId`, `/calendar`, `/packages`, `/ai-analytics`, `/support`, `/settings`
