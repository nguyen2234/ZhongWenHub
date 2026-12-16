import { httpClient } from '../../../core/api/client/http-client';

export interface SubscriptionPlanDto {
  code: string;
  name: string;
  description: string;
  monthlyPriceVnd: number;
  aiTutorDailyLimit: number;
  mockExamMonthlyLimit: number;
  hasAdvancedAiPath: boolean;
  hasPriorityAiGrading: boolean;
  isAdFree: boolean;
  features: string[];
  defaultDurationMonths?: number;
  isActive?: boolean;
  featureEntitlements?: Record<string, boolean>;
  featureDailyLimits?: Record<string, number>;
}

export interface UpdateAdminSubscriptionPlanPayload {
  name: string;
  description: string;
  monthlyPriceVnd: number;
  defaultDurationMonths: number;
  isActive: boolean;
  aiTutorDailyLimit: number;
  mockExamMonthlyLimit: number;
  hasAdvancedAiPath: boolean;
  hasPriorityAiGrading: boolean;
  isAdFree: boolean;
  features?: string[];
  featureEntitlements?: Record<string, boolean>;
  featureDailyLimits?: Record<string, number>;
}

export interface AdminSubscriberItemDto {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  plan: string;
  startDate: string;
  endDate: string | null;
  status: string;
}

export interface SubscriptionEntitlementsDto {
  effectivePlan: string;
  aiTutorDailyLimit: number;
  mockExamMonthlyLimit: number;
  hasAdvancedAiPath: boolean;
  hasPriorityAiGrading: boolean;
  isAdFree: boolean;
  featureEntitlements?: Record<string, boolean>;
  aiTutorRequestsUsedToday?: number;
  featureDailyLimits?: Record<string, number>;
  featureRequestsUsedToday?: Record<string, number>;
  mockExamAttemptsUsedThisMonth?: number;
}

export interface UserSubscriptionSummaryDto {
  plan: string;
  effectivePlan: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  cancelAtPeriodEnd: boolean;
  walletBalanceVnd: number;
  walletCurrency: string;
  entitlements: SubscriptionEntitlementsDto;
}

export function createSubscriptionIdempotencyKey(prefix = 'sub'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const subscriptionService = {
  getPlans(): Promise<SubscriptionPlanDto[]> {
    return httpClient.get<SubscriptionPlanDto[]>('/subscriptions/plans');
  },

  getMySubscription(): Promise<UserSubscriptionSummaryDto> {
    return httpClient.get<UserSubscriptionSummaryDto>('/subscriptions/me');
  },

  upgrade(plan: string, durationMonths = 1, idempotencyKey?: string): Promise<UserSubscriptionSummaryDto> {
    return httpClient.post<UserSubscriptionSummaryDto>('/subscriptions/upgrade', {
      plan,
      durationMonths,
      idempotencyKey: idempotencyKey || createSubscriptionIdempotencyKey('upgrade'),
    });
  },

  renew(durationMonths = 1, idempotencyKey?: string): Promise<UserSubscriptionSummaryDto> {
    return httpClient.post<UserSubscriptionSummaryDto>('/subscriptions/renew', {
      durationMonths,
      idempotencyKey: idempotencyKey || createSubscriptionIdempotencyKey('renew'),
    });
  },

  cancel(): Promise<UserSubscriptionSummaryDto> {
    return httpClient.post<UserSubscriptionSummaryDto>('/subscriptions/cancel', {});
  },

  getAdminPlans(): Promise<SubscriptionPlanDto[]> {
    return httpClient.get<SubscriptionPlanDto[]>('/subscriptions/admin/plans');
  },

  updateAdminPlan(planCode: string, payload: UpdateAdminSubscriptionPlanPayload): Promise<SubscriptionPlanDto> {
    return httpClient.put<SubscriptionPlanDto>(`/subscriptions/admin/plans/${encodeURIComponent(planCode)}`, payload);
  },

  getAdminSubscribers(): Promise<AdminSubscriberItemDto[]> {
    return httpClient.get<AdminSubscriberItemDto[]>('/subscriptions/admin/subscribers');
  },

  grantAdminSubscription(userId: string, plan: string, durationMonths = 1): Promise<UserSubscriptionSummaryDto> {
    return httpClient.post<UserSubscriptionSummaryDto>('/subscriptions/admin/grant', {
      userId,
      plan,
      durationMonths,
    });
  },
};
