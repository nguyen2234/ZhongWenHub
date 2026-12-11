import { afterEach, describe, expect, it } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import { getVietQrOrderGuidance, vietQrPaymentService, type VietQrOrder } from '../features/payments/vietqr/vietqr-payment.service';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; authTokenService.clearTokens(); });

const order: VietQrOrder = {
  id: 'order-1', orderCode: 'ZWHQR20261204ABCD1234', userId: 'student-1', userEmail: 's@example.test', userDisplayName: 'Learner',
  targetType: 'VIP_PLAN', targetId: 'PREMIUM', targetTitle: 'Premium', amountVnd: 120000, status: 'PENDING', bankCode: 'VCB', bankName: 'Vietcombank',
  accountNumber: '000123', accountHolder: 'ZHONGWEN HUB', transferContent: 'ZWHQR20261204ABCD1234', qrImageUrl: 'https://img.vietqr.io/image/VCB-000123-compact2.png', createdAt: '2026-12-04T00:00:00Z',
};

describe('Simple VietQR API behavior', () => {
  it('shows transfer instructions only for an unpaid order', () => {
    expect(getVietQrOrderGuidance('PENDING').showPaymentDetails).toBe(true);
    for (const status of ['AWAITING_VERIFICATION', 'RECONCILE_DUPLICATE', 'CONFIRMED', 'REFUND_REQUIRED', 'REFUNDED', 'REJECTED', 'CANCELLED']) {
      const guidance = getVietQrOrderGuidance(status);
      expect(guidance.showPaymentDetails).toBe(false);
      expect(guidance.message).toBeTruthy();
    }
    expect(getVietQrOrderGuidance('RECONCILE_DUPLICATE').message).toContain('không chuyển tiền');
  });

  it('creates a server-priced order, marks transfer only on explicit student action, and maps history', async () => {
    const requests: Array<{ url: string; method: string; body: unknown }> = [];
    globalThis.fetch = async (input, init) => {
      const method = init?.method || 'GET'; let body: unknown;
      if (typeof init?.body === 'string') body = JSON.parse(init.body);
      requests.push({ url: String(input), method, body });
      if (String(input).includes('mark-transferred')) return Response.json({ ...order, status: 'AWAITING_VERIFICATION', studentTransferredAt: '2026-12-04T00:01:00Z' });
      if (method === 'POST') return Response.json(order, { status: 201 });
      return Response.json({ items: [order], totalItems: 1, pageNumber: 1, pageSize: 20 });
    };
    const created = await vietQrPaymentService.createOrder({ targetType: 'VIP_PLAN', targetId: 'PREMIUM' });
    expect(created.amountVnd).toBe(120000);
    expect(created.qrImageUrl).toContain('img.vietqr.io');
    expect(requests[0].method).toBe('POST');
    expect(requests[0].body).toEqual({ targetType: 'VIP_PLAN', targetId: 'PREMIUM' });
    const marked = await vietQrPaymentService.markTransferred(created.id);
    expect(marked.status).toBe('AWAITING_VERIFICATION');
    expect(marked.status).not.toBe('CONFIRMED');
    const history = await vietQrPaymentService.getMyOrders(1, 20, 'AWAITING_VERIFICATION');
    expect(history.items[0].orderCode).toBe(order.orderCode);
    expect(requests[1].url).toContain('/mark-transferred');
    expect(requests[2].url).toContain('status=AWAITING_VERIFICATION');
  });

  it('uses role-scoped Teacher APIs and Admin review APIs without changing enrollment approval', async () => {
    const requests: string[] = [];
    globalThis.fetch = async (input, init) => {
      requests.push(`${init?.method || 'GET'} ${String(input)}`);
      if (String(input).endsWith('/revenue')) return Response.json({ totalConfirmedRevenueVnd: 0, confirmedOrdersCount: 0, awaitingVerificationCount: 0, pendingCount: 0, rejectedCount: 0, vipRevenueVnd: 0, teachingPackageRevenueVnd: 0 });
      if (String(input).includes('/confirm')) return Response.json({ ...order, status: 'CONFIRMED', enrollmentId: 'enrollment-1' });
      if (String(input).includes('/teacher/')) return Response.json({ items: [], totalItems: 0, pageNumber: 1, pageSize: 20 });
      return Response.json(order);
    };
    const page = await vietQrPaymentService.getTeacherOrders();
    const revenue = await vietQrPaymentService.getTeacherRevenue();
    const confirmed = await vietQrPaymentService.confirmAdminOrder(order.id, 'Đối soát thủ công');
    expect(page.items).toHaveLength(0);
    expect(revenue.teachingPackageRevenueVnd).toBe(0);
    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.enrollmentId).toBe('enrollment-1');
    expect(requests[0]).toContain('/teacher/payments/vietqr/orders');
    expect(requests[1]).toContain('/teacher/payments/vietqr/revenue');
    expect(requests[2]).toContain('/admin/payments/vietqr/orders/order-1/confirm');
  });

  it('cancels only through the student order lifecycle endpoint', async () => {
    let request: { url: string; method: string } | undefined;
    globalThis.fetch = async (input, init) => {
      request = { url: String(input), method: init?.method || 'GET' };
      return Response.json({ ...order, status: 'CANCELLED' });
    };
    const cancelled = await vietQrPaymentService.cancelOrder(order.id);
    expect(cancelled.status).toBe('CANCELLED');
    expect(request?.method).toBe('POST');
    expect(request?.url).toContain('/payments/vietqr/orders/order-1/cancel');
  });
});
