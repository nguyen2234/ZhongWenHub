import { httpClient } from '../../../core/api/client/http-client';

export interface SePayAdminConfig {
  baseUrl: string; bankCode: string | null; bankName: string | null; accountNumber: string | null;
  accountHolder: string | null; qrTemplate: string; pollingEnabled: boolean; livePollingAuthorized: boolean; pollIntervalSeconds: number;
  pageSize: number; hasApiToken: boolean; maskedApiToken: string | null; isReady: boolean;
  lastSyncAt: string | null; lastSyncStatus: string | null; lastSyncMessage: string | null;
}
export interface SePayBankAccountOption { id:string; bankCode:string; bankName:string; accountNumber:string; accountHolder:string; isActive:boolean }
export interface SePayTransaction { providerTransactionId:string; referenceCode:string|null; bankAccountNumber:string|null; content:string|null; transferType:string; amountVnd:number; transactionAt:string|null; matchStatus:string; vietQrPaymentOrderId:string|null; importedAt:string }
export interface UpdateSePayAdminConfig { apiToken:string; bankCode:string; bankAccountNumber:string }
export const sePayAdminService = {
  get: () => httpClient.get<SePayAdminConfig>('/admin/payments/sepay/config'),
  validateToken: (apiToken:string) => httpClient.post<SePayBankAccountOption[]>('/admin/payments/sepay/config/validate-token',{apiToken}),
  getTransactions: (page=1,pageSize=20,matchStatus?:string,search?:string) => httpClient.get<{items:SePayTransaction[];totalItems:number;pageNumber:number;pageSize:number}>('/admin/payments/sepay/transactions',{params:{page,pageSize,matchStatus,search}}),
  update: (value: UpdateSePayAdminConfig) => httpClient.put<SePayAdminConfig>('/admin/payments/sepay/config', value),
  disconnect: () => httpClient.delete<SePayAdminConfig>('/admin/payments/sepay/config'),
};
