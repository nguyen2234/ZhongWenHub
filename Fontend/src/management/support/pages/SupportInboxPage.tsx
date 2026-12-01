import React, { useState, useEffect, useCallback } from 'react';
import { MessageSquare, Search, RefreshCw, ExternalLink } from 'lucide-react';
import { PageHeader } from '../../shared/components';
import { supportTicketService } from '../services/support-ticket.service';
import type { SupportInboxThread, SupportTicket, TicketStatus } from '../types/support-ticket.types';
import { TicketDetailDrawer } from '../components/TicketDetailDrawer';

export const SupportInboxPage: React.FC = () => {
  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | 'MINE' | 'NEW'>('ALL');
  const [search, setSearch] = useState('');
  const [threads, setThreads] = useState<SupportInboxThread[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadThreads = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await supportTicketService.getInboxThreadsAsync(filter, search, signal);
      setThreads(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setError(err?.message || 'Không thể tải hộp thư hỗ trợ.');
    }
  }, [filter, search]);

  useEffect(() => {
    const controller = new AbortController();
    const initial = window.setTimeout(() => {
      void loadThreads(controller.signal);
    }, 0);
    const timer = window.setInterval(() => {
      void loadThreads(controller.signal);
    }, 30000);
    return () => {
      controller.abort();
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [loadThreads]);

  const handleOpenThread = async (ticketId: string) => {
    try {
      const detail = await supportTicketService.getTicketByIdAsync(ticketId);
      setSelectedTicket(detail);
    } catch (err: any) {
      setError(err?.message || 'Không thể mở chi tiết hội thoại.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <PageHeader title="Hộp thư hỗ trợ" subtitle="Theo dõi hội thoại từ SupportTicket và phản hồi nhanh tới người dùng" />

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>
          {error}
        </div>
      )}

      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(
              [
                { id: 'ALL', label: 'Tất cả hội thoại' },
                { id: 'UNREAD', label: 'Chờ Support trả lời' },
                { id: 'NEW', label: 'Mới / Mở lại' },
                { id: 'MINE', label: 'Của tôi' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: 600,
                  border: '1px solid',
                  borderColor: filter === f.id ? '#0284c7' : '#e2e8f0',
                  backgroundColor: filter === f.id ? '#f0f9ff' : '#ffffff',
                  color: filter === f.id ? '#0369a1' : '#475569',
                  cursor: 'pointer',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm hội thoại..."
                style={{ padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              />
            </div>
            <button
              type="button"
              onClick={() => void loadThreads()}
              style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}
            >
              <RefreshCw size={13} /> Làm mới
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {threads.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
              Chưa có hội thoại nào khớp bộ lọc.
            </div>
          ) : (
            threads.map((th) => (
              <button
                key={th.ticketId}
                type="button"
                onClick={() => void handleOpenThread(th.ticketId)}
                style={{
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: th.needsStaffReply ? '1px solid #38bdf8' : '1px solid #e2e8f0',
                  backgroundColor: th.needsStaffReply ? '#f0f9ff' : '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#0284c7', fontWeight: 700 }}>
                    <MessageSquare size={13} />
                    <span>{th.ticketCode}</span>
                    <span>· {th.studentName} ({th.requesterRole})</span>
                    {th.needsStaffReply && (
                      <span style={{ padding: '2px 6px', borderRadius: '999px', backgroundColor: '#0284c7', color: '#ffffff', fontSize: '10px' }}>
                        Cần phản hồi
                      </span>
                    )}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '2px', color: '#0f172a' }}>{th.subject}</div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {th.lastMessageAuthor}: {th.lastMessagePreview}
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '11px', color: '#64748b' }}>
                  <div>{th.status}</div>
                  <div>{new Date(th.lastActivityAt).toLocaleString('vi-VN')}</div>
                  <ExternalLink size={13} style={{ marginTop: '4px' }} />
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      <TicketDetailDrawer
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
        onUpdateStatus={async (id, st: TicketStatus, note) => {
          const updated = await supportTicketService.updateTicketStatusAsync(id, st, 'Support Staff', note);
          setSelectedTicket(updated);
          void loadThreads();
        }}
        onClaim={async (id) => {
          const updated = await supportTicketService.claimTicketAsync(id);
          setSelectedTicket(updated);
          void loadThreads();
        }}
        onAddNote={async (id, content, isInternal) => {
          const updated = await supportTicketService.addNoteAsync(id, content, 'Support Staff', isInternal);
          setSelectedTicket(updated);
          void loadThreads();
        }}
        onEscalate={async (id, payload) => {
          const updated = await supportTicketService.escalateTicketAsync(id, payload);
          setSelectedTicket(updated);
          void loadThreads();
        }}
        onTicketUpdated={(updated) => {
          setSelectedTicket(updated);
          void loadThreads();
        }}
      />
    </div>
  );
};
