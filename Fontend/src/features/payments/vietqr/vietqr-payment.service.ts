import { httpClient } from '../../../core/api/client/http-client';
import type { PagedResponse } from '../../../types/api/common.dto';

export type VietQrOrderStatus = 'PENDING' | 'AWAITING_VERIFICATION' | 'RECONCILE_DUPLICATE' | 'CONFIRMED' | 'REJECTED' | 'REFUND_REQUIRED' | 'REFUNDED' | 'CANCELLED' | 'EXPIRED' | string;
export interface VietQrBankConfig {
  bankCode: string; bankName: string; accountNumber: string; accountHolder: string; qrTemplate: string; isConfigured: boolean;
}
export interface VietQrOrder {
  id: string; orderCode: string; userId: string; userEmail: string; userDisplayName: string;
  targetType: 'VIP_PLAN' | 'TEACHING_PACKAGE' | string; targetId: string; targetTitle: string;
  teacherId?: string | null; enrollmentId?: string | null; amountVnd: number; status: VietQrOrderStatus; paymentMethod?: string; durationMonths?: number;
  bankCode: string; bankName: string; accountNumber: string; accountHolder: string; transferContent: string;
  qrImageUrl: string; studentTransferredAt?: string | null; expiresAt?: string | null; studentNote?: string | null;
  reviewedByAdminId?: string | null; reviewedAt?: string | null; adminNote?: string | null;
  bankTransactionReference?: string | null; refundReference?: string | null;
  refundedByAdminId?: string | null; refundedAt?: string | null; refundNote?: string | null;
  walletTransactionId?: string | null; createdAt: string; updatedAt?: string | null;
}
export interface VietQrRevenue {
  totalConfirmedRevenueVnd: number; confirmedOrdersCount: number; awaitingVerificationCount: number;
  pendingCount: number; rejectedCount: number;
  refundRequiredCount?: number; refundRequiredAmountVnd?: number;
  refundedCount?: number; refundedAmountVnd?: number;
  reconcileDuplicateCount?: number; reconcileDuplicateAmountVnd?: number;
  vipRevenueVnd: number; teachingPackageRevenueVnd: number;
}
export interface CreateVietQrOrder { targetType: 'VIP_PLAN' | 'TEACHING_PACKAGE' | 'WALLET_TOPUP'; targetId: string; amountVnd?: number; studentNote?: string; paymentMethod?: 'QR' | 'WALLET'; durationMonths?: number; idempotencyKey?: string }

export const vietQrPaymentService = {
  getPublicBankConfig: () => httpClient.get<VietQrBankConfig>('/payments/vietqr/bank-config'),
  createOrder: (payload: CreateVietQrOrder) => httpClient.post<VietQrOrder>('/payments/vietqr/orders', payload),
  markTransferred: (id: string, studentNote?: string) => httpClient.post<VietQrOrder>(`/payments/vietqr/orders/${encodeURIComponent(id)}/mark-transferred`, { studentNote: studentNote || null }),
  cancelOrder: (id: string) => httpClient.post<VietQrOrder>(`/payments/vietqr/orders/${encodeURIComponent(id)}/cancel`, {}),
  getMyOrder: (id: string) => httpClient.get<VietQrOrder>(`/payments/vietqr/orders/me/${encodeURIComponent(id)}`),
  getMyOrders: (page = 1, pageSize = 20, status?: string) => httpClient.get<PagedResponse<VietQrOrder>>(`/payments/vietqr/orders/me?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ''}`),
  getAdminBankConfig: () => httpClient.get<VietQrBankConfig>('/admin/payments/vietqr/bank-config'),
  updateAdminBankConfig: (payload: Omit<VietQrBankConfig, 'isConfigured'>) => httpClient.put<VietQrBankConfig>('/admin/payments/vietqr/bank-config', payload),
  getAdminOrders: (page = 1, pageSize = 20, status?: string, targetType?: string, search?: string) => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (status) params.set('status', status); if (targetType) params.set('targetType', targetType); if (search) params.set('search', search);
    return httpClient.get<PagedResponse<VietQrOrder>>(`/admin/payments/vietqr/orders?${params}`);
  },
  getAdminOrder: (id: string) => httpClient.get<VietQrOrder>(`/admin/payments/vietqr/orders/${encodeURIComponent(id)}`),
  confirmAdminOrder: (id: string, bankTransactionReference: string, adminNote?: string, confirmedAmountVnd?: number) => httpClient.post<VietQrOrder>(`/admin/payments/vietqr/orders/${encodeURIComponent(id)}/confirm`, { bankTransactionReference, adminNote: adminNote || null, confirmedAmountVnd }),
  rejectAdminOrder: (id: string, adminNote?: string) => httpClient.post<VietQrOrder>(`/admin/payments/vietqr/orders/${encodeURIComponent(id)}/reject`, { adminNote: adminNote || null }),
  reconcileDuplicateCancel: (id: string, adminNote?: string) => httpClient.post<VietQrOrder>(`/admin/payments/vietqr/orders/${encodeURIComponent(id)}/reconcile-cancel`, { adminNote: adminNote || null }),
  reconcileDuplicateToRefundRequired: (id: string, bankTransactionReference: string, adminNote?: string) => httpClient.post<VietQrOrder>(`/admin/payments/vietqr/orders/${encodeURIComponent(id)}/reconcile-refund-required`, { bankTransactionReference, adminNote: adminNote || null }),
  refundAdminOrder: (id: string, refundReference: string, refundNote?: string) => httpClient.post<VietQrOrder>(`/admin/payments/vietqr/orders/${encodeURIComponent(id)}/refund`, { refundReference, refundNote: refundNote || null }),
  getAdminRevenue: () => httpClient.get<VietQrRevenue>('/admin/payments/vietqr/revenue'),
  getTeacherOrders: (page = 1, pageSize = 20, status?: string) => httpClient.get<PagedResponse<VietQrOrder>>(`/teacher/payments/vietqr/orders?page=${page}&pageSize=${pageSize}${status ? `&status=${encodeURIComponent(status)}` : ''}`),
  getTeacherRevenue: () => httpClient.get<VietQrRevenue>('/teacher/payments/vietqr/revenue'),
};

export const formatVnd = (value: number) => `${new Intl.NumberFormat('vi-VN').format(value)} ₫`;
export const vietQrStatusLabel: Record<string, string> = { PENDING: 'Chờ chuyển khoản', AWAITING_VERIFICATION: 'Chờ xác minh', RECONCILE_DUPLICATE: 'Chờ đối soát trùng', CONFIRMED: 'Đã xác nhận', REJECTED: 'Bị từ chối', REFUND_REQUIRED: 'Chờ hoàn tiền', REFUNDED: 'Đã hoàn tiền', CANCELLED: 'Đã hủy', EXPIRED: 'Hết hạn' };

export function getVietQrOrderGuidance(status: VietQrOrderStatus): { showPaymentDetails: boolean; message: string | null } {
  switch (status) {
    case 'PENDING': return { showPaymentDetails: true, message: null };
    case 'AWAITING_VERIFICATION': return { showPaymentDetails: false, message: 'SePay đã nhận giao dịch. Hệ thống đang hoàn tất cập nhật dịch vụ.' };
    case 'RECONCILE_DUPLICATE': return { showPaymentDetails: false, message: 'Đơn đang được Admin đối soát trùng. Vui lòng không chuyển tiền theo thông tin của đơn này; Admin sẽ cập nhật kết quả tại lịch sử thanh toán.' };
    case 'CONFIRMED': return { showPaymentDetails: false, message: 'Thanh toán đã hoàn tất và quyền lợi đã được cập nhật.' };
    case 'EXPIRED': return { showPaymentDetails: false, message: 'Đơn đã tự hết hạn sau 30 phút. Nếu đã chuyển tiền, giao dịch được đưa vào đối soát.' };
    case 'REFUND_REQUIRED': return { showPaymentDetails: false, message: 'Khoản thanh toán đang chờ Admin hoàn tiền thủ công.' };
    case 'REFUNDED': return { showPaymentDetails: false, message: 'Khoản thanh toán đã được hoàn tiền.' };
    case 'REJECTED': return { showPaymentDetails: false, message: 'Đơn thanh toán đã bị từ chối. Hãy xem ghi chú xử lý trước khi tạo đơn mới.' };
    case 'CANCELLED': return { showPaymentDetails: false, message: 'Đơn thanh toán đã đóng và không còn nhận chuyển khoản.' };
    default: return { showPaymentDetails: false, message: 'Đơn thanh toán đang ở trạng thái không thể chuyển khoản.' };
  }
}
