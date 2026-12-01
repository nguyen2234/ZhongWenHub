import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Clock,
  Share2,
  MessageSquare,
  Lock,
  Send,
  History,
  Paperclip,
  Download,
  Sparkles,
  FileText,
  UserCheck,
} from 'lucide-react';
import type {
  SupportTicket,
  TicketStatus,
  SupportResponseTemplate,
  SupportAiAssistResponse,
} from '../types/support-ticket.types';
import { supportTicketService } from '../services/support-ticket.service';
import { EscalateIssueModal } from './EscalateIssueModal';

export interface TicketDetailDrawerProps {
  ticket: SupportTicket | null;
  onClose: () => void;
  onUpdateStatus: (id: string, status: TicketStatus, note?: string) => void;
  onClaim: (id: string) => void;
  onAddNote: (id: string, content: string, isInternal: boolean) => Promise<void> | void;
  onEscalate: (ticketId: string, payload: { targetRole: string; reason: string; contentIssueId?: string }) => void;
  onTicketUpdated?: (ticket: SupportTicket) => void;
}

const ALLOWED_NEXT_STATUSES: Record<TicketStatus, TicketStatus[]> = {
  NEW: ['IN_PROGRESS', 'WAITING_STUDENT', 'RESOLVED', 'CLOSED'],
  REOPENED: ['IN_PROGRESS', 'WAITING_STUDENT', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['WAITING_STUDENT', 'RESOLVED', 'CLOSED'],
  WAITING_STUDENT: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  ESCALATED: ['IN_PROGRESS', 'WAITING_STUDENT', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'REOPENED'],
  CLOSED: ['REOPENED'],
};

export const TicketDetailDrawer: React.FC<TicketDetailDrawerProps> = ({
  ticket,
  onClose,
  onUpdateStatus,
  onClaim,
  onAddNote,
  onEscalate,
  onTicketUpdated,
}) => {
  const [noteContent, setNoteContent] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [templates, setTemplates] = useState<SupportResponseTemplate[]>([]);
  const [aiAssist, setAiAssist] = useState<SupportAiAssistResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [prevTicketId, setPrevTicketId] = useState<string | undefined>(ticket?.id);

  if (ticket?.id !== prevTicketId) {
    setPrevTicketId(ticket?.id);
    setAiAssist(null);
    setActionError(null);
    setNoteContent('');
    setIsInternal(false);
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const ticketId = ticket?.id;
  useEffect(() => {
    if (!ticketId) return;
    let active = true;
    void supportTicketService
      .getResponseTemplatesAsync(undefined, undefined, false)
      .then((list) => {
        if (active) setTemplates(list);
      })
      .catch(() => {
        if (active) setTemplates([]);
      });
    return () => {
      active = false;
    };
  }, [ticketId]);

  if (!ticket) return null;

  const handleSendNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setActionError(null);
    try {
      await onAddNote(ticket.id, noteContent.trim(), isInternal);
      setNoteContent('');
    } catch (err: any) {
      setActionError(err?.message || 'Không thể lưu phản hồi.');
    }
  };

  const handleTemplateSelect = (templateId: string) => {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    // Insert into composer only; never auto-send
    setIsInternal(false);
    setNoteContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${tpl.content}` : tpl.content));
  };

  const handleAiAssist = async () => {
    setAiLoading(true);
    setActionError(null);
    try {
      const res = await supportTicketService.generateAiAssistAsync(ticket.id);
      setAiAssist(res);
    } catch (err: any) {
      setActionError(err?.message || 'Không thể phân tích AI cho yêu cầu này.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setActionError(null);
    try {
      const updated = await supportTicketService.uploadAttachmentAsync(ticket.id, file);
      onTicketUpdated?.(updated);
    } catch (err: any) {
      setActionError(err?.message || 'Không thể tải lên tệp đính kèm.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const nextStatuses = ALLOWED_NEXT_STATUSES[ticket.status] || [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-drawer-title"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(3px)',
        zIndex: 'var(--z-drawer)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          height: '100%',
          backgroundColor: 'var(--surface, #ffffff)',
          borderLeft: '1px solid var(--border-strong, #cbd5e1)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#0284c7' }}>
              {ticket.ticketCode || ticket.id} · {ticket.category} · {ticket.priority}
            </div>
            <h3 id="ticket-drawer-title" style={{ margin: '2px 0 0', fontSize: '16px', fontWeight: 700 }}>
              {ticket.subject}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px' }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {actionError && (
            <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>
              {actionError}
            </div>
          )}

          {/* Metadata & SLA */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '10px',
              padding: '12px',
              borderRadius: '10px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              fontSize: '13px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <User size={14} />
              <span>
                <strong>{ticket.studentName}</strong> ({ticket.requesterRole || 'STUDENT'})
              </span>
            </div>
            <div>Email: {ticket.studentEmail}</div>
            <div>Trạng thái: <strong>{ticket.status}</strong></div>
            <div>Phụ trách: <strong>{ticket.assigneeName}</strong></div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={14} />
              <span>
                Hạn xử lý: {new Date(ticket.slaDeadline).toLocaleString('vi-VN')}
                {ticket.isOverdue ? ' (Quá hạn)' : ticket.isDueSoon ? ' (Sắp quá hạn)' : ''}
              </span>
            </div>
            {ticket.firstResponseDeadline && (
              <div>
                Phản hồi đầu: {ticket.firstRespondedAt ? 'Đã phản hồi' : new Date(ticket.firstResponseDeadline).toLocaleString('vi-VN')}
              </div>
            )}
          </div>

          {/* Actions bar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => onClaim(ticket.id)}
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid #0284c7',
                backgroundColor: '#f0f9ff',
                color: '#0369a1',
                fontSize: '13px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <UserCheck size={14} /> Tiếp nhận
            </button>

            {nextStatuses.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onUpdateStatus(ticket.id, st)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Chuyển: {st}
              </button>
            ))}

            {ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED' && (
              <button
                type="button"
                onClick={() => setIsEscalateModalOpen(true)}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid #f59e0b',
                  backgroundColor: '#fffbeb',
                  color: '#b45309',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                }}
              >
                <Share2 size={14} /> Chuyển cấp
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleAiAssist()}
              disabled={aiLoading}
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid #8b5cf6',
                backgroundColor: '#f5f3ff',
                color: '#6d28d9',
                fontSize: '13px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <Sparkles size={14} /> {aiLoading ? 'Đang phân tích...' : 'Gợi ý AI'}
            </button>
          </div>

          {ticket.escalatedToRole && (
            <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', fontSize: '13px' }}>
              <strong>Đã chuyển cấp lên {ticket.escalatedToRole}</strong> bởi {ticket.escalatedByName}: {ticket.escalationReason}
            </div>
          )}

          {/* Description */}
          <div style={{ padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', whiteSpace: 'pre-wrap' }}>
            {ticket.description}
          </div>

          {/* AI Assistant Panel */}
          {aiAssist && (
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#f5f3ff', border: '1px solid #ddd6fe', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontWeight: 700, color: '#5b21b6' }}>Trợ lý AI Support (chỉ mang tính gợi ý)</div>
              {!aiAssist.available ? (
                <div style={{ color: '#6b7280' }}>{aiAssist.errorMessage || aiAssist.statusCode}</div>
              ) : (
                <>
                  <div><strong>Tóm tắt:</strong> {aiAssist.summary}</div>
                  <div><strong>Đề xuất phân loại:</strong> {aiAssist.suggestedCategory} · <strong>Ưu tiên:</strong> {aiAssist.suggestedPriority}</div>
                  <div><strong>Hướng xử lý:</strong> {aiAssist.suggestedActionPlan}</div>
                  {aiAssist.suggestedArticleTitles.length > 0 && (
                    <div><strong>Bài viết KB gợi ý:</strong> {aiAssist.suggestedArticleTitles.join(', ')}</div>
                  )}
                  {aiAssist.draftReply && (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsInternal(false);
                          setNoteContent(aiAssist.draftReply);
                        }}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '6px',
                          border: '1px solid #7c3aed',
                          backgroundColor: '#ffffff',
                          color: '#6d28d9',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Chèn bản nháp vào ô trả lời
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Attachments */}
          <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <strong style={{ fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Paperclip size={14} /> Tệp đính kèm ({ticket.attachments?.length || 0})
              </strong>
              <label style={{ fontSize: '12px', fontWeight: 600, color: '#0284c7', cursor: 'pointer' }}>
                {uploading ? 'Đang tải...' : '+ Tải tệp lên'}
                <input type="file" onChange={(e) => void handleFileUpload(e)} style={{ display: 'none' }} />
              </label>
            </div>
            {(ticket.attachments?.length || 0) === 0 ? (
              <div style={{ fontSize: '12px', color: '#64748b' }}>Chưa có tệp đính kèm.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {ticket.attachments!.map((att) => (
                  <button
                    key={att.id}
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      void supportTicketService
                        .downloadAttachmentAsync(ticket.id, att.id, att.fileName)
                        .catch((err: any) => setActionError(err?.message || 'Không thể tải tệp đính kèm.'));
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                      fontSize: '12px',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: '#f8fafc',
                      color: '#0f172a',
                      cursor: 'pointer',
                    }}
                  >
                    <span>{att.fileName} ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB)</span>
                    <Download size={13} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Conversation & Internal Notes */}
          <div>
            <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MessageSquare size={14} /> Trao đổi & Ghi chú nội bộ ({ticket.notes.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {ticket.notes.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: n.isInternal ? '1px dashed #f59e0b' : '1px solid #e2e8f0',
                    backgroundColor: n.isInternal ? '#fffbeb' : '#ffffff',
                    fontSize: '13px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', marginBottom: '4px' }}>
                    <span>
                      <strong>{n.author}</strong> ({n.authorRole || 'SUPPORT'}) {n.isInternal ? '· Ghi chú nội bộ' : '· Công khai'}
                    </span>
                    <span>{new Date(n.createdAt).toLocaleString('vi-VN')}</span>
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{n.content}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Reply / Note Composer */}
          <form onSubmit={handleSendNote} style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '8px', borderTop: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIsInternal(false)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    border: '1px solid',
                    borderColor: !isInternal ? '#0284c7' : '#cbd5e1',
                    backgroundColor: !isInternal ? '#f0f9ff' : '#ffffff',
                    color: !isInternal ? '#0369a1' : '#475569',
                    cursor: 'pointer',
                  }}
                >
                  Phản hồi người dùng
                </button>
                <button
                  type="button"
                  onClick={() => setIsInternal(true)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    border: '1px solid',
                    borderColor: isInternal ? '#d97706' : '#cbd5e1',
                    backgroundColor: isInternal ? '#fffbeb' : '#ffffff',
                    color: isInternal ? '#b45309' : '#475569',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer',
                  }}
                >
                  <Lock size={12} /> Ghi chú nội bộ
                </button>
              </div>

              {templates.length > 0 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <FileText size={13} color="#64748b" />
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      handleTemplateSelect(e.target.value);
                      e.target.value = '';
                    }}
                    style={{ fontSize: '12px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                  >
                    <option value="">Chèn mẫu phản hồi...</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <textarea
              rows={3}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder={isInternal ? 'Nhập ghi chú nội bộ (người gửi sẽ không nhìn thấy)...' : 'Nhập nội dung phản hồi gửi tới người dùng...'}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                disabled={!noteContent.trim()}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: isInternal ? '#d97706' : '#0284c7',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                }}
              >
                <Send size={14} /> {isInternal ? 'Lưu ghi chú nội bộ' : 'Gửi phản hồi'}
              </button>
            </div>
          </form>

          {/* Audit History */}
          <div>
            <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <History size={14} /> Lịch sử hoạt động
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#475569' }}>
              {ticket.history.map((h) => (
                <div key={h.id}>
                  • <strong>{h.actorName}</strong> ({h.actorRole}): {h.action} — {new Date(h.timestamp).toLocaleString('vi-VN')}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <EscalateIssueModal
        isOpen={isEscalateModalOpen}
        ticket={ticket}
        onClose={() => setIsEscalateModalOpen(false)}
        onConfirm={(payload) => {
          onEscalate(ticket.id, payload);
          setIsEscalateModalOpen(false);
        }}
      />
    </div>
  );
};
