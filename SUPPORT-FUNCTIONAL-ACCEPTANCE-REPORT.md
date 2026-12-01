# SUPPORT-FUNCTIONAL-ACCEPTANCE-REPORT

- **Timestamp**: `2026-11-27T17:15:00+07:00`
- **Branch / Git HEAD SHA**: `fix/full-stack-review-integration` (`82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`)
- **Database Safety**:
  - `DEV_APPROVED_MIGRATION`: **`APPLIED`** (28/28 migrations trên `ZhongWenHub_Dev`, giữ nguyên backup `D:\Backups\ZhongWenHub_Dev_PreSync_20261127_162442.bak`).
  - `DEV_UNAUTHORIZED_WRITES`: **`ZERO`** (toàn bộ automated tests & Playwright E2E chạy cô lập trên `ZhongWenHub_Test`).

---

## 1. Gate Summary

| Gate | Verdict | Lý do / Bằng chứng |
|---|---|---|
| **`SUPPORT_CORE_FUNCTIONAL_GATE`** | **`PASS`** | Backend Build `0 Error(s)`, Unit Tests **427 / 427 PASS**, Integration Tests **117 / 117 PASS** (`ZhongWenHub_Test`), Frontend `oxlint` `0 errors` (`189 warnings`), `tsc -b` `0 errors`, Frontend Tests **525 / 525 PASS**, `vite build` PASS, Playwright E2E **38 / 38 PASS** (Support **10/10**, Learner **12/12**, Teacher + Admin **16/16** trên Desktop 1440 & Mobile 390). |
| **`SUPPORT_SECURITY_GATE`** | **`PASS`** | Đã xác minh bằng behavioral unit + integration + E2E tests: chặn Student/Teacher (`403`), chặn Support vào Admin (`403`), ẩn internal notes khỏi owner, kiểm tra quyền sở hữu ticket & attachment, giữ nguyên `SUPPORT-001` (`ClientMessageId` idempotency) & `SEC-001` (SSRF), DTO tra cứu tối thiểu không lộ hash/token/key + audit log (guard Dev Zero-Write), lọc prompt injection. |
| **`SUPPORT_INDEPENDENT_REVIEW_GATE`** | **`PASS`** | Phiên review `task-353` (`codex-review.ps1 -ReviewMode final`) trên scope 7 tệp Support Workspace trả **`verdict: PASS`** (**0 P0/P1**; ghi nhận 3 P2 hardening backlog: `SUPPORT-001` inbox filter trước `Take(150)`, `SUPPORT-002` validate role `SUPPORT`/`ADMIN` trong `AssignTicketAsync`, `SUPPORT-003` atomic SQL condition cho `ClaimTicketAsync` đa instance). |
| **`DATABASE_SYNCHRONIZATION_GATE`** | **`PASS`** | `ZhongWenHub_Dev` & `ZhongWenHub_Test` đồng bộ `28/28` migration source; EF Core pending model changes = `0`; Runtime Smoke Test `0` lỗi SQL `207`/`208`. |
| **`CLEAN_DATABASE_BOOTSTRAP_GATE`** | **`FAIL`** | **`MIG-CLEAN-001`**: Migration lịch sử `20261111173747_AddLessonVocabulariesAndNormalizedKeys` tham chiếu cột `Homograph` không chạy được từ database rỗng (`0`) — blocker cho Deployment Readiness trên DB mới tinh, không ảnh hưởng `ZhongWenHub_Dev` hiện tại. |
| **`LIVE_AI_GATE`** | **`PENDING`** | `LIVE_AI_VERIFICATION_PENDING` (chưa cấu hình API key thật; Mock provider trả trạng thái `LIVE_AI_VERIFICATION_PENDING` và không tự động thực thi thao tác). |
| **`SUPPORT_FINAL_GATE`** | **`PASS`** | Toàn bộ chức năng S01–S11, bảo mật, đồng bộ DB và Independent Review (`task-353`) đã **`PASS`** với **0 lỗi P0/P1**; đủ điều kiện đóng phạm vi phát triển Support. |
| **`SYSTEM_FINAL_GATE`** | **`BLOCKED`** | Chờ `LIVE_AI_GATE`, xử lý `MIG-CLEAN-001` (`CLEAN_DATABASE_BOOTSTRAP_GATE`) và nghiệm thu liên role toàn hệ thống. |

---

## 2. Ma trận Truy xuất Yêu cầu (`SUPPORT-ACCEPT-01`: S01–S11)

| Requirement ID | Requirement | Frontend | API | Service | Entity | Test | Evidence | Status |
|---|---|---|---|---|---|---|---|---|
| **S01** | Layout, Sidebar, Header, PortalSwitcher, Responsive | `ManagementLayout.tsx`, `PortalSwitcher.tsx`, `navigation.config.tsx`, `management.routes.tsx` | `/api/v1/auth/*`, `/api/v1/notifications/*` | `ManagementAuthService` | `ApplicationUser`, `UserNotification` | `portal-switcher-and-excel-import.test.ts`, `support-workspace-acceptance.spec.ts` (#1, #2, #3) | 5 portals, 11 routes `/management/support/*`, Desktop 1440 & Mobile 390 `scrollWidth <= innerWidth` | `IMPLEMENTED_AND_VERIFIED` |
| **S02** | Ticket Management (Query, Filter, Sort, Claim, Concurrency) | `SupportDashboardPage.tsx` | `GET /api/v1/support/tickets/query`, `POST /{id}/claim`, `PATCH /{id}/assign` | `SupportTicketService.QueryTicketsAsync`, `ClaimTicketAsync` | `SupportTicket` (`support_reports`) | `SupportWorkspaceUpgradeTests`, `SupportWorkspaceIntegrationTests` | Paging, filtering, `TicketLocks` + `409 Conflict` khi claim cạnh tranh | `IMPLEMENTED_AND_VERIFIED` |
| **S03** | Ticket Detail, Messaging, Idempotency (`SUPPORT-001`), Attachments | `TicketDetailDrawer.tsx` | `GET /{id}`, `POST /{id}/notes`, `POST /{id}/replies`, `POST/GET /{id}/attachments` | `SupportTicketService` | `SupportTicket` | `SupportAndNotificationServiceTests`, `SupportWorkspaceUpgradeTests`, `SupportWorkspaceIntegrationTests`, `support-workspace-acceptance.spec.ts` (#4) | Public vs Internal note isolation, `ClientMessageId` idempotency, attachment ownership (`403` cho non-owner) | `IMPLEMENTED_AND_VERIFIED` |
| **S04** | Workflow State Machine & Escalation | `TicketDetailDrawer.tsx`, `EscalateIssueModal.tsx` | `PATCH /{id}/status`, `POST /{id}/escalate`, `POST /{id}/resolution-response` | `SupportTicketService` | `SupportTicket`, `SupportAuditLog` | `SupportWorkspaceUpgradeTests`, `SupportWorkspaceIntegrationTests` | `AllowedTransitions` (`400` khi sai), Escalation tới `ADMIN`/`TEACHER`/`CONTENT_MANAGER` + link thông báo đúng role, Confirm/Rate/Reopen | `IMPLEMENTED_AND_VERIFIED` |
| **S05** | Support Inbox & Notifications | `SupportInboxPage.tsx`, `SupportPersonalPage.tsx` | `GET /api/v1/support/inbox`, `/api/v1/notifications/*` | `SupportTicketService.GetInboxThreadsAsync`, `NotificationService` | `SupportTicket`, `UserNotification` | `SupportWorkspaceIntegrationTests`, `support-workspace-acceptance.spec.ts` (#2) | Tái sử dụng dữ liệu ticket + thông báo thật, polling có `AbortController` | `IMPLEMENTED_AND_VERIFIED` |
| **S06** | User Lookup & Privacy / Server-side RBAC | `SupportUserLookupPage.tsx` | `GET /api/v1/support/users`, `GET /api/v1/support/users/{id}` | `SupportWorkspaceService.SearchUsersAsync`, `GetUserDetailAsync` | `ApplicationUser`, `SupportAuditLog` | `SupportWorkspaceUpgradeTests`, `SupportWorkspaceIntegrationTests` | DTO tối thiểu (không lộ `passwordHash`/`refreshToken`/`apiKey`), chặn `403` các mutation Admin, audit log an toàn Dev | `IMPLEMENTED_AND_VERIFIED` |
| **S07** | Knowledge Base & Response Templates | `SupportKnowledgeBasePage.tsx`, `SupportTemplatesPage.tsx`, `TicketDetailDrawer.tsx` | `GET/POST/PUT /knowledge-base`, `PATCH /{id}/publish`, `GET/POST/PUT /templates` | `SupportWorkspaceService` | `SupportKnowledgeArticle`, `SupportResponseTemplate` | `SupportWorkspaceUpgradeTests`, `SupportWorkspaceIntegrationTests`, `support-workspace-acceptance.spec.ts` (#2) | CRUD + publish RBAC, chèn mẫu vào composer không tự gửi | `IMPLEMENTED_AND_VERIFIED` |
| **S08** | SLA & Priority (`LOW`, `NORMAL`/`MEDIUM`, `HIGH`, `URGENT`) | `SupportDashboardPage.tsx`, `TicketDetailDrawer.tsx` | `GET /query`, `GET /metrics`, `GET /analytics` | `SupportTicketService` | `SupportTicket` | `SupportWorkspaceUpgradeTests`, `SupportWorkspaceIntegrationTests` | `FirstResponseDeadline`, `FirstRespondedAt`, `SlaDeadline`, `IsDueSoon`, `IsOverdue`, không reset SLA | `IMPLEMENTED_AND_VERIFIED` |
| **S09** | Dashboard & Analytics (Real SQL Data & Drill-down) | `SupportDashboardPage.tsx`, `SupportAnalyticsPage.tsx` | `GET /api/v1/support/analytics`, `GET /metrics` | `SupportTicketService.GetAnalyticsAsync` | `SupportTicket` | `SupportWorkspaceUpgradeTests`, `SupportWorkspaceIntegrationTests`, `support-workspace-acceptance.spec.ts` (#2) | Scope `me` vs `all`, avg first response/resolution, reopen rate, satisfaction rate, series & breakdown thật | `IMPLEMENTED_AND_VERIFIED` |
| **S10** | AI Support Assistant | `TicketDetailDrawer.tsx` | `POST /api/v1/support/tickets/{id}/ai-assist` | `SupportWorkspaceService.GenerateTicketAssistanceAsync` | `AiUsageLogs` | `SupportWorkspaceUpgradeTests`, `SupportWorkspaceIntegrationTests`, `support-workspace-acceptance.spec.ts` (#4) | Dùng `IAIProvider` + `PromptSanitizer` + `IAIUsageLogger`, read-only, trả `LIVE_AI_VERIFICATION_PENDING` khi mock | `IMPLEMENTED_AND_VERIFIED` |
| **S11** | Security, Testing & Regression | `support-workspace-acceptance.spec.ts` | Toàn bộ Support endpoints | Toàn bộ Support services | Toàn bộ Support entities | 427 Unit, 117 Integration, 525 FE, 38 E2E | Đầy đủ behavioral tests trên `ZhongWenHub_Test` (Desktop 1440 & Mobile 390) | `IMPLEMENTED_AND_VERIFIED` |

---

## 3. Warning Delta (`SUPPORT-ACCEPT-09`)

- **Baseline Freeze**: `180 warnings`, `0 errors`.
- **Hiện tại**: `189 warnings`, `0 errors` (**+9 warnings**).
- **Nguyên nhân**: Bộ `oxlint` phát hiện `11` cảnh báo (`react(set-state-in-effect)` và 1 `react-hooks(exhaustive-deps)`) trong các tệp mới thuộc `Fontend/src/management/support/` (`SupportDashboardPage.tsx`, `SupportInboxPage.tsx`, `SupportUserLookupPage.tsx`, `SupportKnowledgeBasePage.tsx`, `SupportTemplatesPage.tsx`, `SupportPersonalPage.tsx`, `TicketDetailDrawer.tsx`, `EscalateIssueModal.tsx`). Không có lỗi (`0 errors`) và không ảnh hưởng nghiệp vụ.

---

## 4. Migration Backlog (`SUPPORT-ACCEPT-10`: `MIG-CLEAN-001`)

- **ID**: `MIG-CLEAN-001`
- **Mô tả**: Migration lịch sử `20261111173747_AddLessonVocabulariesAndNormalizedKeys` thực thi câu lệnh SQL thô tham chiếu cột `Homograph`, khiến `dotnet ef database update` từ database rỗng (`0`) thất bại với SQL Error `207`.
- **Phạm vi ảnh hưởng**: Chỉ ảnh hưởng **Deployment Readiness** khi bootstrap database mới hoàn toàn từ đầu (`CLEAN_DATABASE_BOOTSTRAP_GATE: FAIL`). Không ảnh hưởng `ZhongWenHub_Dev` hoặc `ZhongWenHub_Test` hiện tại (đã vượt qua mốc `20261111173747` và đồng bộ 28/28).
- **Phương án xử lý đề xuất (System Integration / Deployment)**: Không sửa historical migration đã áp dụng trên Dev/Test; tạo baseline/DACPAC hoặc conditional guard script riêng cho quy trình triển khai database mới ở giai đoạn Deployment.

---

## 5. Bằng chứng Kiểm thử Thực thi (`SUPPORT-ACCEPT-11`)

- **Backend Build**: `dotnet build Backend/src/Api/ZhongWenHub.Api.csproj` → `0 Warning(s), 0 Error(s)` (exit `0`).
- **Backend Unit Tests**: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj` → **427 / 427 PASS** (12s, exit `0`).
- **Backend Integration Tests (`ZhongWenHub_Test`)**: `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj` → **117 / 117 PASS** (55s, exit `0`), bao gồm `SupportLifecycle_Concurrency_Privacy_Attachments_KbTemplates_AndAi_WorkEndToEnd`.
- **Frontend `oxlint`**: `cd Fontend; bun run lint` → `0 errors`, `189 warnings` (exit `0`).
- **Frontend `tsc -b`**: `cd Fontend; npx tsc -b` → `0 errors` (exit `0`).
- **Frontend Unit Tests**: `cd Fontend; bun test src/tests` → **525 / 525 PASS** (61 files, 5,229 assertions, 6.82s, exit `0`).
- **Frontend `vite build`**: `cd Fontend; bunx vite build` → **PASS** (2.55s, exit `0`).
- **Playwright E2E (`ZhongWenHub_Test`)**:
  - `support-workspace-acceptance.spec.ts`: **10 / 10 PASS** (56.5s, Desktop 1440 & Mobile 390, gồm vòng đời ticket UI, template & AI Assist).
  - `learner-workspace-acceptance.spec.ts` & `teacher-workspace-acceptance.spec.ts` (kèm Admin Dashboard regression): **28 / 28 PASS** (12 Learner + 16 Teacher/Admin).
- **EF Core Pending Model Changes**: `0` pending changes (exit `0`).
- **Git Diff Check**: `git diff --check` exit `0`.
