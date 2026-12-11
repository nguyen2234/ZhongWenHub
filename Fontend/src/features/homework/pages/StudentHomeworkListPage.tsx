import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, BookOpen, CalendarClock, Check, Clock3, LoaderCircle, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { studentHomeworkService } from '../services/student-homework.service';
import type { StudentHomeworkSummaryDTO } from '../types/student-homework.types';
import { isHomeworkPastDue } from '../homework.utils';
import '../student-homework-page.css';

type StatusFilter = 'ALL' | 'NOT_STARTED' | 'IN_PROGRESS' | 'SUBMITTED' | 'GRADING' | 'GRADED' | 'OVERDUE' | 'LATE';
const FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'ALL', label: 'Tất cả' }, { id: 'NOT_STARTED', label: 'Cần làm' },
  { id: 'IN_PROGRESS', label: 'Đang làm' }, { id: 'SUBMITTED', label: 'Đã nộp' },
  { id: 'GRADING', label: 'Chờ chấm' }, { id: 'GRADED', label: 'Đã chấm' }, { id: 'OVERDUE', label: 'Quá hạn' }, { id: 'LATE', label: 'Nộp muộn' },
];

function statusLabel(status: string): string {
  return ({ NOT_STARTED: 'Cần làm', IN_PROGRESS: 'Đang làm', SUBMITTED: 'Đã nộp', GRADING: 'Chờ chấm', GRADED: 'Đã chấm', LATE: 'Nộp muộn' } as Record<string, string>)[status] ?? status;
}
function formatDue(value?: string): string {
  if (!value) return 'Không có hạn nộp';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Hạn nộp chưa rõ';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

export const StudentHomeworkListPage: React.FC = () => {
  const [items, setItems] = useState<StudentHomeworkSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [classId, setClassId] = useState('ALL');
  const [hskId, setHskId] = useState('ALL');
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setItems(await studentHomeworkService.getMyAssignments()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thể tải bài tập.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const classOptions = useMemo(() => [...new Map(items.map((item) => [item.classId, item.className])).entries()], [items]);
  const hskOptions = useMemo(() => [...new Map(items.filter((item) => item.hskLevelId).map((item) => [item.hskLevelId as string, item.hskLevelName || item.hskLevelId as string])).entries()], [items]);
  const counts = useMemo(() => FILTERS.reduce((all, filter) => {
    all[filter.id] = filter.id === 'ALL' ? items.length : filter.id === 'OVERDUE'
      ? items.filter((item) => isHomeworkPastDue(item.dueDate) && ['NOT_STARTED', 'IN_PROGRESS'].includes(item.status.toUpperCase())).length
      : items.filter((item) => item.status.toUpperCase() === filter.id).length;
    return all;
  }, {} as Record<StatusFilter, number>), [items]);
  const filtered = useMemo(() => items.filter((item) => {
    const text = `${item.title} ${item.description} ${item.className}`.toLocaleLowerCase('vi');
    const state = item.status.toUpperCase();
    const overdue = isHomeworkPastDue(item.dueDate) && ['NOT_STARTED', 'IN_PROGRESS'].includes(state);
    return (status === 'ALL' || (status === 'OVERDUE' ? overdue : state === status))
      && (classId === 'ALL' || item.classId === classId)
      && (hskId === 'ALL' || item.hskLevelId === hskId)
      && (!query.trim() || text.includes(query.trim().toLocaleLowerCase('vi')));
  }).sort((a, b) => {
    const dueA = a.dueDate ? Date.parse(a.dueDate) : Number.MAX_SAFE_INTEGER;
    const dueB = b.dueDate ? Date.parse(b.dueDate) : Number.MAX_SAFE_INTEGER;
    return dueA - dueB;
  }), [items, status, classId, hskId, query]);
  const pendingCount = items.filter((item) => ['NOT_STARTED', 'IN_PROGRESS'].includes(item.status.toUpperCase())).length;

  return <main className="student-homework-page homework-workspace">
    <header className="hw-page-heading">
      <div><p className="hw-eyebrow">HỌC CÙNG GIÁO VIÊN</p><h1>Bài tập</h1><p>Bài được giao trong các lớp bạn đang tham gia.</p></div>
      <div className="hw-heading-count"><BookOpen size={17} /><span><strong>{items.length}</strong> bài được giao</span></div>
    </header>

    {!loading && !error && items.length > 0 && <section className="hw-focus-line" aria-label="Việc cần làm">
      <div className="hw-focus-icon"><CalendarClock size={20} /></div>
      <div><span>ĐANG CHỜ BẠN</span><strong>{pendingCount} bài chưa hoàn tất</strong></div>
      <p>Hạn gần nhất được xếp lên đầu danh sách.</p>
    </section>}

    <section className="hw-controls" aria-label="Tìm và lọc bài tập">
      <label className="hw-search"><Search size={17} aria-hidden="true" /><span className="hw-sr-only">Tìm bài tập</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm bài tập hoặc lớp học" /></label>
      <label className="hw-select"><span>Lớp</span><select value={classId} onChange={(event) => setClassId(event.target.value)}><option value="ALL">Tất cả lớp</option>{classOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="hw-select"><span>HSK</span><select aria-label="Lọc theo cấp độ HSK" value={hskId} onChange={(event) => setHskId(event.target.value)}><option value="ALL">Tất cả cấp độ</option>{hskOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
    </section>

    {!loading && !error && items.length > 0 && <nav className="hw-status-tabs" aria-label="Lọc theo trạng thái">{FILTERS.map((filter) => <button key={filter.id} type="button" aria-pressed={status === filter.id} onClick={() => setStatus(filter.id)}>{filter.label}<span>{counts[filter.id]}</span></button>)}</nav>}

    {loading ? <section className="hw-state" aria-busy="true" role="status"><LoaderCircle className="hw-spinner" size={22} /><span>Đang tải bài tập…</span></section>
      : error ? <section className="hw-state hw-state-error" role="alert"><AlertCircle size={24} /><h2>Không tải được bài tập</h2><p>{error}</p><button type="button" className="hw-button hw-button-primary" onClick={() => void load()}>Thử lại</button></section>
      : items.length === 0 ? <section className="hw-state"><BookOpen size={26} /><h2>Chưa có bài tập được giao</h2><p>Bài tập giáo viên giao cho các lớp của bạn sẽ xuất hiện ở đây.</p></section>
      : filtered.length === 0 ? <section className="hw-state"><Search size={25} /><h2>Không tìm thấy bài phù hợp</h2><p>Thử đổi từ khóa hoặc bộ lọc để xem các bài tập khác.</p><button type="button" className="hw-button" onClick={() => { setQuery(''); setStatus('ALL'); setClassId('ALL'); setHskId('ALL'); }}>Xóa bộ lọc</button></section>
      : <section className="hw-assignment-list" aria-label="Danh sách bài tập">{filtered.map((item) => {
        const currentStatus = item.status.toUpperCase();
        const overdue = isHomeworkPastDue(item.dueDate) && ['NOT_STARTED', 'IN_PROGRESS'].includes(currentStatus);
        const shownStatus = overdue ? 'Quá hạn' : statusLabel(currentStatus);
        const graded = currentStatus === 'GRADED';
        return <article className="hw-assignment-row" key={`${item.assignmentId}-${item.classId}`}>
          <div className="hw-assignment-mark"><BookOpen size={18} /></div>
          <div className="hw-assignment-content"><div className="hw-assignment-meta"><span className={`hw-status hw-status-${overdue ? 'late' : currentStatus.toLowerCase()}`}>{overdue && <Clock3 size={13} />}{graded && <Check size={13} />}{shownStatus}</span><span>{item.className}</span></div><h2><Link to={`/homework/${encodeURIComponent(item.assignmentId)}`}>{item.title}</Link></h2><p>{item.description}</p><div className="hw-assignment-facts"><span><CalendarClock size={14} />{formatDue(item.dueDate)}</span><span>{item.attemptsUsed}/{item.maxAttempts} lượt đã dùng</span></div></div>
          <div className="hw-assignment-result">{item.bestScore != null && <><strong>{item.bestScore}</strong><span>điểm tốt nhất</span></>}{item.lastSubmissionId && ['SUBMITTED', 'GRADING', 'GRADED', 'LATE'].includes(currentStatus) && <Link to={`/homework/${encodeURIComponent(item.assignmentId)}/result/${encodeURIComponent(item.lastSubmissionId)}`}>Xem kết quả <ArrowRight size={15} /></Link>}</div>
          <Link className="hw-row-open" to={`/homework/${encodeURIComponent(item.assignmentId)}`} aria-label={`Mở bài ${item.title}`}><ArrowRight size={17} /></Link>
        </article>;
      })}</section>}
  </main>;
};
