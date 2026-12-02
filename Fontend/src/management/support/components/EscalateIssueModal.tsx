import React, { useState } from 'react';
import { X, Send, AlertTriangle } from 'lucide-react';
import type { SupportTicket } from '../types/support-ticket.types';

export interface EscalateIssueModalProps {
  isOpen: boolean;
  ticket: SupportTicket | null;
  onClose: () => void;
  onConfirm: (payload: { targetRole: string; reason: string; contentIssueId?: string }) => void;
}

export const EscalateIssueModal: React.FC<EscalateIssueModalProps> = ({
  isOpen,
  ticket,
  onClose,
  onConfirm,
}) => {
  const [targetRole, setTargetRole] = useState<'ADMIN' | 'CONTENT_MANAGER' | 'TEACHER'>('CONTENT_MANAGER');
  const [reason, setReason] = useState('');
  const [contentIssueId, setContentIssueId] = useState('');
  const [prevTicketId, setPrevTicketId] = useState<string | undefined>(ticket?.id);

  if (ticket && ticket.id !== prevTicketId) {
    setPrevTicketId(ticket.id);
    setTargetRole(ticket.category === 'CONTENT' || ticket.category === 'HSK_CURRICULUM' ? 'CONTENT_MANAGER' : 'ADMIN');
    setReason('');
    setContentIssueId(ticket.contentIssueId || '');
  }

  if (!isOpen || !ticket) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    onConfirm({
      targetRole,
      reason: reason.trim(),
      contentIssueId: contentIssueId.trim() || undefined,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="escalate-modal-title"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(3px)',
        zIndex: 'var(--z-modal)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '540px',
          backgroundColor: 'var(--surface, #ffffff)',
          borderRadius: '14px',
          border: '1px solid var(--border, #e2e8f0)',
          boxShadow: '0 24px 48px rgba(15, 23, 42, 0.2)',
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
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={18} color="#d97706" />
            <h3 id="escalate-modal-title" style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
              Chuyển cấp yêu cầu [{ticket.ticketCode}]
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              Bộ phận tiếp nhận có thẩm quyền
            </label>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as 'ADMIN' | 'CONTENT_MANAGER' | 'TEACHER')}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border, #cbd5e1)',
                fontSize: '14px',
              }}
            >
              <option value="CONTENT_MANAGER">Quản lý học liệu (Content Manager)</option>
              <option value="TEACHER">Giáo viên phụ trách (Teacher)</option>
              <option value="ADMIN">Quản trị viên hệ thống (Admin)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
              Lý do chuyển cấp (bắt buộc)
            </label>
            <textarea
              required
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Mô tả rõ nguyên nhân vượt thẩm quyền Support và thông tin cần xử lý..."
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border, #cbd5e1)',
                fontSize: '14px',
                resize: 'vertical',
              }}
            />
          </div>

          {targetRole === 'CONTENT_MANAGER' && (
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                Mã học liệu / Issue liên quan (tùy chọn)
              </label>
              <input
                type="text"
                value={contentIssueId}
                onChange={(e) => setContentIssueId(e.target.value)}
                placeholder="Ví dụ: HSK3-GRAM-012"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border, #cbd5e1)',
                  fontSize: '14px',
                }}
              />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid var(--border, #cbd5e1)',
                backgroundColor: 'transparent',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={!reason.trim()}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#d97706',
                color: '#ffffff',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <Send size={15} /> Xác nhận chuyển cấp
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
