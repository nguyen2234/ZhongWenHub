import { describe, expect, it } from 'bun:test';
import type { WalletTransactionItem } from '../management/admin/users/types/user.types';
import { filterWalletTransactions, summarizeWalletTransactions, walletTransactionLabel } from '../management/admin/users/components/wallet-ledger-model';

const now = Date.parse('2026-12-03T12:00:00.000Z');
const records: WalletTransactionItem[] = [
  { id: 'adjust-in', amount: 100000, balanceBefore: 0, balanceAfter: 100000, transactionType: 'ADMIN_ADJUST', reason: 'Hỗ trợ học viên', createdAt: '2026-12-02T12:00:00.000Z', createdAtFormatted: '' },
  { id: 'vip-buy', amount: -50000, balanceBefore: 100000, balanceAfter: 50000, transactionType: 'SUBSCRIPTION_PURCHASE', reason: 'Basic · 1 tháng', createdAt: '2026-11-20T12:00:00.000Z', createdAtFormatted: '' },
  { id: 'old-out', amount: -5000, balanceBefore: 50000, balanceAfter: 45000, transactionType: 'ADMIN_ADJUST', reason: 'Điều chỉnh cũ', createdAt: '2026-09-01T12:00:00.000Z', createdAtFormatted: '' },
];

describe('Admin wallet ledger view model', () => {
  it('summarizes only signed ledger amounts and does not invent payment states', () => {
    expect(summarizeWalletTransactions(records)).toEqual({ credited: 100000, debited: 55000 });
    expect(walletTransactionLabel(records[0])).toBe('Điều chỉnh tăng');
    expect(walletTransactionLabel(records[1])).toBe('Mua gói VIP');
  });

  it('filters transaction type, text and time interval from returned records', () => {
    expect(filterWalletTransactions(records, 'CREDIT', 'ALL', '')).toEqual([records[0]]);
    expect(filterWalletTransactions(records, 'SUBSCRIPTION_PURCHASE', 'ALL', '')).toEqual([records[1]]);
    expect(filterWalletTransactions(records, 'ALL', '7D', '', now)).toEqual([records[0]]);
    expect(filterWalletTransactions(records, 'ALL', 'ALL', 'basic')).toEqual([records[1]]);
  });
});
