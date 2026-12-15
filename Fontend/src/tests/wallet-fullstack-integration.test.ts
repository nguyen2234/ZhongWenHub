import { afterEach, describe, expect, it } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import { walletService } from '../features/wallet/services/wallet.service';
import { adminWalletService } from '../management/admin/users/services/admin-wallet.service';
import { safeCompanionRoute } from '../features/dashboard/learning-companion.service';
import { authService } from '../features/auth/services/authService';
import { resolveSafeAvatarUrl } from '../features/auth/services/avatar-url';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; authTokenService.clearTokens(); });

describe('Wallet, admin ledger, and companion Backend contracts', () => {
  it('maps real summary and paged transaction DTOs without deriving values in the client', async () => {
    const requests: string[] = [];
    globalThis.fetch = async (input) => {
      const url = String(input); requests.push(url);
      if (url.includes('/wallet/me/transactions')) return new Response(JSON.stringify({ items: [{ id: 'tx-1', walletId: 'w-1', transactionType: 'DEPOSIT', status: 'COMPLETED', amount: 125000, balanceBefore: 0, balanceAfter: 125000, referenceCode: 'ref-1', paymentProvider: null, reason: 'Nạp', createdAt: '2026-12-03T01:00:00Z', expiresAt: null, completedAt: '2026-12-03T01:01:00Z' }], totalItems: 1, pageNumber: 2, pageSize: 10 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({ walletId: 'w-1', balanceVnd: 125000, currency: 'VND', totalDepositedVnd: 125000, totalSpentVnd: 0, pendingDepositsCount: 0, hasConfiguredPaymentProvider: false, configuredPaymentProvider: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const summary = await walletService.getMyWallet();
    const page = await walletService.getMyTransactions({ page: 2, pageSize: 10, status: 'COMPLETED' });
    expect(summary.balanceVnd).toBe(125000);
    expect(summary.totalDepositedVnd).toBe(125000);
    expect(page.items[0].balanceAfter).toBe(125000);
    expect(page.pageNumber).toBe(2);
    expect(requests[1]).toContain('page=2');
    expect(requests[1]).toContain('status=COMPLETED');
  });

  it('uses Admin wallet transaction and reconciliation contracts with actual paging metadata', async () => {
    const requests: string[] = [];
    globalThis.fetch = async (input) => {
      requests.push(String(input));
      const payload = String(input).includes('reconciliation')
        ? { totalWalletsChecked: 1, balancedCount: 1, mismatchedCount: 0, checkedAtUtc: '2026-12-03T00:00:00Z', items: [] }
        : { items: [], totalItems: 0, pageNumber: 3, pageSize: 20 };
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const page = await adminWalletService.getTransactions({ page: 3, transactionType: 'ADMIN_ADJUST' });
    const report = await adminWalletService.getReconciliation();
    expect(page.pageNumber).toBe(3);
    expect(report.balancedCount).toBe(1);
    expect(requests[0]).toContain('transactionType=ADMIN_ADJUST');
    expect(requests[1]).toContain('/admin/wallet/reconciliation');
  });

  it('allows only known internal companion routes and normalizes the supported class route', () => {
    expect(safeCompanionRoute('/lesson/focus?id=lesson-123')).toBe('/lesson?id=lesson-123');
    expect(safeCompanionRoute('/lesson?id=lesson-123')).toBe('/lesson?id=lesson-123');
    expect(safeCompanionRoute('/lesson/lesson-123/focus')).toBe('/lesson?id=lesson-123');
    expect(safeCompanionRoute('/vocabulary?mode=flashcard')).toBe('/vocabulary?mode=flashcard');
    expect(safeCompanionRoute('/my-classes')).toBe('/classes');
    expect(safeCompanionRoute('https://evil.example/collect')).toBeNull();
    expect(safeCompanionRoute('//evil.example/collect')).toBeNull();
    expect(safeCompanionRoute('/management/admin/users')).toBeNull();
    expect(safeCompanionRoute('/lesson/focus?id=javascript:alert(1)')).toBeNull();
  });

  it('uploads only supported avatar files as multipart and maps the server-owned avatar URL', async () => {
    let requestBody: BodyInit | null | undefined;
    let requestHeaders: Headers | undefined;
    let requestUrl = '';
    globalThis.fetch = async (input, init) => {
      requestUrl = String(input); requestBody = init?.body; requestHeaders = new Headers(init?.headers);
      return new Response(JSON.stringify({ id: 'user-1', username: 'learner', email: 'learner@example.test', displayName: 'Learner', roles: ['STUDENT'], avatarUrl: '/uploads/avatars/user-1/image.png' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    authTokenService.setSession({ accessToken: 'in-memory-test-token' });
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])], 'avatar.png', { type: 'image/png' });
    const user = await authService.uploadAvatar(png);
    expect(requestUrl).toContain('/auth/me/avatar');
    expect(requestBody instanceof FormData).toBe(true);
    expect(requestHeaders?.has('content-type')).toBe(false);
    expect(user.avatarUrl).toBe('/uploads/avatars/user-1/image.png');
    expect(resolveSafeAvatarUrl('javascript:alert(1)')).toBeNull();
    expect(resolveSafeAvatarUrl('//evil.example/avatar.png')).toBeNull();
  });
});
