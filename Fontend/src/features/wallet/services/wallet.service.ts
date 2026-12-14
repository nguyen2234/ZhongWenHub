import { httpClient } from '../../../core/api/client/http-client';

export interface WalletSummary {
  walletId: string;
  balanceVnd: number;
  reservedBalanceVnd: number;
  currency: string;
  totalDepositedVnd: number;
  totalSpentVnd: number;
  totalRefundedVnd: number;
  totalAdjustedUpVnd: number;
  totalAdjustedDownVnd: number;
  pendingDepositsCount: number;
  failedDepositsCount: number;
  expiredDepositsCount: number;
  hasConfiguredPaymentProvider: boolean;
  configuredPaymentProvider: string | null;
}

export interface WalletTransaction {
  id: string;
  walletId: string;
  transactionType: string;
  status: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceCode: string | null;
  paymentProvider: string | null;
  reason: string;
  createdAt: string;
  expiresAt: string | null;
  completedAt: string | null;
}

export interface WalletTransactionDetail extends WalletTransaction {
  userId: string;
  idempotencyKey: string | null;
  providerTransactionId: string | null;
  performedByAdminId: string | null;
  metadataJson: string | null;
}

export interface WalletVipHistory {
  currentPlan: string;
  currentStatus: string;
  startDate: string | null;
  endDate: string | null;
  paymentTransactions: WalletTransaction[];
}

export interface DepositRequest {
  amountVnd: number;
  idempotencyKey: string;
  note?: string;
}

export interface DepositRequestResult {
  transactionId: string;
  referenceCode: string;
  amountVnd: number;
  currency: string;
  status: string;
  createdAt: string;
  expiresAt: string;
  providerConfigured: boolean;
  paymentProvider: string | null;
  qrPayload: string | null;
  paymentUrl: string | null;
  integrationStatus: string;
  message: string;
}

export interface WalletPage<T> {
  items: T[];
  totalItems: number;
  pageNumber: number;
  pageSize: number;
}

export interface WalletTransactionFilters {
  page?: number;
  pageSize?: number;
  transactionType?: string;
  status?: string;
  from?: string;
  to?: string;
}

export interface WalletWithdrawal { id:string; amountVnd:number; status:string; bankCode:string; bankName:string; accountNumber:string; accountHolder:string; adminNote:string|null; reviewedAt:string|null; payoutTransactionReference:string|null; paidAt:string|null; createdAt:string }

export const walletService = {
  getMyWallet(signal?: AbortSignal): Promise<WalletSummary> {
    return httpClient.get<WalletSummary>('/wallet/me', { signal });
  },
  getMyTransactions(filters: WalletTransactionFilters = {}, signal?: AbortSignal): Promise<WalletPage<WalletTransaction>> {
    return httpClient.get<WalletPage<WalletTransaction>>('/wallet/me/transactions', { params: { ...filters }, signal });
  },
  getMyTransaction(id: string, signal?: AbortSignal): Promise<WalletTransactionDetail> {
    return httpClient.get<WalletTransactionDetail>(`/wallet/me/transactions/${encodeURIComponent(id)}`, { signal });
  },
  getMyVipHistory(signal?: AbortSignal): Promise<WalletVipHistory> {
    return httpClient.get<WalletVipHistory>('/wallet/me/subscriptions', { signal });
  },
  createDeposit(request: DepositRequest): Promise<DepositRequestResult> {
    return httpClient.post<DepositRequestResult>('/wallet/me/deposits', request);
  },
  getMyWithdrawals(): Promise<WalletWithdrawal[]> { return httpClient.get<WalletWithdrawal[]>('/wallet/me/withdrawals'); },
  createWithdrawal(request: {amountVnd:number;bankCode:string;bankName:string;accountNumber:string;accountHolder:string;isOwnAccount:boolean;idempotencyKey:string}): Promise<WalletWithdrawal> { return httpClient.post<WalletWithdrawal>('/wallet/me/withdrawals', request); },
};
