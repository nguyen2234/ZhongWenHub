import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, BookOpen, Check, CheckCircle2, ClipboardCheck, Clock3,
  FilePenLine, GraduationCap, RefreshCw, Search, UsersRound, X,
} from 'lucide-react';
import { httpClient } from '../../../../core/api/client/http-client';
import './admin-teaching-packages.css';

export interface AdminTeachingPackageItem {
  id: string;
  title: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string;
  priceVnd: number;
  totalSessions: number;
  totalEnrollments: number;
  pendingEnrollments: number;
  approvedEnrollments: number;
  status: string;
  rejectionReason?: string | null;
  createdAt: string;
}

const STATUS_LABELS: Record<string, string> = {
  ALL: 'Tất cả',
  PENDING_APPROVAL: 'Chờ duyệt',
  OPEN: 'Đang mở ghi danh',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
  REJECTED: 'Từ chối',
  DRAFT: 'Bản nháp',
  ARCHIVED: 'Lưu trữ',
};
const FILTERS = ['ALL', 'PENDING_APPROVAL', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'DRAFT', 'REJECTED', 'CANCELLED', 'ARCHIVED'];
const METRICS = [
  { status: 'ALL', label: 'Tổng số lớp', icon: BookOpen },
  { status: 'PENDING_APPROVAL', label: 'Chờ phê duyệt', icon: Clock3 },
  { status: 'OPEN', label: 'Đang mở ghi danh', icon: GraduationCap },
  { status: 'DRAFT', label: 'Bản nháp', icon: FilePenLine },
];

function searchable(value: string) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

export function AdminTeachingPackagesView() {
  const [packages, setPackages] = useState<AdminTeachingPackageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  const loadPackages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await httpClient.get<AdminTeachingPackageItem[]>('/content-manager/courses');
      setPackages(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách lớp học.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void httpClient.get<AdminTeachingPackageItem[]>('/content-manager/courses')
      .then(data => { if (active) setPackages(Array.isArray(data) ? data : []); })
      .catch(err => { if (active) setError(err?.message || 'Không thể tải danh sách lớp học.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visible = useMemo(() => {
    const term = searchable(query.trim());
    return packages
      .filter(p => (filter === 'ALL' || p.status === filter) &&
        (!term || searchable([p.title, p.teacherName, p.teacherEmail].filter(Boolean).join(' ')).includes(term)))
      .sort((a, b) => Number(b.status === 'PENDING_APPROVAL') - Number(a.status === 'PENDING_APPROVAL'));
  }, [packages, filter, query]);

  const handleApprove = async (id: string) => {
    setUpdatingId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await httpClient.post<AdminTeachingPackageItem>('/content-manager/courses/' + id + '/approve', {});
      setPackages(prev => prev.map(p => p.id === id ? updated : p));
      setRejectingId(null);
      setRejectReason('');
      setSuccessMsg('Đã phê duyệt lớp học "' + updated.title + '".');
    } catch (err: any) {
      setError(err?.message || 'Không thể phê duyệt lớp học.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRejectSubmit = async (id: string) => {
    const reason = rejectReason.trim();
    if (!reason) {
      setError('Vui lòng nhập lý do từ chối lớp học.');
      return;
    }
    setUpdatingId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await httpClient.post<AdminTeachingPackageItem>('/content-manager/courses/' + id + '/reject', { reason });
      setPackages(prev => prev.map(p => p.id === id ? updated : p));
      setSuccessMsg('Đã từ chối lớp học "' + updated.title + '".');
      setRejectingId(null);
      setRejectReason('');
    } catch (err: any) {
      setError(err?.message || 'Không thể từ chối lớp học.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <main className="class-review">
      <header className="class-review-header">
        <div className="class-review-heading">
          <span className="class-review-mark" aria-hidden="true"><ClipboardCheck size={23} /></span>
          <div>
            <p className="class-review-eyebrow">QUẢN LÝ LỚP HỌC</p>
            <h1>Duyệt lớp học</h1>
            <p className="class-review-description">Xem thông tin lớp và phê duyệt để học viên có thể đăng ký.</p>
          </div>
        </div>
        <button type="button" className="class-review-button" disabled={loading || !!updatingId} onClick={() => void loadPackages()}>
          <RefreshCw size={16} className={loading ? 'class-review-spin' : undefined} /> Làm mới
        </button>
      </header>

      {error && <div className="class-review-notice is-error" role="alert"><AlertCircle size={18} /><span>{error}</span>
        <button type="button" aria-label="Đóng thông báo lỗi" onClick={() => setError(null)}><X size={16} /></button></div>}
      {successMsg && <div className="class-review-notice is-success" role="status"><CheckCircle2 size={18} /><span>{successMsg}</span>
        <button type="button" aria-label="Đóng thông báo" onClick={() => setSuccessMsg(null)}><X size={16} /></button></div>}

      <section className="class-review-metrics" aria-label="Thống kê lớp học">
        {METRICS.map(({ status, label, icon: Icon }) => (
          <div key={status} className={'class-review-metric' + (status === 'PENDING_APPROVAL' ? ' is-pending' : '')}>
            <span className="class-review-metric-icon" aria-hidden="true"><Icon size={19} /></span>
            <div><span className="class-review-metric-label">{label}</span>
              <strong>{loading && !packages.length ? '—' : status === 'ALL' ? packages.length : packages.filter(p => p.status === status).length}</strong>
            </div>
          </div>
        ))}
      </section>

      <section className="class-review-workspace" aria-labelledby="class-review-list-title">
        <div className="class-review-list-heading">
          <div><h2 id="class-review-list-title">Danh sách lớp học</h2>
            <p>Ưu tiên các lớp đang chờ phê duyệt.</p></div>
          <label className="class-review-search"><Search size={17} aria-hidden="true" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm lớp hoặc giáo viên" aria-label="Tìm lớp hoặc giáo viên" />
          </label>
        </div>
        <div className="class-review-filters" aria-label="Lọc theo trạng thái">
          {FILTERS.map(status => <button key={status} type="button" aria-pressed={filter === status}
            className={filter === status ? 'is-active' : ''} onClick={() => { setFilter(status); setRejectingId(null); setRejectReason(''); }}>
            {STATUS_LABELS[status]}
          </button>)}
        </div>

        {loading ? <div className="class-review-state" role="status"><RefreshCw size={21} className="class-review-spin" />Đang tải lớp học…</div> :
          visible.length === 0 ? <div className="class-review-state"><BookOpen size={23} />
            <strong>Không có lớp học phù hợp</strong>
            <span>{query || filter !== 'ALL' ? 'Thử đổi từ khóa hoặc trạng thái.' : 'Lớp học sẽ xuất hiện khi giáo viên tạo lớp.'}</span>
            {(query || filter !== 'ALL') && <button type="button" className="class-review-button" onClick={() => { setQuery(''); setFilter('ALL'); }}>Xóa bộ lọc</button>}
          </div> :
          <div className="class-review-table-wrap">
            <table className="class-review-table">
              <thead><tr><th scope="col">Lớp học</th><th scope="col">Giáo viên</th><th scope="col">Học phí</th>
                <th scope="col">Số buổi</th><th scope="col">Đăng ký</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
              <tbody>{visible.map(pkg => <Fragment key={pkg.id}>
                <tr>
                  <td data-label="Lớp học"><strong className="class-review-title">{pkg.title}</strong></td>
                  <td data-label="Giáo viên"><span className="class-review-teacher">{pkg.teacherName}</span><small>{pkg.teacherEmail}</small></td>
                  <td data-label="Học phí"><strong>{(pkg.priceVnd ?? 0).toLocaleString('vi-VN')} ₫</strong></td>
                  <td data-label="Số buổi">{pkg.totalSessions} buổi</td>
                  <td data-label="Đăng ký"><span className="class-review-enrollment"><UsersRound size={15} aria-hidden="true" />{pkg.totalEnrollments}</span>
                    <small>{pkg.approvedEnrollments} duyệt · {pkg.pendingEnrollments} chờ</small></td>
                  <td data-label="Trạng thái"><span className={'class-review-status status-' + pkg.status.toLowerCase()}>{STATUS_LABELS[pkg.status] || pkg.status}</span>
                    {pkg.rejectionReason && <small className="class-review-reason">Lý do: {pkg.rejectionReason}</small>}</td>
                  <td data-label="Thao tác">{pkg.status === 'PENDING_APPROVAL' ? <div className="class-review-actions">
                    <button type="button" className="class-review-button is-primary" disabled={!!updatingId} onClick={() => void handleApprove(pkg.id)}><Check size={15} /> Phê duyệt</button>
                    <button type="button" className="class-review-button" disabled={!!updatingId} onClick={() => { setRejectingId(pkg.id); setRejectReason(''); setError(null); }}>Từ chối</button>
                  </div> : <span className="class-review-no-action">—</span>}</td>
                </tr>
                {rejectingId === pkg.id && <tr className="class-review-reject-row"><td colSpan={7}>
                  <form className="class-review-reject" onSubmit={e => { e.preventDefault(); void handleRejectSubmit(pkg.id); }}>
                    <label>Lý do từ chối lớp {pkg.title}
                      <textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3} placeholder="Nhập lý do để giáo viên chỉnh sửa" />
                    </label>
                    <div className="class-review-actions">
                      <button type="submit" className="class-review-button is-primary" disabled={!!updatingId}>Xác nhận từ chối</button>
                      <button type="button" className="class-review-button" onClick={() => { setRejectingId(null); setRejectReason(''); setError(null); }}>Hủy</button>
                    </div>
                  </form>
                </td></tr>}
              </Fragment>)}</tbody>
            </table>
          </div>}
      </section>
    </main>
  );
}
