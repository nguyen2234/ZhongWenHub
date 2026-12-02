# SUPPORT-WORKSPACE-AUDIT

- **Timestamp**: `2026-11-27T13:58:00+07:00`
- **Branch / HEAD**: `fix/full-stack-review-integration` (`82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`)
- **Database Safety**: `ZhongWenHub_Dev` Zero-Write preserved; `ZhongWenHub_Test` has 26 migrations applied.

---

## 1. Thành phần hiện có

| Thành phần | File hiện tại | Trạng thái Audit |
|---|---|---|
| **Entity** | [SupportTicket.cs](file:///d:/ZhongWenHub/Backend/src/Data/Entities/SupportTicket.cs) (`support_reports`) | Có `TicketCode`, `StudentId`, `Subject`, `Description`, `Category`, `Priority`, `Status` (`NEW, IN_PROGRESS, WAITING_STUDENT, RESOLVED, CLOSED`), `AssigneeId`, `AssigneeName`, `SlaDeadline`, `ContentIssueId`, `NotesJson`, `HistoryJson`. Thiếu: `RequesterRole`, `FirstResponseDeadline`, `FirstRespondedAt`, `ResolvedAt`, `EscalatedToRole`, `EscalationReason`, `EscalatedAt`, `EscalatedById`, `ReopenCount`, `CustomerRating`, `CustomerFeedback`, `AttachmentsJson`. |
| **Backend Service** | [SupportTicketService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Support/SupportTicketService.cs), [ISupportTicketService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Support/ISupportTicketService.cs) | Đã có `CreateTicketAsync`, `GetMyTicketsAsync`, `GetAllTicketsAsync`, `UpdateStatusAsync`, `AddNoteAsync`, `ReplyAsOwnerAsync` (đã có `TicketLocks` + `ClientMessageId` idempotency `SUPPORT-001`), `AssignTicketAsync`, `GetMetricsAsync`. |
| **Controller & RBAC** | [SupportTicketsController.cs](file:///d:/ZhongWenHub/Backend/src/Api/Controllers/SupportTicketsController.cs) | Dùng `[Authorize(Policy = PolicyConstants.SupportAccess)]` (`ADMIN`, `SUPPORT`). Thiếu endpoint chi tiết ticket (`GET /{id}`), claim/concurrency-safe assign, escalation, requester confirm/reopen/rate, attachments, inbox, user lookup, KB/templates, analytics, AI assistant. |
| **Frontend Layout & Nav** | [ManagementLayout.tsx](file:///d:/ZhongWenHub/Fontend/src/layouts/ManagementLayout.tsx), [navigation.config.tsx](file:///d:/ZhongWenHub/Fontend/src/management/shared/config/navigation.config.tsx), [PortalSwitcher.tsx](file:///d:/ZhongWenHub/Fontend/src/management/shared/components/PortalSwitcher.tsx), [management.routes.tsx](file:///d:/ZhongWenHub/Fontend/src/app/router/management.routes.tsx) | `ManagementRouteGuard` cho phép `['SUPPORT', 'ADMIN']` vào `/management/support/*`. Tuy nhiên `PortalSwitcher` thiếu portal `SUPPORT`, `SUPPORT_NAV_GROUPS` chỉ có 2 item trỏ cùng `/management/support/dashboard` với `badge: 3` cứng, và router chỉ có `dashboard` + `tickets` cùng render `SupportDashboardPage`. |
| **Frontend Support UI** | [SupportDashboardPage.tsx](file:///d:/ZhongWenHub/Fontend/src/management/support/pages/SupportDashboardPage.tsx), [TicketDetailDrawer.tsx](file:///d:/ZhongWenHub/Fontend/src/management/support/components/TicketDetailDrawer.tsx), [EscalateIssueModal.tsx](file:///d:/ZhongWenHub/Fontend/src/management/support/components/EscalateIssueModal.tsx), [support-ticket.service.ts](file:///d:/ZhongWenHub/Fontend/src/management/support/services/support-ticket.service.ts) | `SupportDashboardPage` có bảng lọc cơ bản + drawer. `escalateToContentManagerAsync` đang gọi `contentIssuesService.createIssue` (localStorage/mock phía Content Manager) thay vì backend escalation thật; `avgResolutionHours` và `satisfactionRate` chưa có từ backend. |
| **AI Governance** | [IAIProvider.cs](file:///d:/ZhongWenHub/Backend/src/Business/AITutor/IAIProvider.cs), [ConfigurableAIProvider.cs](file:///d:/ZhongWenHub/Backend/src/Business/AITutor/ConfigurableAIProvider.cs), [EfAIUsageLogger.cs](file:///d:/ZhongWenHub/Backend/src/Business/AITutor/EfAIUsageLogger.cs), [PromptSanitizer.cs](file:///d:/ZhongWenHub/Backend/src/Business/AITutor/PromptSanitizer.cs) | Sẵn sàng tái sử dụng `IAIProvider` + `IAIUsageLogger` + `PromptSanitizer` cho `S10` (không tạo provider router mới). |

---

## 2. Lỗ hổng & Chức năng thiếu (S01–S11)

1. **S01 (Layout & Navigation)**: Thiếu portal `SUPPORT` trong `PortalSwitcher`, thiếu đầy đủ 11 mục sidebar (Tổng quan, Hỗ trợ khách hàng, Tra cứu & Kiến thức, Báo cáo, Cá nhân), thiếu live badge & thông báo/cài đặt trong `/management/support/*`.
2. **S02 (Ticket Management)**: `GetAllTicketsAsync` thiếu phân trang server-side, sắp xếp, lọc `unassignedOnly`, `assignedToMe`, `escalatedOnly`, `requesterRole`, `assigneeId`, `fromDate/toDate`; `AssignTicketAsync` thiếu `TicketLocks` và kiểm tra claim cạnh tranh (`ClaimTicketAsync`).
3. **S03 (Messaging & Attachments)**: Thiếu endpoint `GET /api/v1/support/tickets/{id}`, thiếu upload/download file đính kèm có kiểm tra kích thước, định dạng và quyền truy cập theo ticket; `AddNoteAsync` cần `TicketLocks` đồng bộ với `ReplyAsOwnerAsync`.
4. **S04 (Workflow & Escalation)**: Chưa có state-transition matrix kiểm tra ở Backend (`NEW/OPEN -> IN_PROGRESS -> WAITING_CUSTOMER/WAITING_STUDENT -> ESCALATED -> RESOLVED -> CLOSED -> REOPENED`), chưa có backend Escalation thật (lên `ADMIN`, `CONTENT_MANAGER`, `TEACHER`), chưa có requester confirm/rate/reopen.
5. **S05 (Support Inbox & Notification)**: Chưa có màn hình/endpoint hộp thư tổng hợp hội thoại SupportTicket + unread/read state + polling có kiểm soát (`AbortController`).
6. **S06 (User Lookup)**: Chưa có endpoint & UI tra cứu người dùng với DTO tối thiểu + audit log (`SupportAuditLog` hoặc `AiUsageLogs`/audit table) + chặn dữ liệu nhạy cảm.
7. **S07 (Knowledge Base & Templates)**: Chưa có `SupportKnowledgeArticle`, `SupportResponseTemplate` và API/UI tìm kiếm, lọc danh mục, soạn mẫu phản hồi (chèn vào composer, không tự gửi).
8. **S08 (SLA & Priority)**: Cần chuẩn hóa hỗ trợ `NORMAL` ↔ `MEDIUM` tương thích ngược, bổ sung `FirstResponseDeadline`, `FirstRespondedAt`, cảnh báo sắp quá hạn (`DueSoon`) và quá hạn (`Overdue`), không reset SLA tùy tiện.
9. **S09 (Dashboard & Analytics)**: Cần endpoint analytics thật (thời gian phản hồi TB, thời gian giải quyết TB, tỷ lệ mở lại, mức độ hài lòng, chuỗi thời gian, phân bố danh mục/trạng thái/ưu tiên, phạm vi cá nhân vs toàn đội).
10. **S10 (AI Support Assistant)**: Chưa có service/endpoint AI hỗ trợ tóm tắt, gợi ý danh mục/ưu tiên/KB/hướng xử lý/soạn thảo phản hồi dùng `IAIProvider` + `PromptSanitizer` + `IAIUsageLogger` (read-only, xác nhận trước khi áp dụng).
11. **S11 (Security & Testing)**: Cần unit tests, integration tests (`ZhongWenHub_Test`) và Playwright E2E `support-workspace-acceptance.spec.ts` (Desktop 1440 & Mobile 390).
