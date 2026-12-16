import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Archive, Check, CheckCheck, ChevronLeft, ChevronRight, Clock3, Inbox, Mail, RefreshCw, Search, Send, UserRound } from 'lucide-react';
import { adminOperationsService, type AdminSupportRequest } from '../../services/admin-operations.service';
import { supportTicketService } from '../../../support/services/support-ticket.service';
import type { SupportTicket } from '../../../support/types/support-ticket.types';
import { getSupportPage } from './admin-support-pagination';
import './admin-support-inbox.css';

type StatusFilter = 'ALL' | 'NEW' | 'RESOLVED' | 'CLOSED';
const statusLabel: Record<string, string> = { NEW: 'Chưa phản hồi', IN_PROGRESS: 'Chưa phản hồi', WAITING_STUDENT: 'Chưa phản hồi', RESOLVED: 'Đã phản hồi', CLOSED: 'Đã đóng' };
const date = (value: string, options?: Intl.DateTimeFormatOptions) => new Date(value).toLocaleString('vi-VN', options ?? { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export const AdminSupportRequestsView: React.FC = () => {
  const [items, setItems] = useState<AdminSupportRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [mobileDetail, setMobileDetail] = useState(false);
  const [ticketDetail, setTicketDetail] = useState<SupportTicket | null>(null);
  const [escalationReason, setEscalationReason] = useState('');
  const [ticketBusy, setTicketBusy] = useState(false);
  const [page, setPage] = useState(1);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    try {
      const rows = await adminOperationsService.getAdminSupportRequests(status, query);
      if (currentRequest !== requestId.current) return;
      setItems(rows);
      setError('');
    } catch (e) { if (currentRequest === requestId.current) setError(e instanceof Error ? e.message : 'Không tải được yêu cầu hỗ trợ.'); }
    finally { if (currentRequest === requestId.current) setLoading(false); }
  }, [status, query]);

  useEffect(() => { void load(); return () => { requestId.current++; }; }, [load]);
  const resultPage = useMemo(() => getSupportPage(items, page), [items, page]);
  useEffect(() => {
    if (page !== resultPage.page) setPage(resultPage.page);
    setSelectedId((current) => resultPage.items.some((item) => item.id === current) ? current : resultPage.items[0]?.id ?? null);
  }, [page, resultPage]);
  useEffect(() => {
    let active = true;
    setTicketDetail(null);
    setEscalationReason('');
    if (selectedId) void supportTicketService.getTicketByIdAsync(selectedId).then((ticket) => {
      if (active) setTicketDetail(ticket);
    }).catch((e: unknown) => {
      if (active) setError(e instanceof Error ? e.message : 'Không tải được chi tiết yêu cầu.');
    });
    return () => { active = false; };
  }, [selectedId]);

  const runTicketAction = async (action: () => Promise<SupportTicket>) => {
    if (ticketBusy) return;
    setTicketBusy(true); setError(''); setNotice('');
    try {
      const updated = await action();
      setTicketDetail((current) => current?.id === updated.id ? updated : current);
      setItems((current) => current.map((item) => item.id === updated.id ? { ...item, status: updated.status } : item));
      setNotice('Đã cập nhật yêu cầu.');
      setEscalationReason('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thể cập nhật yêu cầu.'); }
    finally { setTicketBusy(false); }
  };
  const selected = useMemo(() => items.find((item) => item.id === selectedId) ?? null, [items, selectedId]);
  const counts = useMemo(() => ({ open: items.filter((item) => !['RESOLVED', 'CLOSED'].includes(item.status)).length, replied: items.filter((item) => item.status === 'RESOLVED').length, closed: items.filter((item) => item.status === 'CLOSED').length }), [items]);

  const selectItem = (id: string) => { setSelectedId(id); setMessage(''); setNotice(''); setError(''); setMobileDetail(true); };
  const sendResponse = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !message.trim() || sending || selected.status === 'CLOSED' || selected.responseDeliveryStatus === 'SENT' || !!selected.adminResponseSentAt) return;
    const requestId = selected.id;
    setSending(true); setError(''); setNotice('');
    try {
      const updated = await adminOperationsService.sendAdminSupportResponse(requestId, message.trim());
      setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
      if (selectedId === requestId) setMessage('');
      setNotice('Email phản hồi đã được gửi.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Gửi email phản hồi thất bại. Bạn có thể thử lại.'); }
    finally { setSending(false); }
  };

  const closeRequest = async () => {
    if (!selected || closing || selected.status === 'CLOSED') return;
    const requestId = selected.id;
    setClosing(true); setError(''); setNotice('');
    try { const updated = await adminOperationsService.closeAdminSupportRequest(requestId); setItems((current) => current.map((item) => item.id === updated.id ? updated : item)); setNotice('Yêu cầu đã được đóng.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không thể đóng yêu cầu.'); }
    finally { setClosing(false); }
  };

  const deliveryFailed = selected?.responseDeliveryStatus === 'FAILED';
  const hasSuccessfulResponse = !!selected && (selected.responseDeliveryStatus === 'SENT' || !!selected.adminResponseSentAt);
  const canReply = !!selected && selected.status !== 'CLOSED' && !hasSuccessfulResponse;
  return <section className="support-inbox" aria-label="Hộp thư hỗ trợ">
    <header className="si-heading"><div><p className="si-kicker">TRUNG TÂM HỖ TRỢ</p><h2>Hộp thư hỗ trợ</h2><p>Theo dõi yêu cầu và trả lời người học qua email.</p></div><button className="si-icon-button" type="button" onClick={() => void load()} disabled={loading} aria-label="Làm mới danh sách"><RefreshCw size={17} className={loading ? 'si-spin' : ''}/></button></header>

    <div className="si-overview" aria-label="Tổng quan yêu cầu"><div className="si-overview-title"><Inbox size={17}/><span>Yêu cầu hỗ trợ</span></div><div className="si-metric"><strong>{counts.open}</strong><span>Chưa phản hồi</span></div><div className="si-metric"><strong>{counts.replied}</strong><span>Đã phản hồi</span></div><div className="si-metric"><strong>{counts.closed}</strong><span>Đã đóng</span></div><span className="si-total">{items.length} kết quả</span></div>

    {(error || notice) && <div className={`si-feedback ${error ? 'is-error' : 'is-success'}`} role={error ? 'alert' : 'status'}>{error ? <AlertCircle size={17}/> : <Check size={17}/>}<span>{error || notice}</span></div>}

    <div className={`si-workspace ${mobileDetail ? 'si-mobile-detail' : ''}`}>
      <aside className="si-list-pane" aria-label="Danh sách yêu cầu">
        <div className="si-list-tools"><label className="si-search"><Search size={16}/><input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Tìm tên, email hoặc nội dung" aria-label="Tìm yêu cầu"/></label><div className="si-filters" role="group" aria-label="Lọc trạng thái">{([['ALL', 'Tất cả'], ['NEW', 'Chưa phản hồi'], ['RESOLVED', 'Đã phản hồi'], ['CLOSED', 'Đã đóng']] as [StatusFilter, string][]).map(([value, label]) => <button key={value} type="button" onClick={() => { setStatus(value); setPage(1); }} className={status === value ? 'active' : ''}>{label}</button>)}</div></div>
        <div className="si-list-caption"><span>HỘP THƯ ĐẾN</span><span>{items.length}</span></div>
        <div className="si-request-list" aria-live="polite">{loading && !items.length ? <div className="si-list-empty"><RefreshCw size={20} className="si-spin"/><span>Đang tải yêu cầu…</span></div> : !items.length ? <div className="si-list-empty"><Inbox size={23}/><strong>Chưa có yêu cầu phù hợp</strong><span>Thay đổi từ khóa hoặc bộ lọc.</span></div> : resultPage.items.map((item) => <button key={item.id} type="button" onClick={() => selectItem(item.id)} disabled={sending} className={`si-request ${selectedId === item.id ? 'selected' : ''}`} aria-current={selectedId === item.id ? 'true' : undefined}><span className="si-request-top"><span className={`si-status-dot ${item.status === 'CLOSED' ? 'closed' : item.status === 'RESOLVED' ? 'replied' : ''}`}/><strong>{item.requesterName}</strong><time>{date(item.createdAt, { day: '2-digit', month: 'short' })}</time></span><span className="si-request-subject">{item.subject}</span><span className="si-request-preview">{item.description.replace(/\s+/g, ' ')}</span><span className="si-request-bottom"><span>{item.ticketCode}</span><span>{statusLabel[item.status] || item.status}</span></span></button>)}</div>
        {resultPage.pageCount > 1 && <nav className="si-pagination" aria-label="Phân trang yêu cầu">
          <button type="button" disabled={resultPage.page <= 1 || loading} onClick={() => setPage(resultPage.page - 1)} aria-label="Trang trước"><ChevronLeft size={16}/></button>
          <span>Trang {resultPage.page} / {resultPage.pageCount}</span>
          <button type="button" disabled={resultPage.page >= resultPage.pageCount || loading} onClick={() => setPage(resultPage.page + 1)} aria-label="Trang sau"><ChevronRight size={16}/></button>
        </nav>}
      </aside>

      <article className="si-detail-pane" aria-label="Chi tiết yêu cầu">{!selected ? <div className="si-detail-empty"><Mail size={27}/><strong>Chọn một yêu cầu</strong><span>Nội dung và lịch sử trao đổi sẽ xuất hiện tại đây.</span></div> : <>
        <div className="si-detail-header"><button className="si-back" type="button" onClick={() => setMobileDetail(false)}><ChevronLeft size={17}/> Danh sách</button><div className="si-ticket-meta"><span>{selected.ticketCode}</span><span className="si-meta-separator">·</span><span>{selected.category}</span><span className={`si-status-pill ${selected.status === 'CLOSED' ? 'closed' : selected.status === 'RESOLVED' ? 'replied' : ''}`}><span className="si-status-dot"/>{statusLabel[selected.status] || selected.status}</span></div><h3>{selected.subject}</h3><span className="si-priority">{selected.priority}</span></div>
        <div className="si-person"><div className="si-avatar"><UserRound size={18}/></div><div className="si-person-main"><strong>{selected.requesterName}</strong><span>Người gửi yêu cầu · {date(selected.createdAt)}</span></div><div className="si-recipient"><span>ĐỊA CHỈ NHẬN EMAIL</span><a href={`mailto:${selected.requesterEmail}`}><Mail size={14}/>{selected.requesterEmail}</a></div></div>

        <div className="si-conversation"><div className="si-timeline-label"><span>NỘI DUNG YÊU CẦU</span><time><Clock3 size={13}/>{date(selected.createdAt, { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></div><div className="si-message si-original"><div className="si-message-author"><span className="si-avatar small"><UserRound size={14}/></span><strong>{selected.requesterName}</strong><span>Người gửi</span></div><p>{selected.description}</p></div>
          {selected.adminResponse && <><div className="si-timeline-label si-response-label"><span>LỊCH SỬ PHẢN HỒI</span><span className={`si-delivery ${selected.responseDeliveryStatus === 'FAILED' ? 'failed' : 'sent'}`}>{selected.responseDeliveryStatus === 'FAILED' ? <><AlertCircle size={13}/>Gửi thất bại</> : <><CheckCheck size={13}/>Đã gửi</>}</span></div><div className="si-message si-admin-message"><div className="si-message-author"><span className="si-avatar small admin"><Mail size={13}/></span><strong>{selected.adminResponderName || 'Admin'}</strong><time>{selected.adminResponseSentAt ? date(selected.adminResponseSentAt, { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}</time></div><p>{selected.adminResponse}</p></div></>}
        </div>

        {ticketDetail && ticketDetail.id === selected.id && <section className="si-composer" aria-label="Chuyển cấp và tệp đính kèm">
          <strong>Tệp đính kèm</strong>
          {ticketDetail.attachments?.map((attachment) => <button key={attachment.id} type="button" disabled={ticketBusy} onClick={() => void supportTicketService.downloadAttachmentAsync(selected.id, attachment.id, attachment.fileName).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Không thể tải tệp.'))}>{attachment.fileName}</button>)}
          {!['RESOLVED', 'CLOSED'].includes(selected.status) && <>
            <label>Thêm tệp <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.txt" disabled={ticketBusy} onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (file) void runTicketAction(() => supportTicketService.uploadAttachmentAsync(selected.id, file));
            }}/></label>
            {ticketDetail.escalatedToRole === 'CONTENT_MANAGER' ? <span>Đã chuyển cho Content Manager.</span> : <>
              <textarea value={escalationReason} onChange={(e) => setEscalationReason(e.target.value)} maxLength={1000} placeholder="Lý do chuyển cho Content Manager"/>
              <button type="button" disabled={ticketBusy || !escalationReason.trim()} onClick={() => void runTicketAction(() => supportTicketService.escalateTicketAsync(selected.id, { targetRole: 'CONTENT_MANAGER', reason: escalationReason.trim() }))}>Chuyển cho Content Manager</button>
            </>}
          </>}
        </section>}

        {canReply ? <form className="si-composer" onSubmit={(e) => void sendResponse(e)}><div className="si-composer-title"><div><strong>{deliveryFailed ? 'Gửi lại email phản hồi' : 'Soạn phản hồi'}</strong><span>{deliveryFailed ? 'Email trước chưa gửi được. Nội dung được giữ lại để thử lại.' : 'Phản hồi sẽ được gửi trực tiếp đến địa chỉ bên trên.'}</span></div><span className="si-composer-mark"><Mail size={15}/> EMAIL</span></div><textarea key={selected.id} value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={4000} placeholder="Viết nội dung phản hồi…" aria-label="Nội dung email phản hồi"/><div className="si-composer-footer"><span>{message.length}/4000 ký tự</span><button type="submit" disabled={sending || !message.trim()} className="si-send-button"><Send size={15}/>{sending ? 'Đang gửi…' : deliveryFailed ? 'Gửi lại email' : 'Gửi phản hồi'}</button></div></form> : selected.status === 'CLOSED' ? <div className="si-closed-notice"><Archive size={16}/><span>Yêu cầu đã đóng. Không thể gửi phản hồi mới.</span></div> : <div className="si-sent-notice"><CheckCheck size={17}/><span>Đã gửi phản hồi. Yêu cầu không thể nhận phản hồi trùng.</span></div>}
        <div className="si-detail-actions">{selected.status !== 'CLOSED' && <button type="button" className="si-close-button" onClick={() => void closeRequest()} disabled={closing}><Archive size={15}/>{closing ? 'Đang đóng…' : 'Đóng yêu cầu'}</button>}</div>
      </>}</article>
    </div>
  </section>;
};

export default AdminSupportRequestsView;
