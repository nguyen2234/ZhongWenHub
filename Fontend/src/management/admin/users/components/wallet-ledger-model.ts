import type { WalletTransactionItem } from '../types/user.types';

export type WalletLedgerType = 'ALL' | 'CREDIT' | 'DEBIT' | 'SUBSCRIPTION_PURCHASE';
export type WalletLedgerPeriod = 'ALL' | '30D' | '7D';

export function summarizeWalletTransactions(transactions: WalletTransactionItem[]) {
  return transactions.reduce((totals, transaction) => {
    if (transaction.amount > 0) totals.credited += transaction.amount;
    if (transaction.amount < 0) totals.debited += Math.abs(transaction.amount);
    return totals;
  }, { credited: 0, debited: 0 });
}

export function filterWalletTransactions(
  transactions: WalletTransactionItem[],
  type: WalletLedgerType,
  period: WalletLedgerPeriod,
  query: string,
  now = Date.now(),
) {
  const normalizedQuery = query.trim().toLocaleLowerCase('vi');
  const cutoff = period === '7D' ? now - 7 * 24 * 60 * 60 * 1000 : period === '30D' ? now - 30 * 24 * 60 * 60 * 1000 : null;

  return transactions.filter((transaction) => {
    if (type === 'CREDIT' && transaction.amount <= 0) return false;
    if (type === 'DEBIT' && transaction.amount >= 0) return false;
    if (type === 'SUBSCRIPTION_PURCHASE' && transaction.transactionType !== 'SUBSCRIPTION_PURCHASE') return false;
    if (cutoff !== null) {
      const timestamp = new Date(transaction.createdAt).getTime();
      if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > now) return false;
    }
    if (normalizedQuery && !`${transaction.reason} ${transaction.transactionType} ${transaction.id}`.toLocaleLowerCase('vi').includes(normalizedQuery)) return false;
    return true;
  });
}

export function walletTransactionLabel(transaction: WalletTransactionItem): string {
  if (transaction.transactionType === 'SUBSCRIPTION_PURCHASE') return 'Mua gói VIP';
  if (transaction.transactionType === 'ADMIN_ADJUST') return transaction.amount >= 0 ? 'Điều chỉnh tăng' : 'Điều chỉnh giảm';
  return transaction.transactionType.replaceAll('_', ' ').toLocaleLowerCase('vi');
}
