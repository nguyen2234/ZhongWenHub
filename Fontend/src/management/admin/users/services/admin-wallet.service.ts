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

export interface AdminWalletWithdrawal { id:string;userId:string;amountVnd:number;status:string;bankCode:string;bankName:string;accountNumber:string;accountHolder:string;adminNote:string|null;reviewedAt:string|null;payoutTransactionReference:string|null;paidAt:string|null;createdAt:string }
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
  reservedBalance: number;
  ledgerReservedBalance: number;
  reservedDiscrepancy: number;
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
  getWithdrawals(page=1,pageSize=50,status?:string) { return httpClient.get<WalletPage<AdminWalletWithdrawal>>('/admin/wallet/withdrawals',{params:{page,pageSize,status}}); },
  approveWithdrawal(id:string,reason?:string) { return httpClient.post<AdminWalletWithdrawal>(`/admin/wallet/withdrawals/${encodeURIComponent(id)}/approve`,{reason}); },
  rejectWithdrawal(id:string,reason:string) { return httpClient.post<AdminWalletWithdrawal>(`/admin/wallet/withdrawals/${encodeURIComponent(id)}/reject`,{reason}); },
  completeWithdrawal(id:string,payoutTransactionReference:string) { return httpClient.post<AdminWalletWithdrawal>(`/admin/wallet/withdrawals/${encodeURIComponent(id)}/complete`,{payoutTransactionReference}); },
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
