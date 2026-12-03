import { httpClient } from '../../../core/api/client/http-client';

export interface TeacherSupportNote { id: string; author: string; content: string; createdAt: string; isInternal: boolean; authorRole: string; }
export interface TeacherSupportTicket {
  id: string; ticketCode: string; subject: string; description: string; category: string; priority: string; status: string;
  assigneeName: string; createdAt: string; updatedAt?: string | null; notes: TeacherSupportNote[];
}
export const getTeacherVisibleSupportNotes = (notes: TeacherSupportNote[] = []) => notes.filter((note) => !note.isInternal);
export const teacherSupportService = {
  listMine: () => httpClient.get<TeacherSupportTicket[]>('/support/tickets/me'),
  create: (payload: { subject: string; description: string; category: string; priority: string }) =>
    httpClient.post<TeacherSupportTicket>('/support/tickets', payload),
  reply: (ticketId: string, content: string) =>
    httpClient.post<TeacherSupportTicket>(`/support/tickets/${encodeURIComponent(ticketId)}/replies`, { content, isInternal: false }),
};
