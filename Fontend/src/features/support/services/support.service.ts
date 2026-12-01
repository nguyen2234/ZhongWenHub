import { httpClient } from '../../../core/api/client/http-client';

export type TicketPriority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';
export type TicketStatus = 'NEW' | 'IN_PROGRESS' | 'WAITING_STUDENT' | 'RESOLVED' | 'CLOSED';
export type TicketCategory = 'CONTENT' | 'TECHNICAL' | 'ACCOUNT' | 'BILLING' | 'OTHER';

export interface SupportTicketDto {
  id: string;
  ticketCode: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  assigneeName: string;
  createdAt: string;
  updatedAt?: string | null;
  slaDeadline: string;
  isOverdue: boolean;
  notes: Array<{ id: string; author: string; content: string; createdAt: string; isInternal: boolean }>;
}

export interface CreateSupportTicketPayload {
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
}

export const studentSupportService = {
  createTicket(payload: CreateSupportTicketPayload): Promise<SupportTicketDto> {
    return httpClient.post<SupportTicketDto>('/support/tickets', payload);
  },

  getMyTickets(): Promise<SupportTicketDto[]> {
    return httpClient.get<SupportTicketDto[]>('/support/tickets/me');
  },
};
