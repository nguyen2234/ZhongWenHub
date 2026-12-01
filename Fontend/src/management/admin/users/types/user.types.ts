export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'LOCKED' | 'PENDING';

export type UserRole =
  | 'STUDENT'
  | 'TEACHER'
  | 'CONTENT_MANAGER'
  | 'SUPPORT'
  | 'ADMIN';

export type HskLevelCode =
  | 'HSK 1'
  | 'HSK 2'
  | 'HSK 3'
  | 'HSK 4'
  | 'HSK 5'
  | 'HSK 6'
  | 'HSK 7–9';

export interface UserLearningSummary {
  currentHsk: HskLevelCode;
  totalXp: number;
  streakDays: number;
  completedLessons: number;
  totalLessons: number;
  progressPercentage: number;
  vocabularyMastered: number;
  srsReviewDue: number;
  lastStudySession: string;
}

export interface UserListItem {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  roles?: string[];
  role?: string;
  hskLevel: HskLevelCode;
  status: UserStatus;
  progressPercentage: number;
  joinedAt: string;
  joinedDateRaw: string;
  lastActiveAt: string;
  lastActiveDateRaw: string;
  walletBalance?: number | null;
  plan?: string | null;
  planStartDate?: string | null;
  planEndDate?: string | null;
}

export interface WalletTransactionItem {
  id: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  transactionType: string;
  reason: string;
  createdAt: string;
  createdAtFormatted: string;
}

export interface UserSubscriptionHistoryItem {
  id: string;
  plan: string;
  startDate: string;
  endDate?: string | null;
  status: string;
}

export interface UserRelatedClassItem {
  id: string;
  name: string;
  status: string;
  studentCount: number;
}

export interface UserTeachingPackageItem {
  id: string;
  title: string;
  priceVnd: number;
  totalSessions: number;
  enrollmentCount: number;
  status: string;
}

export interface UserTicketSummaryItem {
  id: string;
  ticketCode: string;
  subject: string;
  status: string;
  priority: string;
  createdAt: string;
}

export interface UserDetail extends UserListItem {
  phone?: string;
  notes?: string;
  lockReason?: string;
  lockedAt?: string;
  learningSummary: UserLearningSummary;
  walletTransactions?: WalletTransactionItem[];
  subscriptionHistory?: UserSubscriptionHistoryItem[];
  relatedClasses?: UserRelatedClassItem[];
  teachingPackages?: UserTeachingPackageItem[];
  supportTickets?: UserTicketSummaryItem[];
}

export interface UserSummaryKPIs {
  totalLearners: number;
  activeLearners: number;
  lockedLearners: number;
  newLearners30d: number;
}

export interface UserFilters {
  search: string;
  status: 'ALL' | UserStatus;
  hskLevel: 'ALL' | HskLevelCode;
  role?: 'ALL' | string;
  vipPlan?: 'ALL' | string;
  joinedFrom?: string;
  joinedTo?: string;
}

export type UserSortField = 'name' | 'joinedDate' | 'lastActive' | 'hskLevel' | 'progress';
export type SortDirection = 'asc' | 'desc';

export interface UserSort {
  field: UserSortField;
  direction: SortDirection;
}

export type { PaginatedResponse } from '../../../shared/types';

export interface CreateUserDTO {
  name: string;
  email: string;
  initialHsk: HskLevelCode;
  status: UserStatus;
  role?: string;
  roles?: string[];
  password?: string;
  phone?: string;
  notes?: string;
}

export interface UpdateUserDTO {
  name: string;
  email: string;
  hskLevel: HskLevelCode;
  status: UserStatus;
  role?: string;
  roles?: string[];
  phone?: string;
  notes?: string;
}

export interface ResetUserPasswordDto {
  newPassword: string;
  confirmPassword?: string;
}

export interface AdjustWalletBalanceDto {
  amount: number;
  reason: string;
}

export interface UpdateSubscriptionPlanDto {
  plan: 'Free' | 'Basic' | 'Premium';
  durationMonths?: number;
}
