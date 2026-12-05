# Simple VietQR Payment API Contract (for Codex Cloud Frontend)

- **Branch:** `feat/simple-vietqr-payment`
- **Migration:** `20261204140622_AddSimpleVietQrPayment` (`vietqr_payment_orders` table)
- **Scope:** Manual VietQR bank transfer + Admin statement verification (no webhook, no payOS, no commission, no withdrawal).

## 1. Student Endpoints (`StudentAccess`)
- `GET /api/v1/payments/vietqr/bank-config` (Authenticated)
  - Response: `{ bankCode, bankName, accountNumber, accountHolder, qrTemplate, isConfigured }`
- `POST /api/v1/payments/vietqr/orders`
  - Body: `{ targetType: "VIP_PLAN" | "TEACHING_PACKAGE", targetId: string, studentNote?: string }`
  - Note: Server computes `amountVnd` from `SubscriptionPlan.PriceVnd` or `TeachingPackage.FeeVnd` and generates unique `orderCode` + `qrImageUrl`.
  - Response (`201 Created`): `VietQrOrderDto`
- `POST /api/v1/payments/vietqr/orders/{orderId}/mark-transferred`
  - Body: `{ studentNote?: string }`
  - Effect: Only `PENDING` orders can be reported; sets `status = "AWAITING_VERIFICATION"` and `studentTransferredAt`. Reconciliation, reviewed, and closed orders cannot be submitted again.
- `GET /api/v1/payments/vietqr/orders/me?page=1&pageSize=20&status=`
  - Response: `PagedResponse<VietQrOrderDto>`
- `GET /api/v1/payments/vietqr/orders/me/{orderId}`
  - Response: `VietQrOrderDto`

## 2. Admin Endpoints (`AdminAccess`)
- `GET /api/v1/admin/payments/vietqr/bank-config`
- `PUT /api/v1/admin/payments/vietqr/bank-config`
  - Body: `{ bankCode, bankName, accountNumber, accountHolder, qrTemplate? }`
- `GET /api/v1/admin/payments/vietqr/orders?page=1&pageSize=20&status=&targetType=&search=`
- `GET /api/v1/admin/payments/vietqr/orders/{orderId}`
- `POST /api/v1/admin/payments/vietqr/orders/{orderId}/confirm`
  - Body: `{ bankTransactionReference: string, adminNote?: string }` (`bankTransactionReference` is required and unique across all orders)
  - Effect: Confirms a received transfer, activates VIP or creates `PENDING` `TeachingPackageEnrollment`, and records `Amount = 0` `WalletTransaction` (`VIETQR_VIP_PAYMENT` / `VIETQR_PACKAGE_PAYMENT`) + `AuthAuditRecord`. An older order that predates a same-plan VIP grant is routed to `REFUND_REQUIRED` to prevent duplicate terms. A second confirmed teaching-package order is also routed to `REFUND_REQUIRED` without creating another enrollment.
- `POST /api/v1/admin/payments/vietqr/orders/{orderId}/reconcile-cancel`
  - Body: `{ adminNote?: string }`
  - Effect: Only `RECONCILE_DUPLICATE` orders can be closed as `CANCELLED` after Admin verifies no money was received; records an audit event.
- `POST /api/v1/admin/payments/vietqr/orders/{orderId}/reconcile-refund-required`
  - Body: `{ bankTransactionReference: string, adminNote?: string }`
  - Effect: Only `RECONCILE_DUPLICATE` orders can move to `REFUND_REQUIRED` after Admin verifies a distinct bank transfer; the unique bank reference is recorded and an audit event is written. Admin then uses the normal manual refund endpoint.
- `POST /api/v1/admin/payments/vietqr/orders/{orderId}/reject`
  - Body: `{ adminNote?: string }`
- `POST /api/v1/admin/payments/vietqr/orders/{orderId}/refund`
  - Body: `{ refundReference: string, refundNote?: string }` (`refundReference` is required and unique; only allowed when `status == "REFUND_REQUIRED"`, e.g. after Teacher rejects a paid enrollment)
  - Effect: Marks `REFUNDED`, records `refundedByAdminId`, `refundedAt`, `refundReference`, and `AuthAuditRecord`.
- `GET /api/v1/admin/payments/vietqr/revenue`
  - Response includes `{ reconcileDuplicateCount, reconcileDuplicateAmountVnd }` alongside order/revenue totals. `totalConfirmedRevenueVnd` excludes `RECONCILE_DUPLICATE`, `REFUND_REQUIRED`, and `REFUNDED` orders.

## 3. Teacher Endpoints (`TeacherAccess`)
- `GET /api/v1/teacher/payments/vietqr/orders?page=1&pageSize=20&status=`
  - Scoped to `TEACHING_PACKAGE` orders where `teacherId == currentUserId`.
- `GET /api/v1/teacher/payments/vietqr/revenue`
  - Scoped to `TEACHING_PACKAGE` revenue where `teacherId == currentUserId`.
