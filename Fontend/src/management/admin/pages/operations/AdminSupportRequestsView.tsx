import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  Send,
  RefreshCw,
  UserCheck,
  MessageSquare,
  Lock,
  Globe,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { supportTicketService } from '../../../support/services/support-ticket.service';
import type { SupportTicket, TicketStatus, TicketPriority } from '../../../support/types/support-ticket.types';
import { httpClient } from '../../../../core/api/client/http-client';

interface SupportStaffOption {
  id: string;
  name: string;
  email: string;
}

const STATUS_LABELS: Record<string, string> = {
  NEW: 'Mới tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  WAITING_STUDENT: 'Chờ học viên',
  RESOLVED: 'Đã giải quyết',
  CLOSED: 'Đã đóng',
};

const READ_STORAGE_KEY = 'zwh_admin_support_last_read_v1';

function loadLastReadMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLastReadMap(map: Record<string, string>) {
  try {
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export const AdminSupportRequestsView: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<TicketStatus | 'ALL'>('ALL');
  const [selectedPriority, setSelectedPriority] = useState<TicketPriority | 'ALL'>('ALL');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [staffOptions, setStaffOptions] = useState<SupportStaffOption[]>([]);
  const [lastReadMap, setLastReadMap] = useState<Record<string, string>>(loadLastReadMap);

  const [messageText, setMessageText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    try {
      const list = await supportTicketService.getTicketsAsync({
        status: selectedStatus,
        priority: selectedPriority,
        search: searchQuery,
      });
      setTickets(list);
      setErrorMsg(null);
      setSelectedTicketId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return list.length > 0 ? list[0].id : null;
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể tải danh sách ticket hỗ trợ.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedStatus, selectedPriority, searchQuery]);

  useEffect(() => {
    void loadTickets();
    const timer = setInterval(() => {
      void loadTickets();
    }, 10000);
    return () => clearInterval(timer);
  }, [loadTickets]);

  useEffect(() => {
    httpClient
      .get<any>('/admin/users?role=SUPPORT&page=1&pageSize=100')
      .then((res) => {
        if (res && Array.isArray(res.items)) {
          setStaffOptions(
            res.items.map((u: any) => ({
              id: u.id,
              name: u.name || u.displayName || u.email,
              email: u.email,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  const markTicketRead = useCallback((ticket: SupportTicket) => {
    setLastReadMap((prev) => {
      const next = { ...prev, [ticket.id]: new Date().toISOString() };
      saveLastReadMap(next);
      return next;
    });
  }, []);

  const getUnreadCount = useCallback(
    (ticket: SupportTicket) => {
      const lastReadIso = lastReadMap[ticket.id];
      const lastReadMs = lastReadIso ? new Date(lastReadIso).getTime() : 0;
      const notes = Array.isArray(ticket.notes) ? ticket.notes : [];
      return notes.filter((n: any) => {
        const ts = new Date(n.createdAt).getTime();
        return ts > lastReadMs && (n.authorRole || '').toUpperCase() !== 'ADMIN';
      }).length;
    },
    [lastReadMap]
  );

  const handleSelectTicket = (ticket: SupportTicket) => {
    setSelectedTicketId(ticket.id);
    markTicketRead(ticket);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !messageText.trim() || isSending) return;
    setIsSending(true);
    setErrorMsg(null);
    try {
      const clientMessageId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `adm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const updated = await supportTicketService.addNoteAsync(
        selectedTicket.id,
        messageText.trim(),
        'Quản trị viên (Admin)',
        isInternalNote,
        clientMessageId
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      markTicketRead(updated);
      setMessageText('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gửi tin nhắn thất bại.');
    } finally {
      setIsSending(false);
    }
  };

  const handleStatusChange = async (newStatus: TicketStatus) => {
    if (!selectedTicket) return;
    try {
      const updated = await supportTicketService.updateTicketStatusAsync(
        selectedTicket.id,
        newStatus,
        'Quản trị viên (Admin)'
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleAssignStaff = async (staffId: string) => {
    if (!selectedTicket) return;
    const staff = staffOptions.find((s) => s.id === staffId);
    try {
      const updated = await supportTicketService.assignTicketAsync(
        selectedTicket.id,
        staff ? staff.name : 'Chưa phân công',
        'Quản trị viên (Admin)',
        staff ? staff.id : null
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể phân công nhân viên hỗ trợ.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            borderRadius: '10px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
          }}
        >
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 2-Column Inbox Layout (stacks on mobile) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: '16px',
          minHeight: '580px',
          alignItems: 'stretch',
        }}
      >
        {/* Left Pane: Ticket List + Filters */}
        <aside
          aria-label="Danh sách ticket hỗ trợ"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-xl)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '12px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm mã vé, tiêu đề, người gửi..."
                  aria-label="Tìm kiếm ticket"
                  className="ds-input"
                  style={{ paddingLeft: '30px', width: '100%', height: '34px', fontSize: '12.5px' }}
                />
              </div>
              <button
                type="button"
                onClick={() => void loadTickets()}
                className="ds-btn ds-btn-secondary"
                aria-label="Làm mới danh sách ticket"
                style={{ height: '34px', padding: '0 10px' }}
              >
                <RefreshCw size={14} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              <select
                aria-label="Lọc trạng thái ticket"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as TicketStatus | 'ALL')}
                className="ds-input"
                style={{ height: '32px', fontSize: '12px' }}
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="NEW">Mới tiếp nhận</option>
                <option value="IN_PROGRESS">Đang xử lý</option>
                <option value="WAITING_STUDENT">Chờ học viên</option>
                <option value="RESOLVED">Đã giải quyết</option>
                <option value="CLOSED">Đã đóng</option>
              </select>

              <select
                aria-label="Lọc mức ưu tiên ticket"
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value as TicketPriority | 'ALL')}
                className="ds-input"
                style={{ height: '32px', fontSize: '12px' }}
              >
                <option value="ALL">Tất cả ưu tiên</option>
                <option value="URGENT">Khẩn cấp</option>
                <option value="HIGH">Cao</option>
                <option value="MEDIUM">Trung bình</option>
                <option value="LOW">Thấp</option>
              </select>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            {isLoading && tickets.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
                Đang tải danh sách ticket...
              </div>
            ) : tickets.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
                Không có ticket nào phù hợp bộ lọc.
              </div>
            ) : (
              tickets.map((t) => {
                const isSelected = t.id === selectedTicketId;
                const unread = getUnreadCount(t);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTicket(t)}
                    style={{
                      textAlign: 'left',
                      padding: '12px 14px',
                      border: 'none',
                      borderBottom: '1px solid var(--border)',
                      backgroundColor: isSelected ? 'var(--bg-subtle, #f1f5f9)' : 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--muted)' }}>
                        {(t as any).ticketCode || t.id.slice(0, 8)} · {t.priority}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {unread > 0 && (
                          <span
                            style={{
                              backgroundColor: 'var(--primary)',
                              color: '#fff',
                              borderRadius: '999px',
                              padding: '1px 6px',
                              fontSize: '11px',
                              fontWeight: 700,
                            }}
                          >
                            {unread}
                          </span>
                        )}
                        <span style={{ fontSize: '11px', fontWeight: 600 }}>
                          {STATUS_LABELS[t.status] || t.status}
                        </span>
                      </div>
                    </div>
                    <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--foreground)' }}>
                      {t.subject}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{t.studentName}</span>
                      <span>{t.assigneeName || 'Chưa phân công'}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Ticket Details + Chatbox */}
        <section
          aria-label="Chi tiết ticket và chatbox trao đổi"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-xl)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {!selectedTicket ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: '13.5px' }}>
              Chọn một ticket ở danh sách bên trái để xem chi tiết và trao đổi.
            </div>
          ) : (
            <>
              {/* Ticket Header & Controls */}
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>
                      {(selectedTicket as any).ticketCode || selectedTicket.id} · {selectedTicket.category} · {selectedTicket.priority}
                    </div>
                    <h3 style={{ margin: '2px 0 0', fontSize: '16px', fontWeight: 700 }}>{selectedTicket.subject}</h3>
                    <div style={{ fontSize: '12.5px', color: 'var(--muted)', marginTop: '4px' }}>
                      Người gửi: <strong>{selectedTicket.studentName}</strong> ({selectedTicket.studentEmail}) ·{' '}
                      <Clock size={12} style={{ verticalAlign: 'middle' }} /> {new Date(selectedTicket.createdAt).toLocaleString('vi-VN')}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                      <UserCheck size={14} />
                      <select
                        aria-label="Phân công nhân viên hỗ trợ"
                        value={selectedTicket.assigneeId || ''}
                        onChange={(e) => void handleAssignStaff(e.target.value)}
                        className="ds-input"
                        style={{ height: '32px', fontSize: '12px' }}
                      >
                        <option value="">Chưa phân công</option>
                        {staffOptions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <select
                      aria-label="Cập nhật trạng thái ticket"
                      value={selectedTicket.status}
                      onChange={(e) => void handleStatusChange(e.target.value as TicketStatus)}
                      className="ds-input"
                      style={{ height: '32px', fontSize: '12px', fontWeight: 600 }}
                    >
                      <option value="NEW">Mới tiếp nhận</option>
                      <option value="IN_PROGRESS">Đang xử lý</option>
                      <option value="WAITING_STUDENT">Chờ học viên</option>
                      <option value="RESOLVED">Đã giải quyết</option>
                      <option value="CLOSED">Đã đóng</option>
                    </select>
                  </div>
                </div>

                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-subtle, #f8fafc)',
                    border: '1px solid var(--border)',
                    fontSize: '13px',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {selectedTicket.description}
                </div>
              </div>

              {/* Chatbox Messages */}
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '14px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  maxHeight: '340px',
                }}
              >
                {(!selectedTicket.notes || selectedTicket.notes.length === 0) ? (
                  <div style={{ textAlign: 'center', color: 'var(--muted)', fontSize: '13px', padding: '24px 0' }}>
                    <MessageSquare size={20} style={{ marginBottom: '6px', opacity: 0.6 }} />
                    <div>Chưa có tin nhắn trao đổi nào trong ticket này.</div>
                  </div>
                ) : (
                  selectedTicket.notes.map((note: any) => {
                    const role = (note.authorRole || 'SUPPORT').toUpperCase();
                    const isAdmin = role === 'ADMIN';
                    return (
                      <div
                        key={note.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: `1px solid ${note.isInternal ? '#fde68a' : 'var(--border)'}`,
                          backgroundColor: note.isInternal ? '#fffbeb' : isAdmin ? '#eff6ff' : 'var(--bg-subtle, #f8fafc)',
                          alignSelf: isAdmin ? 'flex-end' : 'flex-start',
                          maxWidth: '85%',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: 'var(--muted)', marginBottom: '4px' }}>
                          <strong style={{ color: 'var(--foreground)' }}>{note.author}</strong>
                          <span style={{ fontWeight: 700, padding: '1px 6px', borderRadius: '4px', backgroundColor: 'rgba(0,0,0,0.06)' }}>
                            {role}
                          </span>
                          <span>
                            {note.isInternal ? (
                              <><Lock size={11} style={{ verticalAlign: 'middle' }} /> Nội bộ Admin/Support</>
                            ) : (
                              <><Globe size={11} style={{ verticalAlign: 'middle' }} /> Phản hồi người gửi</>
                            )}
                          </span>
                          <span>· {new Date(note.createdAt).toLocaleString('vi-VN')}</span>
                        </div>
                        <div style={{ fontSize: '13px', whiteSpace: 'pre-wrap' }}>{note.content}</div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Message Input */}
              <form
                onSubmit={handleSendMessage}
                style={{
                  padding: '12px 18px',
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                  <div style={{ display: 'flex', gap: '14px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer', fontWeight: isInternalNote ? 700 : 500 }}>
                      <input
                        type="radio"
                        name="noteVisibility"
                        checked={isInternalNote}
                        onChange={() => setIsInternalNote(true)}
                      />
                      Ghi chú nội bộ (Admin ↔ Support)
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer', fontWeight: !isInternalNote ? 700 : 500 }}>
                      <input
                        type="radio"
                        name="noteVisibility"
                        checked={!isInternalNote}
                        onChange={() => setIsInternalNote(false)}
                      />
                      Phản hồi công khai (gửi tới người báo cáo)
                    </label>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder={isInternalNote ? 'Nhập tin nhắn nội bộ cho Support...' : 'Nhập phản hồi gửi tới người gửi ticket...'}
                    aria-label="Nội dung tin nhắn ticket"
                    className="ds-input"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="submit"
                    disabled={isSending || !messageText.trim()}
                    className="ds-btn ds-btn-primary"
                    style={{ gap: '6px' }}
                  >
                    <Send size={14} />
                    {isSending ? 'Đang gửi...' : 'Gửi'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminSupportRequestsView;
