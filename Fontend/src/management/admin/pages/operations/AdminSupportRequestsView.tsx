import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Clock3, Mail, RefreshCw, Search, Send, UserRound } from 'lucide-react';
import { adminOperationsService, type AdminSupportRequest } from '../../services/admin-operations.service';

const statusLabel: Record<string, string> = { NEW: 'Chưa phản hồi', IN_PROGRESS: 'Chưa phản hồi', WAITING_STUDENT: 'Chưa phản hồi', RESOLVED: 'Đã phản hồi', CLOSED: 'Đã đóng' };

export const AdminSupportRequestsView: React.FC = () => {
  const [items, setItems] = useState<AdminSupportRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('ALL');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminOperationsService.getAdminSupportRequests(status, query);
      setItems(rows);
      setSelectedId((current) => current && rows.some((row) => row.id === current) ? current : rows[0]?.id ?? null);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được yêu cầu hỗ trợ.'); }
    finally { setLoading(false); }
  }, [status, query]);

  useEffect(() => { void load(); }, [load]);
  const selected = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId]);
  const counts = useMemo(() => ({ open: items.filter((item) => !['RESOLVED', 'CLOSED'].includes(item.status)).length, replied: items.filter((item) => item.status === 'RESOLVED').length, closed: items.filter((item) => item.status === 'CLOSED').length }), [items]);

  const sendResponse = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !message.trim() || sending) return;
    setSending(true); setError(''); setNotice('');
    try {
      const updated = await adminOperationsService.sendAdminSupportResponse(selected.id, message.trim());
      setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
      setMessage(''); setNotice('Email phản hồi đã được gửi.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Gửi email phản hồi thất bại. Bạn có thể thử lại.'); }
    finally { setSending(false); }
  };

  const closeRequest = async () => {
    if (!selected) return;
    try { const updated = await adminOperationsService.closeAdminSupportRequest(selected.id); setItems((current) => current.map((item) => item.id === updated.id ? updated : item)); setNotice('Yêu cầu đã được đóng.'); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không thể đóng yêu cầu.'); }
  };

  return <section style={{ display: 'grid', gap: 18, color: '#251d20' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 16, flexWrap: 'wrap' }}>
      <div><p style={{ margin: '0 0 6px', color: '#71666a', fontSize: 13 }}>VẬN HÀNH / HỖ TRỢ</p><h2 style={{ margin: 0, fontSize: 25 }}>Yêu cầu hỗ trợ</h2><p style={{ margin: '7px 0 0', color: '#71666a' }}>Tiếp nhận yêu cầu và phản hồi trực tiếp qua email.</p></div>
      <button type="button" className="ds-btn ds-btn-secondary" onClick={() => void load()}><RefreshCw size={15} /> Làm mới</button>
    </header>
    <div style={{ display: 'flex', gap: 28, padding: '14px 0', borderBlock: '1px solid #e7deda', flexWrap: 'wrap' }}>
      <span><b>{counts.open}</b> <small>Chưa phản hồi</small></span><span><b>{counts.replied}</b> <small>Đã phản hồi</small></span><span><b>{counts.closed}</b> <small>Đã đóng</small></span>
    </div>
    {(error || notice) && <div role={error ? 'alert' : 'status'} style={{ padding: 12, background: error ? '#fff1f0' : '#eef6ef', color: error ? '#9a3128' : '#315d3a', display: 'flex', alignItems: 'center', gap: 8 }}>{error ? <AlertCircle size={16} /> : <Check size={16} />}{error || notice}</div>}
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(270px, .8fr) minmax(0, 1.7fr)', minHeight: 570, border: '1px solid #e7deda', background: '#fff' }}>
      <aside style={{ borderRight: '1px solid #e7deda', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div style={{ padding: 14, display: 'grid', gap: 10, borderBottom: '1px solid #e7deda' }}>
          <label style={{ position: 'relative' }}><Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: '#71666a' }} /><input className="ds-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm người gửi, email, nội dung" style={{ width: '100%', paddingLeft: 32 }} /></label>
          <select className="ds-input" aria-label="Lọc trạng thái" value={status} onChange={(e) => setStatus(e.target.value)}><option value="ALL">Tất cả yêu cầu</option><option value="NEW">Chưa phản hồi</option><option value="RESOLVED">Đã phản hồi</option><option value="CLOSED">Đã đóng</option></select>
        </div>
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {loading && !items.length ? <p style={{ padding: 20, color: '#71666a' }}>Đang tải yêu cầu…</p> : !items.length ? <p style={{ padding: 20, color: '#71666a' }}>Chưa có yêu cầu phù hợp.</p> : items.map((item) => <button key={item.id} type="button" onClick={() => { setSelectedId(item.id); setNotice(''); }} style={{ width: '100%', textAlign: 'left', padding: 15, border: 0, borderBottom: '1px solid #eee8e5', borderLeft: selectedId === item.id ? '3px solid #642638' : '3px solid transparent', background: selectedId === item.id ? '#faf6f5' : '#fff', cursor: 'pointer' }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: '#71666a' }}><span>{item.ticketCode}</span><span>{statusLabel[item.status] || item.status}</span></span><strong style={{ display: 'block', marginTop: 8 }}>{item.subject}</strong><span style={{ display: 'block', marginTop: 5, fontSize: 13, color: '#71666a' }}>{item.requesterName} · {new Date(item.createdAt).toLocaleDateString('vi-VN')}</span>
          </button>)}
        </div>
      </aside>
      <article style={{ padding: '22px clamp(16px, 3vw, 34px)', minWidth: 0 }}>
        {!selected ? <div style={{ padding: '60px 10px', textAlign: 'center', color: '#71666a' }}><Mail size={24} /><p>Chọn một yêu cầu để xem nội dung.</p></div> : <>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'start' }}><div><small style={{ color: '#71666a' }}>{selected.ticketCode} · {selected.category}</small><h3 style={{ margin: '7px 0', fontSize: 21 }}>{selected.subject}</h3></div><span style={{ color: '#642638', fontSize: 13, fontWeight: 600 }}>{statusLabel[selected.status] || selected.status}</span></div>
          <div style={{ display: 'flex', gap: 16, color: '#71666a', fontSize: 13, flexWrap: 'wrap', paddingBottom: 18, borderBottom: '1px solid #e7deda' }}><span><UserRound size={14} /> {selected.requesterName}</span><a href={`mailto:${selected.requesterEmail}`} style={{ color: 'inherit' }}>{selected.requesterEmail}</a><span><Clock3 size={14} /> {new Date(selected.createdAt).toLocaleString('vi-VN')}</span></div>
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, padding: '22px 0', minHeight: 100 }}>{selected.description}</div>
          {selected.adminResponse && <div style={{ padding: 14, background: '#faf6f5', borderLeft: '3px solid #642638', marginBottom: 18 }}><small style={{ color: '#71666a' }}>Phản hồi {selected.adminResponderName || 'Admin'} · {selected.adminResponseSentAt ? new Date(selected.adminResponseSentAt).toLocaleString('vi-VN') : ''}</small><p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{selected.adminResponse}</p></div>}
          {selected.status !== 'CLOSED' && <form onSubmit={(e) => void sendResponse(e)} style={{ borderTop: '1px solid #e7deda', paddingTop: 18 }}><label htmlFor="support-response" style={{ display: 'block', fontWeight: 650, marginBottom: 8 }}>Soạn email phản hồi</label><textarea id="support-response" className="ds-input" rows={5} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Viết nội dung gửi tới email người yêu cầu…" style={{ width: '100%', resize: 'vertical' }} /><div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 10, flexWrap: 'wrap' }}><span style={{ color: '#71666a', fontSize: 12 }}>{message.length}/4000 · Gửi tới {selected.requesterEmail}</span><button type="submit" disabled={sending || !message.trim()} className="ds-btn ds-btn-primary"><Send size={15} />{sending ? 'Đang gửi…' : selected.responseDeliveryStatus === 'FAILED' ? 'Gửi lại email' : 'Gửi email phản hồi'}</button></div></form>}
          <footer style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 18 }}>{selected.status !== 'CLOSED' && <button type="button" className="ds-btn ds-btn-secondary" onClick={() => void closeRequest()}>Đóng yêu cầu</button>}</footer>
        </>}
      </article>
    </div>
  </section>;
};

export default AdminSupportRequestsView;
