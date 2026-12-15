import { httpClient } from '../../../core/api/client/http-client';
import type { TicketAttachment } from '../../support/types/support-ticket.types';
import type {
  ContentIssue,
  ContentIssueStatus,
  ContentIssueType,
  ContentPriority,
} from '../types/content-manager.types';

interface SupportTicketDto {
  id: string;
  ticketCode: string;
  studentName: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assigneeId?: string;
  assigneeName: string;
  createdAt: string;
  updatedAt?: string;
  resolvedAt?: string;
  slaDeadline: string;
  isOverdue: boolean;
  contentIssueId?: string;
  escalatedByName?: string;
  escalationReason?: string;
  attachments?: TicketAttachment[];
  history: Array<{
    id: string;
    actorName: string;
    actorRole: string;
    action: string;
    timestamp: string;
  }>;
}

function mapStatus(raw: string): ContentIssueStatus {
  const s = (raw || 'NEW').toUpperCase();
  if (s === 'ESCALATED' || s === 'NEW') return 'NEW';
  if (s === 'IN_PROGRESS' || s === 'RESOLVED' || s === 'CLOSED' || s === 'REOPENED' || s === 'TRIAGED') {
    return s;
  }
  return 'NEW';
}

function mapPriority(raw: string): ContentPriority {
  const p = (raw || 'MEDIUM').toUpperCase();
  if (p === 'URGENT' || p === 'HIGH' || p === 'MEDIUM' || p === 'LOW') return p;
  return 'MEDIUM';
}

function mapTicketToIssue(t: SupportTicketDto): ContentIssue {
  return {
    id: t.id,
    title: `[${t.ticketCode}] ${t.subject}`,
    description: t.escalationReason ? `${t.description}\n\nLý do chuyển cấp: ${t.escalationReason}` : t.description,
    issueType: 'OTHER',
    priority: mapPriority(t.priority),
    targetContentId: t.contentIssueId || t.ticketCode,
    targetContentType: 'CURRICULUM_LESSON',
    targetContentTitle: t.subject,
    targetContentRoute: '/management/content-manager/moderation',
    reportedBy: t.studentName,
    supportStaffId: '',
    supportStaffName: t.escalatedByName || 'Bộ phận Support',
    contentManagerId: t.assigneeId,
    contentManagerName: t.assigneeName !== 'Chưa phân công' ? t.assigneeName : undefined,
    status: mapStatus(t.status),
    createdAt: t.createdAt,
    updatedAt: t.updatedAt || t.createdAt,
    resolvedAt: t.resolvedAt,
    isOverdue: t.isOverdue,
    attachments: t.attachments ?? [],
    history: (t.history || []).map((h) => ({
      id: h.id,
      actorName: h.actorName,
      actorRole: (h.actorRole === 'SUPPORT' || h.actorRole === 'CONTENT_MANAGER' || h.actorRole === 'STUDENT'
        ? h.actorRole
        : 'SUPPORT') as 'SUPPORT' | 'CONTENT_MANAGER' | 'STUDENT',
      action: h.action,
      timestamp: h.timestamp,
    })),
  };
}

class ContentIssuesService {
  private issues: ContentIssue[] = [];

  async fetchIssues(filters?: {
    status?: ContentIssueStatus;
    issueType?: ContentIssueType;
    priority?: ContentPriority;
    search?: string;
  }): Promise<ContentIssue[]> {
    try {
      const tickets = await httpClient.get<SupportTicketDto[]>('/support/tickets/escalated/content-manager');
      this.issues = (Array.isArray(tickets) ? tickets : []).map(mapTicketToIssue);
      return this.getIssues(filters);
    } catch (error) {
      this.issues = [];
      throw error;
    }
  }

  getIssues(filters?: {
    status?: ContentIssueStatus;
    issueType?: ContentIssueType;
    priority?: ContentPriority;
    search?: string;
  }): ContentIssue[] {
    let result = [...this.issues];
    if (filters?.status) {
      result = result.filter((i) => i.status === filters.status);
    }
    if (filters?.issueType) {
      result = result.filter((i) => i.issueType === filters.issueType);
    }
    if (filters?.priority) {
      result = result.filter((i) => i.priority === filters.priority);
    }
    if (filters?.search?.trim()) {
      const q = filters.search.toLowerCase().trim();
      result = result.filter(
        (i) =>
          i.id.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          i.targetContentTitle.toLowerCase().includes(q) ||
          i.reportedBy.toLowerCase().includes(q)
      );
    }
    return result;
  }

  getIssueById(id: string): ContentIssue | undefined {
    return this.issues.find((i) => i.id === id);
  }

  async assignToContentManager(issueId: string): Promise<ContentIssue> {
    const ticket = await httpClient.post<SupportTicketDto>(
      `/support/tickets/escalated/content-manager/${issueId}/claim`,
      {}
    );
    const updated = mapTicketToIssue(ticket);
    this.upsertLocal(updated);
    return updated;
  }

  async resolveIssue(
    issueId: string,
    resolutionNotes: string,
    feedbackToSupport: string
  ): Promise<ContentIssue> {
    const ticket = await httpClient.post<SupportTicketDto>(
      `/support/tickets/escalated/content-manager/${issueId}/resolve`,
      { resolutionNotes, feedbackToSupport }
    );
    const updated = mapTicketToIssue(ticket);
    this.upsertLocal(updated);
    return updated;
  }

  async reopenIssue(issueId: string, reason: string): Promise<ContentIssue> {
    const ticket = await httpClient.post<SupportTicketDto>(
      `/support/tickets/escalated/content-manager/${issueId}/reopen`,
      { reason }
    );
    const updated = mapTicketToIssue(ticket);
    this.upsertLocal(updated);
    return updated;
  }

  async closeIssue(issueId: string): Promise<ContentIssue> {
    const ticket = await httpClient.post<SupportTicketDto>(
      `/support/tickets/escalated/content-manager/${issueId}/close`,
      {}
    );
    const updated = mapTicketToIssue(ticket);
    this.upsertLocal(updated);
    return updated;
  }

  private upsertLocal(updated: ContentIssue): void {
    const idx = this.issues.findIndex((i) => i.id === updated.id);
    if (idx === -1) {
      this.issues.unshift(updated);
    } else {
      this.issues[idx] = updated;
    }
  }
}

export const contentIssuesService = new ContentIssuesService();
