import { httpClient } from '../../../../core/api/client/http-client';
import type { WalletPage } from '../../../../features/wallet/services/wallet.service';

export interface AdminWalletTransaction {
  id: string;
  walletId: string;
  userId: string;
  userEmail: string;
  userDisplayName: string;
  transactionType: string;
  status: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceCode: string | null;
  paymentProvider: string | null;
  providerTransactionId: string | null;
  reason: string;
  performedByAdminId: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface AdminWalletAuditLog {
  id: string;
  actorId: string | null;
  targetUserId: string | null;
  targetUserEmail: string;
  transactionId: string | null;
  action: string;
  reason: string;
  beforeBalance: number | null;
  afterBalance: number | null;
  timestampUtc: string;
  correlationId: string;
}

export interface WalletReconciliationItem {
  walletId: string;
  userId: string;
  userEmail: string;
  walletBalance: number;
  ledgerCompletedSum: number;
  discrepancy: number;
  isBalanced: boolean;
}

export interface WalletReconciliationReport {
  totalWalletsChecked: number;
  balancedCount: number;
  mismatchedCount: number;
  checkedAtUtc: string;
  items: WalletReconciliationItem[];
}

export interface AdminWalletFilters {
  page?: number;
  pageSize?: number;
  search?: string;
  transactionType?: string;
  status?: string;
  userId?: string;
  from?: string;
  to?: string;
}

export const adminWalletService = {
  getTransactions(filters: AdminWalletFilters = {}) {
    return httpClient.get<WalletPage<AdminWalletTransaction>>('/admin/wallet/transactions', { params: { ...filters } });
  },
  getTransaction(id: string) {
    return httpClient.get<AdminWalletTransaction>(`/admin/wallet/transactions/${encodeURIComponent(id)}`);
  },
  getReconciliation(userId?: string) {
    return httpClient.get<WalletReconciliationReport>('/admin/wallet/reconciliation', { params: { userId } });
  },
  getAuditLogs(page = 1, pageSize = 20, userId?: string) {
    return httpClient.get<WalletPage<AdminWalletAuditLog>>('/admin/wallet/audit-logs', { params: { page, pageSize, userId } });
  },
};
