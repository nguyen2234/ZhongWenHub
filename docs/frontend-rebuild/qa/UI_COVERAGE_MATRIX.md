# UI Coverage Matrix — ZhongWenHub Full System

| Role | Module | Route | Classification | QA Status |
|---|---|---|---|---|
| **Admin** | A00–A08 | `/management/admin/dashboard`, `/users`, `/teachers`, `/roles`, `/ai-management`, `/support-requests` | **FULL REDESIGN** | **PASS** |
| **Admin** | A09 | `/management/admin/settings` | **FULL REDESIGN** | **PASS WITH FINDINGS** (P2) |
| **Admin** | A10 | `/management/admin/vip-plans` | **FULL REDESIGN** | **FAIL** (P1 input overflow) |
| **Admin** | A11 | `/management/admin/teaching-packages` | **FULL REDESIGN** | **FAIL** (P1 1280px/390px) |
| **Content Manager** | C00–C03 | `/management/content-manager/dashboard`, `/hsk-repository`, `/curriculum` | **FULL REDESIGN** | **PASS WITH FINDINGS** (C02 P1 overflow) |
| **Content Manager** | C04–C07 | `/grammar`, `/question-bank`, `/exams`, `/videos` | **PARTIAL REDESIGN** | **FAIL** (C06 P1 KPI stack) |
| **Content Manager** | C08–C11 | `/moderation`, `/issues`, `/audit-history`, `/quality-metrics` | **PARTIAL REDESIGN** | **FAIL** (P1 contrast) |
| **Teacher** | T00–T10 | `/management/teacher/*` | **FULL REDESIGN** (trừ Packages màu cũ) | **PASS WITH FINDINGS** (P1 mobile tables) |
| **Student** | S00–S14 | `/dashboard`, `/learning-path`, `/vocabulary`, `/grammar`, `/practice`, `/mock-exams`, `/homework`, `/ai-tutor`, `/videos`, `/classes`, `/profile`, `/subscription`, `/support` | **FULL REDESIGN** | **PASS** (P3 minor UX) |
| **Shared Auth** | F01 | `/login`, `/register`, `/forgot-password` | **FULL REDESIGN** | **PASS** (P3 minor UX) |
