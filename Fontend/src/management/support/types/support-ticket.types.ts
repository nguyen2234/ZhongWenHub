export type TicketPriority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'NORMAL' | 'LOW';

export type TicketStatus =
  | 'NEW'
  | 'IN_PROGRESS'
  | 'WAITING_STUDENT'
  | 'ESCALATED'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REOPENED';

export type TicketCategory =
  | 'CONTENT'
  | 'TECHNICAL'
  | 'ACCOUNT'
  | 'BILLING'
  | 'HSK_CURRICULUM'
  | 'HOMEWORK'
  | 'CLASSES'
  | 'AI'
  | 'OTHER';

export interface TicketNote {
  id: string;
  author: string;
  content: string;
  createdAt: string;
  isInternal: boolean;
  authorRole?: string;
  clientMessageId?: string | null;
}

export interface TicketActivity {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  timestamp: string;
}

export interface TicketAttachment {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedByName: string;
  uploadedByRole: string;
  uploadedAt: string;
}

export interface SupportTicket {
  id: string;
  ticketCode?: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  assigneeId?: string;
  assigneeName: string;
  createdAt: string;
  updatedAt: string;
  slaDeadline: string;
  isOverdue: boolean;
  isDueSoon?: boolean;
  needsStaffReply?: boolean;
  contentIssueId?: string;
  requesterRole?: string;
  firstResponseDeadline?: string | null;
  firstRespondedAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  reopenedAt?: string | null;
  reopenCount?: number;
  escalatedToRole?: string | null;
  escalatedByName?: string | null;
  escalationReason?: string | null;
  escalatedAt?: string | null;
  customerRating?: number | null;
  customerFeedback?: string | null;
  attachments?: TicketAttachment[];
  notes: TicketNote[];
  history: TicketActivity[];
}

export interface TicketFilters {
  search?: string;
  status?: TicketStatus | 'ALL';
  priority?: TicketPriority | 'ALL';
  category?: TicketCategory | 'ALL';
  requesterRole?: string | 'ALL';
  assignee?: string | 'ALL';
  unassignedOnly?: boolean;
  assignedToMe?: boolean;
  escalatedOnly?: boolean;
  overdueOnly?: boolean;
  dueSoonOnly?: boolean;
  fromDate?: string;
  toDate?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface PagedSupportTickets {
  items: SupportTicket[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface SupportMetrics {
  total: number;
  newCount: number;
  inProgress: number;
  resolved: number;
  urgent: number;
  slaOverdue: number;
  unassignedCount: number;
  escalatedCount: number;
  dueSoonCount: number;
  avgFirstResponseHours: number;
  avgResolutionHours: number;
  reopenRatePercent: number;
  satisfactionRatePercent: number;
}

export interface SupportInboxThread {
  ticketId: string;
  ticketCode: string;
  subject: string;
  studentName: string;
  requesterRole: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  assigneeId?: string | null;
  assigneeName: string;
  needsStaffReply: boolean;
  isOverdue: boolean;
  publicMessageCount: number;
  lastMessagePreview: string;
  lastMessageAuthor: string;
  lastActivityAt: string;
}

export interface SupportAnalytics {
  scope: string;
  totalTickets: number;
  newCount: number;
  unassignedCount: number;
  inProgressCount: number;
  waitingCustomerCount: number;
  escalatedCount: number;
  resolvedCount: number;
  closedCount: number;
  reopenedCount: number;
  overdueCount: number;
  dueSoonCount: number;
  avgFirstResponseHours: number;
  avgResolutionHours: number;
  reopenRatePercent: number;
  satisfactionRatePercent: number;
  ratedCount: number;
  byCategory: { key: string; count: number }[];
  byStatus: { key: string; count: number }[];
  byPriority: { key: string; count: number }[];
  dailyTrend: { date: string; createdCount: number; resolvedCount: number }[];
}

export interface SupportUserLookupItem {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
  accountStatus: string;
  subscriptionPlan: string;
  selectedHskLevel?: number | null;
  xpTotal: number;
  streakDays: number;
}

export interface SupportUserLookupDetail extends SupportUserLookupItem {
  completedLessonsCount: number;
  classes: { classId: string; className: string; classCode: string; status: string }[];
  supportHistory: {
    id: string;
    ticketCode: string;
    subject: string;
    category: string;
    priority: string;
    status: string;
    createdAt: string;
  }[];
}

export interface SupportKnowledgeArticle {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string;
  content: string;
  tags: string[];
  isPublished: boolean;
  authorName: string;
  viewCount: number;
  createdAt: string;
  updatedAt?: string | null;
}

export interface SupportResponseTemplate {
  id: string;
  title: string;
  category: string;
  shortcut?: string | null;
  content: string;
  isActive: boolean;
  createdByName: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface SupportAiAssistResponse {
  available: boolean;
  statusCode: string;
  errorMessage?: string | null;
  summary: string;
  suggestedCategory: string;
  suggestedPriority: string;
  suggestedActionPlan: string;
  draftReply: string;
  suggestedArticleTitles: string[];
  model?: string | null;
  provider?: string | null;
  isMock: boolean;
}
