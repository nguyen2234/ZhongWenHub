import React, { useEffect, useState, useCallback } from 'react';
import { LifeBuoy, Send, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  studentSupportService,
  type SupportTicketDto,
  type TicketCategory,
  type TicketPriority,
} from '../services/support.service';
import { Button } from '../../../design-system';
import { useAuthContext } from '../../auth/context/AuthContext';
import '../../student-account.css';

export const StudentSupportPage: React.FC = () => {
  const { isLoading: authLoading, isAuthenticated } = useAuthContext();
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>('CONTENT');
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await studentSupportService.getMyTickets();
      setTickets(data);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách yêu cầu hỗ trợ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void loadTickets();
  }, [authLoading, isAuthenticated, loadTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const created = await studentSupportService.createTicket({
        subject: subject.trim(),
        description: description.trim(),
        category,
        priority,
      });
      setSubject('');
      setDescription('');
      setSuccessMsg(`Đã gửi yêu cầu hỗ trợ [${created.ticketCode}] thành công.`);
      await loadTickets();
    } catch (err: any) {
      setError(err?.message || 'Không thể gửi yêu cầu hỗ trợ.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="student-content-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <section style={{ padding: '24px', borderRadius: '16px', backgroundColor: 'var(--surface)', border: '1.5px solid var(--border)', display: 'flex', alignItems: 'center', gap: '14px' }}>
        <div style={{ width: '48px', height: '48px', borderRadius: '14px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <LifeBuoy size={24} />
        </div>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Báo cáo sự cố &amp; Hỗ trợ học viên</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Gửi phản hồi về nội dung bài học, lỗi kỹ thuật hoặc thanh toán để đội ngũ CSKH xử lý.
          </p>
        </div>
      </section>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: 'var(--danger-bg)', border: '1px solid var(--danger-border)', color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ padding: '20px', borderRadius: '16px', backgroundColor: 'var(--surface)', border: '1.5px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Gửi yêu cầu mới</h3>
        <input
          type="text"
          placeholder="Tiêu đề vấn đề..."
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)' }}
        />
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <select value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <option value="CONTENT">Nội dung bài học</option>
            <option value="TECHNICAL">Lỗi kỹ thuật</option>
            <option value="ACCOUNT">Tài khoản</option>
            <option value="BILLING">Thanh toán / VIP</option>
            <option value="OTHER">Khác</option>
          </select>
          <select value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <option value="LOW">Thấp</option>
            <option value="MEDIUM">Trung bình</option>
            <option value="HIGH">Cao</option>
            <option value="URGENT">Khẩn cấp</option>
          </select>
        </div>
        <textarea
          rows={4}
          placeholder="Mô tả chi tiết lỗi hoặc vấn đề bạn gặp phải..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', resize: 'vertical' }}
        />
        <div>
          <Button type="submit" variant="primary" icon={<Send size={15} />} disabled={submitting || !subject.trim() || !description.trim()}>
            {submitting ? 'Đang gửi...' : 'Gửi yêu cầu hỗ trợ'}
          </Button>
        </div>
      </form>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>Lịch sử yêu cầu của bạn ({tickets.length})</h3>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '24px' }}>
            <Loader2 size={24} className="animate-spin" />
          </div>
        ) : tickets.length === 0 ? (
          <div style={{ padding: '24px', borderRadius: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--muted)', textAlign: 'center' }}>
            Bạn chưa gửi yêu cầu hỗ trợ nào.
          </div>
        ) : (
          tickets.map((t) => (
            <div key={t.id} style={{ padding: '16px', borderRadius: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <strong>[{t.ticketCode}] {t.subject}</strong>
                <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
                  {t.status} · {t.priority}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>{t.description}</p>
              {t.notes.filter((n) => !n.isInternal).map((n) => (
                <div key={n.id} style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: 'var(--background)', fontSize: '12px' }}>
                  <strong>{n.author}:</strong> {n.content}
                </div>
              ))}
            </div>
          ))
        )}
      </section>
    </div>
  );
};

export default StudentSupportPage;
