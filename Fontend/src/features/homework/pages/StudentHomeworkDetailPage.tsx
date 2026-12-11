import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, BookOpen, CalendarClock, CheckCircle2, Clock3, LoaderCircle, Play, RotateCw } from 'lucide-react';
import { studentHomeworkService } from '../services/student-homework.service';
import { getCurrentStudentIdentity } from '../../auth/services/student-identity.adapter';
import type { StudentHomeworkSummaryDTO } from '../types/student-homework.types';
import '../student-homework-page.css';

function formatDue(value?: string): string {
  if (!value) return 'Không có hạn nộp';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Hạn nộp chưa rõ' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

export const StudentHomeworkDetailPage: React.FC = () => {
  const { assignmentId = '' } = useParams<{ assignmentId: string }>();
  const navigate = useNavigate();
  const student = getCurrentStudentIdentity();
  const [detail, setDetail] = useState<StudentHomeworkSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const list = await studentHomeworkService.getMyAssignments(student.id);
      const found = list.find((item) => item.assignmentId === assignmentId);
      if (!found) throw new Error('Bài tập không tồn tại hoặc bạn không còn quyền truy cập.');
      setDetail(found);
    } catch (err) { setError(err instanceof Error ? err.message : 'Không thể tải thông tin bài tập.'); }
    finally { setLoading(false); }
  }, [assignmentId, student.id]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const status = detail?.status.toUpperCase() ?? '';
  const inProgress = status === 'IN_PROGRESS';
  const completed = ['SUBMITTED', 'GRADING', 'GRADED', 'LATE'].includes(status);
  const canStart = inProgress || Boolean(detail && detail.attemptsUsed < detail.maxAttempts);
  const start = async () => {
    if (!detail || starting || !canStart) return;
    setStarting(true);
    navigate(`/homework/${encodeURIComponent(assignmentId)}/run`);
  };

  return <main className="student-homework-page homework-workspace homework-detail">
    <Link to="/homework" className="hw-back-link"><ArrowLeft size={16} /> Tất cả bài tập</Link>
    {loading ? <section className="hw-state" role="status" aria-busy="true"><LoaderCircle className="hw-spinner" size={22} />Đang tải bài tập…</section>
      : error || !detail ? <section className="hw-state hw-state-error" role="alert"><AlertCircle size={24} /><h1>Không thể mở bài tập</h1><p>{error}</p><div className="hw-actions"><button className="hw-button" type="button" onClick={() => void load()}>Thử lại</button><Link className="hw-button hw-button-primary" to="/homework">Về danh sách</Link></div></section>
      : <>
        <header className="hw-detail-heading"><div className="hw-detail-heading-copy"><p className="hw-eyebrow">{detail.className}</p><h1>{detail.title}</h1><p>{detail.description || 'Giáo viên chưa thêm hướng dẫn chi tiết.'}</p></div><span className={`hw-status hw-status-${status.toLowerCase()}`}>{status === 'NOT_STARTED' ? 'Cần làm' : status === 'IN_PROGRESS' ? 'Đang làm' : status === 'GRADING' ? 'Chờ giáo viên chấm' : status === 'GRADED' ? 'Đã có kết quả' : status === 'LATE' ? 'Nộp muộn' : 'Đã nộp'}</span></header>
        <div className="hw-detail-grid">
          <section className="hw-detail-main">
            <div className="hw-section-heading"><div><span className="hw-eyebrow">YÊU CẦU</span><h2>Thông tin bài tập</h2></div><BookOpen size={19} /></div>
            <p className="hw-description">{detail.description || 'Không có mô tả bổ sung cho bài tập này.'}</p>
            <div className="hw-rule-list">
              <div><CalendarClock size={18} /><span><small>Hạn nộp</small><strong>{formatDue(detail.dueDate)}</strong></span></div>
              <div><RotateCw size={18} /><span><small>Lượt làm đã dùng</small><strong>{detail.attemptsUsed} / {detail.maxAttempts}</strong></span></div>
              {(detail.timeLimitMinutes ?? 0) > 0 && <div><Clock3 size={18} /><span><small>Thời gian làm</small><strong>{detail.timeLimitMinutes} phút</strong></span></div>}
              <div><CheckCircle2 size={18} /><span><small>Trạng thái</small><strong>{status === 'GRADING' ? 'Đang chờ giáo viên chấm' : status === 'GRADED' ? 'Giáo viên đã trả kết quả' : status === 'IN_PROGRESS' ? 'Có lượt làm đang tiếp tục' : status === 'NOT_STARTED' ? 'Chưa bắt đầu' : status}</strong></span></div>
            </div>
          </section>
          <aside className="hw-detail-aside"><span className="hw-eyebrow">BÀI TẬP CỦA LỚP</span><h2>{detail.className}</h2><p>Thực hiện theo hướng dẫn của giáo viên. Kết quả và phần nhận xét sẽ hiển thị sau khi được xử lý.</p>
            {canStart && <button type="button" className="hw-button hw-button-primary hw-start-button" disabled={starting} onClick={() => void start()}>{starting ? <LoaderCircle className="hw-spinner" size={17} /> : inProgress ? <Play size={16} /> : <ArrowRight size={16} />}{inProgress ? 'Tiếp tục làm bài' : detail.attemptsUsed > 0 ? 'Làm lượt tiếp theo' : 'Bắt đầu làm bài'}</button>}
            {completed && detail.lastSubmissionId && <Link className="hw-button hw-button-primary hw-start-button" to={`/homework/${encodeURIComponent(assignmentId)}/result/${encodeURIComponent(detail.lastSubmissionId)}`}>Xem kết quả <ArrowRight size={16} /></Link>}
            {!canStart && !completed && <p className="hw-inline-note">Bạn đã dùng hết số lượt làm bài được giao.</p>}
            {detail.attemptsUsed < detail.maxAttempts && completed && <p className="hw-policy-note">Còn {detail.maxAttempts - detail.attemptsUsed} lượt theo số lượt máy chủ ghi nhận. Bài có thể đã đóng; hệ thống sẽ xác nhận trước khi mở.</p>}
          </aside>
        </div>
        <p className="hw-policy-note">Lượt làm, hạn nộp và khả năng tiếp tục được xác nhận lại bởi hệ thống khi bạn mở bài.</p>
      </>}
  </main>;
};
