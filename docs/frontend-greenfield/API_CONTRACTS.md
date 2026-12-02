# API Contracts — ZhongWenHub (`/api/v1`)

- **Auth:** `POST /auth/login`, `POST /auth/register`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`
- **Admin:** `GET /admin/dashboard/stats`, `GET/POST/PUT/PATCH /admin/users/*`, `GET/POST/PATCH /admin/teachers/*`, `GET/PUT /admin/users/roles`, `GET/PUT /admin/operations/ai-config`, `GET /admin/operations/ai-stats`, `GET/POST /admin/operations/support-requests/*`, `GET/PUT /admin/operations/settings`, `GET/PUT /admin/operations/vip-plans`, `GET/PATCH /admin/operations/teaching-packages/*`
- **Content Manager:** `/content/*`, `/question-bank/*`, `/exams/*`, `/videos/manage/*`, `/content/moderation/*`, `/content/issues/*`, `/content/audit/*`, `/content/quality/*`
- **Teacher:** `/teacher/dashboard`, `/teacher/classes/*`, `/teacher/lessons/*`, `/teacher/assignments/*`, `/teacher/submissions/*`, `/teacher/students/*`, `/teacher/calendar/*`, `/teacher/packages/*`, `/teacher/ai-analytics`
- **Student:** `/learning/me`, `/learning/path`, `/lessons/*`, `/vocabulary/*`, `/grammar/*`, `/practice/*`, `/mock-exams/*`, `/homework/*`, `/ai-tutor/*`, `/ai-speaking/*`, `/videos/*`, `/subscriptions/*`, `/support/tickets/*`, `/notifications/*`
