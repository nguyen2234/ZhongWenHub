import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, LifeBuoy, Plus, RefreshCw, Send, X } from 'lucide-react';
import { PageHeader } from '../../shared/components';
import { getTeacherVisibleSupportNotes, teacherSupportService, type TeacherSupportTicket } from '../services/teacher-support.service';
import './teacher-support.css';

const statusLabels: Record<string, string> = { NEW: 'Mới', OPEN: 'Đang mở', IN_PROGRESS: 'Đang xử lý', WAITING_STUDENT: 'Chờ phản hồi', WAITING_CUSTOMER: 'Chờ phản hồi', ESCALATED: 'Đã chuyển tuyến', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng', REOPENED: 'Đã mở lại' };
const categoryLabels: Record<string, string> = { TECHNICAL: 'Kỹ thuật', CONTENT: 'Nội dung', ACCOUNT: 'Tài khoản', BILLING: 'Thanh toán / gói học', OTHER: 'Khác' };
const priorityLabels: Record<string, string> = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', URGENT: 'Khẩn cấp' };
const dateTime = (value: string) => new Date(value).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });

export const TeacherSupportPage: React.FC = () => {
  const [tickets, setTickets] = useState<TeacherSupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('TECHNICAL');
  const [priority, setPriority] = useState('MEDIUM');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const selected = tickets.find((ticket) => ticket.id === selectedId) ?? null;

  const loadTickets = useCallback(async (preferredId?: string) => {
    setLoading(true); setError(''); setSuccess('');
    try {
      const list = await teacherSupportService.listMine();
      setTickets(list);
      setSelectedId((current) => {
        const target = preferredId || current;
        return target && list.some((item) => item.id === target) ? target : list[0]?.id || '';
      });
    } catch {
      setError('Không thể tải các yêu cầu hỗ trợ. Hãy thử kết nối lại.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    teacherSupportService.listMine().then((list) => {
      if (!active) return;
      setTickets(list);
      setSelectedId((current) => current && list.some((item) => item.id === current) ? current : list[0]?.id || '');
    }).catch(() => { if (active) setError('Không thể tải các yêu cầu hỗ trợ. Hãy thử kết nối lại.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const createTicket = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!subject.trim() || !description.trim() || creating) return;
    setCreating(true); setError(''); setSuccess('');
    try {
      const created = await teacherSupportService.create({ subject: subject.trim(), description: description.trim(), category, priority });
      setSubject(''); setDescription(''); setShowCreate(false); setSuccess('Yêu cầu hỗ trợ đã được gửi.');
      await loadTickets(created.id);
    } catch { setError('Không thể gửi yêu cầu. Nội dung vẫn được giữ lại để bạn thử lại.'); }
    finally { setCreating(false); }
  };
  const sendReply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !replyText.trim() || sendingReply) return;
    setSendingReply(true); setError(''); setSuccess('');
    try {
      const updated = await teacherSupportService.reply(selected.id, replyText.trim());
      setTickets((current) => current.map((ticket) => ticket.id === updated.id ? updated : ticket));
      setReplyText(''); setSuccess('Phản hồi đã được gửi.');
    } catch { setError('Không thể gửi phản hồi. Tin nhắn vẫn được giữ lại để bạn thử lại.'); }
    finally { setSendingReply(false); }
  };

  return <main className="teacher-support">
    <PageHeader title="Trung tâm hỗ trợ" subtitle="Gửi yêu cầu đến đội ngũ hỗ trợ và theo dõi trao đổi trong cùng một nơi."
      actions={<div className="ts-header-actions"><button type="button" className="ds-btn ds-btn-outline" onClick={() => void loadTickets()} disabled={loading}><RefreshCw size={15}/>Làm mới</button><button type="button" className="ds-btn ds-btn-primary" onClick={() => { setShowCreate((value) => !value); setError(''); }}><Plus size={15}/>{showCreate ? 'Ẩn biểu mẫu' : 'Tạo yêu cầu'}</button></div>} />
    {error && <div className="ts-alert" role="alert"><AlertCircle size={17}/><span>{error}</span><button type="button" onClick={() => void loadTickets()}>Thử tải lại</button></div>}
    {success && <div className="ts-success" role="status">{success}<button aria-label="Đóng thông báo" onClick={() => setSuccess('')}><X size={15}/></button></div>}
    {showCreate && <form className="ts-create" onSubmit={createTicket}>
      <div className="ts-create-head"><div><span className="ts-eyebrow">YÊU CẦU MỚI</span><h2>Mô tả vấn đề cần hỗ trợ</h2></div><button type="button" className="ts-icon-button" aria-label="Đóng biểu mẫu" onClick={() => setShowCreate(false)}><X size={18}/></button></div>
      <label className="ts-control"><span>Tiêu đề</span><input maxLength={180} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Tóm tắt vấn đề" required/></label>
      <div className="ts-create-row"><label className="ts-control"><span>Danh mục</span><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="TECHNICAL">Kỹ thuật</option><option value="CONTENT">Nội dung</option><option value="ACCOUNT">Tài khoản</option><option value="BILLING">Thanh toán / gói học</option><option value="OTHER">Khác</option></select></label><label className="ts-control"><span>Mức ưu tiên</span><select value={priority} onChange={(e) => setPriority(e.target.value)}><option value="LOW">Thấp</option><option value="MEDIUM">Trung bình</option><option value="HIGH">Cao</option><option value="URGENT">Khẩn cấp</option></select></label></div>
      <label className="ts-control"><span>Chi tiết</span><textarea rows={4} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mô tả các bước, thời điểm hoặc thông tin giúp đội ngũ hỗ trợ xử lý…" required/></label>
      <div className="ts-form-footer"><span>{description.length}/5000 ký tự</span><button type="submit" className="ds-btn ds-btn-primary" disabled={creating || !subject.trim() || !description.trim()}>{creating ? 'Đang gửi…' : 'Gửi yêu cầu'}</button></div>
    </form>}
    <section className="ts-workspace" aria-label="Yêu cầu hỗ trợ">
      <aside className="ts-list-panel"><div className="ts-list-head"><div><h2>Yêu cầu của tôi</h2><span>{tickets.length} yêu cầu</span></div><LifeBuoy size={20}/></div>
        {loading ? <div className="ts-empty">Đang tải yêu cầu…</div> : error && tickets.length === 0 ? <div className="ts-empty">Tải danh sách chưa thành công.</div> : tickets.length === 0 ? <div className="ts-empty"><LifeBuoy size={24}/><strong>Chưa có yêu cầu hỗ trợ</strong><span>Tạo yêu cầu mới nếu bạn cần trợ giúp.</span></div> : <div className="ts-ticket-list">{tickets.map((ticket) => <button type="button" key={ticket.id} onClick={() => { setSelectedId(ticket.id); setError(''); setSuccess(''); }} className={`ts-ticket ${ticket.id === selectedId ? 'is-selected' : ''}`} aria-current={ticket.id === selectedId ? 'true' : undefined}><span className="ts-ticket-meta"><span>{ticket.ticketCode}</span><span className={`ts-status status-${ticket.status.toLowerCase()}`}>{statusLabels[ticket.status] || ticket.status}</span></span><strong>{ticket.subject}</strong><span className="ts-ticket-meta"><span>{categoryLabels[ticket.category] || ticket.category}</span><span>{dateTime(ticket.updatedAt || ticket.createdAt)}</span></span></button>)}</div>}
      </aside>
      <article className="ts-detail-panel">{!selected ? <div className="ts-empty ts-detail-empty"><LifeBuoy size={26}/><strong>Chọn một yêu cầu</strong><span>Chi tiết và trao đổi sẽ hiển thị ở đây.</span></div> : <>
        <header className="ts-detail-head"><div className="ts-detail-meta"><span>{selected.ticketCode}</span><span className={`ts-status status-${selected.status.toLowerCase()}`}>{statusLabels[selected.status] || selected.status}</span></div><h2>{selected.subject}</h2><p>{selected.description}</p><div className="ts-detail-tags"><span>{categoryLabels[selected.category] || selected.category}</span><span>Ưu tiên: {priorityLabels[selected.priority] || selected.priority}</span><span>Tạo lúc {dateTime(selected.createdAt)}</span></div></header>
        <div className="ts-conversation"><h3>Trao đổi <span>{getTeacherVisibleSupportNotes(selected.notes).length}</span></h3>{getTeacherVisibleSupportNotes(selected.notes).length === 0 ? <div className="ts-empty ts-notes-empty">Chưa có phản hồi. Đội ngũ hỗ trợ sẽ trao đổi tại đây.</div> : getTeacherVisibleSupportNotes(selected.notes).map((note) => <div className={`ts-note ${note.authorRole === 'TEACHER' ? 'is-owner' : ''}`} key={note.id}><div><strong>{note.author}</strong><span>{dateTime(note.createdAt)}</span></div><p>{note.content}</p></div>)}</div>
        <form className="ts-reply" onSubmit={sendReply}><label className="ts-control"><span>Gửi phản hồi cho đội ngũ hỗ trợ</span><textarea value={replyText} maxLength={3000} rows={3} onChange={(e) => setReplyText(e.target.value)} placeholder="Viết nội dung phản hồi…" required/></label><div className="ts-form-footer"><span>Tin nhắn chỉ hiển thị trong cuộc trao đổi hỗ trợ.</span><button type="submit" className="ds-btn ds-btn-primary" disabled={sendingReply || !replyText.trim()}><Send size={15}/>{sendingReply ? 'Đang gửi…' : 'Gửi phản hồi'}</button></div></form>
      </>}</article>
    </section>
  </main>;
};
export default TeacherSupportPage;
