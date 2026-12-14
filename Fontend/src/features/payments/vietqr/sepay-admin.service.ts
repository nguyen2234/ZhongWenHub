import { httpClient } from '../../../core/api/client/http-client';

export interface SePayAdminConfig {
  baseUrl: string; bankCode: string | null; bankName: string | null; accountNumber: string | null;
  accountHolder: string | null; qrTemplate: string; pollingEnabled: boolean; livePollingAuthorized: boolean; pollIntervalSeconds: number;
  pageSize: number; hasApiToken: boolean; maskedApiToken: string | null; isReady: boolean;
  lastSyncAt: string | null; lastSyncStatus: string | null; lastSyncMessage: string | null;
}
export interface SePayTransaction { providerTransactionId:string; referenceCode:string|null; bankAccountNumber:string|null; content:string|null; transferType:string; amountVnd:number; transactionAt:string|null; matchStatus:string; vietQrPaymentOrderId:string|null; importedAt:string }
export interface UpdateSePayAdminConfig extends Omit<SePayAdminConfig, 'hasApiToken' | 'maskedApiToken' | 'isReady' | 'livePollingAuthorized' | 'lastSyncAt' | 'lastSyncStatus' | 'lastSyncMessage'> { apiToken?: string }
export const sePayAdminService = {
  get: () => httpClient.get<SePayAdminConfig>('/admin/payments/sepay/config'),
  getTransactions: (matchStatus?:string) => httpClient.get<{items:SePayTransaction[];totalItems:number}>('/admin/payments/sepay/transactions',{params:{page:1,pageSize:50,matchStatus}}),
  update: (value: UpdateSePayAdminConfig) => httpClient.put<SePayAdminConfig>('/admin/payments/sepay/config', value),
};
