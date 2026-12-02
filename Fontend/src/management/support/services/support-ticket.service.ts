import { httpClient } from '../../../core/api/client/http-client';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import type {
  SupportTicket,
  TicketFilters,
  TicketStatus,
  SupportMetrics,
  PagedSupportTickets,
  SupportInboxThread,
  SupportAnalytics,
  SupportUserLookupItem,
  SupportUserLookupDetail,
  SupportKnowledgeArticle,
  SupportResponseTemplate,
  SupportAiAssistResponse,
} from '../types/support-ticket.types';
import type { ContentIssueType, ModerationContentType } from '../../content-manager/types/content-manager.types';

class SupportTicketService {
  async getTicketsAsync(filters?: TicketFilters): Promise<SupportTicket[]> {
    const params: Record<string, string> = {};
    if (filters?.status && filters.status !== 'ALL') params.status = filters.status;
    if (filters?.priority && filters.priority !== 'ALL') params.priority = filters.priority;
    if (filters?.category && filters.category !== 'ALL') params.category = filters.category;
    if (filters?.search?.trim()) params.search = filters.search.trim();

    const data = await httpClient.get<SupportTicket[]>('/support/tickets', { params });
    return Array.isArray(data) ? data : [];
  }

  async queryTicketsAsync(filters?: TicketFilters): Promise<PagedSupportTickets> {
    const params: Record<string, string> = {};
    if (filters?.status && filters.status !== 'ALL') params.status = filters.status;
    if (filters?.priority && filters.priority !== 'ALL') params.priority = filters.priority;
    if (filters?.category && filters.category !== 'ALL') params.category = filters.category;
    if (filters?.requesterRole && filters.requesterRole !== 'ALL') params.requesterRole = filters.requesterRole;
    if (filters?.unassignedOnly) params.unassignedOnly = 'true';
    if (filters?.assignedToMe) params.assignedToMe = 'true';
    if (filters?.escalatedOnly) params.escalatedOnly = 'true';
    if (filters?.overdueOnly) params.overdueOnly = 'true';
    if (filters?.dueSoonOnly) params.dueSoonOnly = 'true';
    if (filters?.fromDate) params.fromDate = filters.fromDate;
    if (filters?.toDate) params.toDate = filters.toDate;
    if (filters?.search?.trim()) params.search = filters.search.trim();
    if (filters?.sortBy) params.sortBy = filters.sortBy;
    if (filters?.sortDir) params.sortDir = filters.sortDir;
    if (filters?.page) params.page = String(filters.page);
    if (filters?.pageSize) params.pageSize = String(filters.pageSize);

    return httpClient.get<PagedSupportTickets>('/support/tickets/query', { params });
  }

  async getTicketByIdAsync(id: string): Promise<SupportTicket> {
    return httpClient.get<SupportTicket>(`/support/tickets/${encodeURIComponent(id)}`);
  }

  async getMetricsAsync(): Promise<SupportMetrics> {
    const m = await httpClient.get<SupportMetrics>('/support/tickets/metrics');
    return {
      total: m.total ?? 0,
      newCount: m.newCount ?? 0,
      inProgress: m.inProgress ?? 0,
      resolved: m.resolved ?? 0,
      urgent: m.urgent ?? 0,
      slaOverdue: m.slaOverdue ?? 0,
      unassignedCount: m.unassignedCount ?? 0,
      escalatedCount: m.escalatedCount ?? 0,
      dueSoonCount: m.dueSoonCount ?? 0,
      avgFirstResponseHours: m.avgFirstResponseHours ?? 0,
      avgResolutionHours: m.avgResolutionHours ?? 0,
      reopenRatePercent: m.reopenRatePercent ?? 0,
      satisfactionRatePercent: m.satisfactionRatePercent ?? 0,
    };
  }

  async updateTicketStatusAsync(
    id: string,
    newStatus: TicketStatus,
    _actor = 'Support Staff',
    note?: string
  ): Promise<SupportTicket> {
    return httpClient.patch<SupportTicket>(`/support/tickets/${encodeURIComponent(id)}/status`, {
      status: newStatus,
      note: note || null,
    });
  }

  async assignTicketAsync(
    id: string,
    assigneeName: string,
    _actor = 'Support Staff',
    assigneeId: string | null = null
  ): Promise<SupportTicket> {
    return httpClient.patch<SupportTicket>(`/support/tickets/${encodeURIComponent(id)}/assign`, {
      assigneeId,
      assigneeName,
    });
  }

  async claimTicketAsync(id: string): Promise<SupportTicket> {
    return httpClient.post<SupportTicket>(`/support/tickets/${encodeURIComponent(id)}/claim`, {});
  }

  async addNoteAsync(
    id: string,
    content: string,
    _author = 'Support Staff',
    isInternal = true,
    clientMessageId?: string
  ): Promise<SupportTicket> {
    return httpClient.post<SupportTicket>(`/support/tickets/${encodeURIComponent(id)}/notes`, {
      content,
      isInternal,
      clientMessageId: clientMessageId || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    });
  }

  async escalateTicketAsync(
    ticketId: string,
    payload: { targetRole: string; reason: string; contentIssueId?: string }
  ): Promise<SupportTicket> {
    return httpClient.post<SupportTicket>(`/support/tickets/${encodeURIComponent(ticketId)}/escalate`, payload);
  }

  async escalateToContentManagerAsync(
    ticketId: string,
    payload: {
      targetContentId: string;
      targetContentType: ModerationContentType;
      targetContentTitle: string;
      title: string;
      description: string;
      issueType: ContentIssueType;
      priority: 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
      reportedBy: string;
      supportStaffName?: string;
    }
  ): Promise<{ ticket: SupportTicket; contentIssueId: string }> {
    const contentIssueId = payload.targetContentId || ticketId;

    const ticket = await this.escalateTicketAsync(ticketId, {
      targetRole: 'CONTENT_MANAGER',
      reason: `Chuyển tiếp lỗi học liệu [${contentIssueId}]: ${payload.title}`,
      contentIssueId,
    });

    return { ticket, contentIssueId };
  }

  async uploadAttachmentAsync(ticketId: string, file: File): Promise<SupportTicket> {
    const formData = new FormData();
    formData.append('file', file);
    return httpClient.post<SupportTicket>(`/support/tickets/${encodeURIComponent(ticketId)}/attachments`, formData);
  }

  getAttachmentDownloadUrl(ticketId: string, attachmentId: string): string {
    return `/api/v1/support/tickets/${encodeURIComponent(ticketId)}/attachments/${encodeURIComponent(attachmentId)}`;
  }

  async downloadAttachmentAsync(ticketId: string, attachmentId: string, fileName: string): Promise<void> {
    const token = authTokenService.getAccessToken();
    const res = await fetch(this.getAttachmentDownloadUrl(ticketId, attachmentId), {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Không thể tải tệp đính kèm.');
    }
    const blob = await res.blob();
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const objectUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(objectUrl);
    }
  }

  async getInboxThreadsAsync(filter?: string, search?: string, signal?: AbortSignal): Promise<SupportInboxThread[]> {
    const params: Record<string, string> = {};
    if (filter && filter !== 'ALL') params.filter = filter;
    if (search?.trim()) params.search = search.trim();
    return httpClient.get<SupportInboxThread[]>('/support/inbox', { params, signal });
  }

  async getAnalyticsAsync(scope: 'me' | 'all' = 'all', fromDate?: string, toDate?: string): Promise<SupportAnalytics> {
    const params: Record<string, string> = { scope };
    if (fromDate) params.fromDate = fromDate;
    if (toDate) params.toDate = toDate;
    return httpClient.get<SupportAnalytics>('/support/analytics', { params });
  }

  async searchUsersAsync(search?: string): Promise<SupportUserLookupItem[]> {
    const params: Record<string, string> = {};
    if (search?.trim()) params.search = search.trim();
    return httpClient.get<SupportUserLookupItem[]>('/support/users', { params });
  }

  async getUserDetailAsync(userId: string): Promise<SupportUserLookupDetail> {
    return httpClient.get<SupportUserLookupDetail>(`/support/users/${encodeURIComponent(userId)}`);
  }

  async getKnowledgeArticlesAsync(category?: string, search?: string, includeUnpublished = true): Promise<SupportKnowledgeArticle[]> {
    const params: Record<string, string> = { includeUnpublished: String(includeUnpublished) };
    if (category && category !== 'ALL') params.category = category;
    if (search?.trim()) params.search = search.trim();
    return httpClient.get<SupportKnowledgeArticle[]>('/support/knowledge-base', { params });
  }

  async upsertKnowledgeArticleAsync(
    id: string | null,
    payload: { title: string; category: string; summary: string; content: string; tags?: string[]; isPublished?: boolean }
  ): Promise<SupportKnowledgeArticle> {
    if (id) {
      return httpClient.put<SupportKnowledgeArticle>(`/support/knowledge-base/${encodeURIComponent(id)}`, payload);
    }
    return httpClient.post<SupportKnowledgeArticle>('/support/knowledge-base', payload);
  }

  async setArticlePublishedAsync(id: string, isPublished: boolean): Promise<SupportKnowledgeArticle> {
    return httpClient.patch<SupportKnowledgeArticle>(
      `/support/knowledge-base/${encodeURIComponent(id)}/publish`,
      {},
      { params: { isPublished: String(isPublished) } }
    );
  }

  async getResponseTemplatesAsync(category?: string, search?: string, includeInactive = true): Promise<SupportResponseTemplate[]> {
    const params: Record<string, string> = { includeInactive: String(includeInactive) };
    if (category && category !== 'ALL') params.category = category;
    if (search?.trim()) params.search = search.trim();
    return httpClient.get<SupportResponseTemplate[]>('/support/templates', { params });
  }

  async upsertResponseTemplateAsync(
    id: string | null,
    payload: { title: string; category: string; shortcut?: string; content: string; isActive?: boolean }
  ): Promise<SupportResponseTemplate> {
    if (id) {
      return httpClient.put<SupportResponseTemplate>(`/support/templates/${encodeURIComponent(id)}`, payload);
    }
    return httpClient.post<SupportResponseTemplate>('/support/templates', payload);
  }

  async generateAiAssistAsync(ticketId: string): Promise<SupportAiAssistResponse> {
    return httpClient.post<SupportAiAssistResponse>(`/support/tickets/${encodeURIComponent(ticketId)}/ai-assist`, {});
  }
}

export const supportTicketService = new SupportTicketService();
