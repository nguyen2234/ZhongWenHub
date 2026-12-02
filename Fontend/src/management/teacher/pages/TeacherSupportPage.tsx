import React, { useState, useEffect, useCallback } from 'react';
import { LifeBuoy, Plus, Send, RefreshCw, AlertCircle } from 'lucide-react';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import { PageHeader } from '../../shared/components';

interface TicketNote {
  id: string;
  author: string;
  content: string;
  createdAt: string;
  isInternal: boolean;
  authorRole: string;
}

interface SupportTicket {
  id: string;
  ticketCode: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assigneeName: string;
  createdAt: string;
  updatedAt?: string;
  notes: TicketNote[];
}

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  return `${base.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
}

function getHeaders(): HeadersInit {
  const token = authTokenService.getAccessToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export const TeacherSupportPage: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create form
  const [showCreate, setShowCreate] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('TECHNICAL');
  const [priority, setPriority] = useState('MEDIUM');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Reply
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadTickets = useCallback(async (preferredId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(getApiUrl('/support/tickets/me'), { headers: getHeaders() });
      if (!res.ok) throw new Error('Không thể tải danh sách yêu cầu hỗ trợ.');
      const list = (await res.json()) as SupportTicket[];
      setTickets(list);
      setSelected((prev) => {
        const targetId = preferredId ?? prev?.id;
        if (targetId) {
          const found = list.find((t) => t.id === targetId);
          if (found) return found;
        }
        return list.length > 0 ? list[0] : null;
      });
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải dữ liệu hỗ trợ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;
    try {
      setCreating(true);
      setError(null);
      const res = await fetch(getApiUrl('/support/tickets'), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ subject: subject.trim(), category, priority, description: description.trim() }),
      });
      if (!res.ok) throw new Error('Không thể gửi yêu cầu hỗ trợ.');
      const created = (await res.json()) as SupportTicket;
      setSubject('');
      setDescription('');
      setShowCreate(false);
      setSelected(created);
      await loadTickets(created.id);
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo ticket.');
    } finally {
      setCreating(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    try {
      setSendingReply(true);
      setError(null);
      const res = await fetch(getApiUrl(`/support/tickets/${selected.id}/replies`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ content: replyText.trim(), isInternal: false }),
      });
      if (!res.ok) throw new Error('Không thể gửi tin nhắn.');
      const updated = (await res.json()) as SupportTicket;
      setReplyText('');
      setSelected(updated);
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err: any) {
      setError(err?.message || 'Không thể gửi phản hồi.');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Hỗ trợ vận hành"
        subtitle="Gửi báo cáo sự cố, theo dõi tiến độ xử lý và trao đổi trực tiếp với đội ngũ Hỗ trợ."
        actions={
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => void loadTickets()} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
              <RefreshCw size={14} /> Làm mới
            </button>
            <button type="button" onClick={() => setShowCreate((v) => !v)} className="ds-btn ds-btn-primary ds-btn-sm" style={{ gap: '6px' }}>
              <Plus size={14} /> Tạo báo cáo sự cố
            </button>
          </div>
        }
      />

      {error && (
        <div style={{ padding: '10px 14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h3 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700 }}>Gửi yêu cầu hỗ trợ mới</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '10px' }}>
            <input type="text" className="ds-input ds-input-sm" placeholder="Tiêu đề sự cố *" value={subject} onChange={(e) => setSubject(e.target.value)} required />
            <select className="ds-input ds-input-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="TECHNICAL">Kỹ thuật</option>
              <option value="CONTENT">Nội dung</option>
              <option value="ACCOUNT">Tài khoản</option>
              <option value="BILLING">Thanh toán / Gói học</option>
              <option value="OTHER">Khác</option>
            </select>
            <select className="ds-input ds-input-sm" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="LOW">Thấp</option>
              <option value="MEDIUM">Trung bình</option>
              <option value="HIGH">Cao</option>
              <option value="URGENT">Khẩn cấp</option>
            </select>
          </div>
          <textarea className="ds-input ds-input-sm" rows={3} placeholder="Mô tả chi tiết vấn đề..." value={description} onChange={(e) => setDescription(e.target.value)} required />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" onClick={() => setShowCreate(false)} className="ds-btn ds-btn-outline ds-btn-sm">Hủy</button>
            <button type="submit" disabled={creating} className="ds-btn ds-btn-primary ds-btn-sm">
              {creating ? 'Đang gửi...' : 'Gửi báo cáo'}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(0, 1.8fr)', gap: 'var(--space-4)', alignItems: 'start' }}>
        {/* Ticket List */}
        <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 'var(--space-8)', textAlign: 'center', color: 'var(--muted)' }}>Đang tải...</div>
          ) : tickets.length === 0 ? (
            <div style={{ padding: 'var(--space-8)', textAlign: 'center', color: 'var(--muted)' }}>
              <LifeBuoy size={24} style={{ opacity: 0.5, marginBottom: '8px' }} />
              <div>Chưa có yêu cầu hỗ trợ nào.</div>
            </div>
          ) : (
            tickets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelected(t)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '12px 14px',
                  border: 'none',
                  borderBottom: '1px solid var(--border)',
                  backgroundColor: selected?.id === t.id ? 'rgba(37, 99, 235, 0.06)' : 'transparent',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--muted)' }}>
                  <span>{t.ticketCode}</span>
                  <span style={{ fontWeight: 600 }}>{t.status}</span>
                </div>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginTop: '4px' }}>{t.subject}</div>
              </button>
            ))
          )}
        </div>

        {/* Conversation */}
        <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {!selected ? (
            <div style={{ color: 'var(--muted)', fontSize: 'var(--text-sm)' }}>Chọn một báo cáo để xem hội thoại.</div>
          ) : (
            <>
              <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
                <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{selected.ticketCode} • {selected.category} • {selected.status}</div>
                <h3 style={{ margin: '4px 0 0', fontSize: 'var(--text-base)', fontWeight: 700 }}>{selected.subject}</h3>
                <p style={{ margin: '6px 0 0', fontSize: 'var(--text-sm)', color: 'var(--text)' }}>{selected.description}</p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
                {selected.notes.length === 0 ? (
                  <div style={{ color: 'var(--muted)', fontSize: 'var(--text-xs)' }}>Chưa có phản hồi nào.</div>
                ) : (
                  selected.notes.map((n) => (
                    <div key={n.id} style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: '8px', backgroundColor: n.authorRole === 'TEACHER' ? 'rgba(37,99,235,0.04)' : 'var(--bg-subtle, #f8fafc)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--muted)', marginBottom: '4px' }}>
                        <strong>{n.author} ({n.authorRole})</strong>
                        <span>{new Date(n.createdAt).toLocaleString('vi-VN')}</span>
                      </div>
                      <div style={{ fontSize: 'var(--text-sm)' }}>{n.content}</div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleReply} style={{ display: 'flex', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                <input
                  type="text"
                  className="ds-input ds-input-sm"
                  style={{ flex: 1 }}
                  placeholder="Nhập tin nhắn gửi Support..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  required
                />
                <button type="submit" disabled={sendingReply} className="ds-btn ds-btn-primary ds-btn-sm" style={{ gap: '6px' }}>
                  <Send size={13} /> Gửi
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default TeacherSupportPage;
