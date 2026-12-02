import React, { useEffect, useState, useCallback } from 'react';
import { BookOpen, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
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
  targetClassId?: string | null;
  targetClassName?: string | null;
  totalEnrollments: number;
  pendingEnrollments: number;
  approvedEnrollments: number;
  status: string;
  createdAt: string;
}

export const AdminTeachingPackagesView: React.FC = () => {
  const [packages, setPackages] = useState<AdminTeachingPackageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filter, setFilter] = useState('ALL');

  const loadPackages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await httpClient.get<AdminTeachingPackageItem[]>('/admin/operations/teaching-packages');
      setPackages(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách gói dạy học.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPackages();
  }, [loadPackages]);
  const counts = { ALL: packages.length, DRAFT: packages.filter(p => p.status === 'DRAFT').length, PUBLISHED: packages.filter(p => p.status === 'PUBLISHED').length, ARCHIVED: packages.filter(p => p.status === 'ARCHIVED').length };
  const visible = filter === 'ALL' ? packages : packages.filter((p) => p.status === filter);

  const handleStatusChange = async (id: string, status: string) => {
    setUpdatingId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await httpClient.patch<AdminTeachingPackageItem>(
        `/admin/operations/teaching-packages/${id}/status`,
        { status }
      );
      setPackages((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setSuccessMsg(`Đã cập nhật trạng thái gói "${updated.title}" thành ${updated.status}.`);
    } catch (err: any) {
      setError(err?.message || 'Không thể cập nhật trạng thái gói dạy học.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="a11-packages">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 700 }}>
          <BookOpen size={18} />
          <span>Tổng số gói dạy học: {packages.length}</span>
        </div>
        <button type="button" onClick={() => void loadPackages()} className="ds-btn ds-btn-secondary" style={{ gap: '6px' }}>
          <RefreshCw size={14} />
          Làm mới
        </button>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '8px' }}>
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

      <div className="a11-summary" aria-label="Thống kê gói dạy học">{([['ALL','Tổng số gói'],['DRAFT','Bản nháp'],['PUBLISHED','Đã xuất bản'],['ARCHIVED','Lưu trữ']] as const).map(([key,label]) => <div key={key} className="a11-summary-item"><span>{label}</span><strong>{counts[key]}</strong></div>)}</div>
      <div className="a11-toolbar">{['ALL', 'DRAFT', 'PUBLISHED', 'ARCHIVED'].map((s) => <button key={s} className={filter === s ? 'active' : ''} onClick={() => setFilter(s)}>{s}</button>)}</div>
      {loading ? (
        <div style={{ padding: '36px', textAlign: 'center', color: 'var(--muted)' }}>Đang tải danh sách gói dạy học...</div>
      ) : visible.length === 0 ? (
        <div style={{ padding: '36px', textAlign: 'center', border: '1px dashed var(--border)', borderRadius: '12px', color: 'var(--muted)' }}>
          {filter === 'ALL' ? 'Chưa có gói dạy học nào được giáo viên tạo trên hệ thống.' : 'Không có gói dạy học ở trạng thái đã chọn.'}
        </div>
      ) : (
        <div className="a11-table-wrap" style={{ overflowX: 'auto', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '10px 12px' }}>Tên gói dạy học</th>
                <th style={{ padding: '10px 12px' }}>Giáo viên</th>
                <th style={{ padding: '10px 12px' }}>Học phí</th>
                <th style={{ padding: '10px 12px' }}>Số buổi</th>
                <th style={{ padding: '10px 12px' }}>Lớp liên kết</th>
                <th style={{ padding: '10px 12px' }}>Đăng ký</th>
                <th style={{ padding: '10px 12px' }}>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((pkg) => (
                <tr key={pkg.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td data-label="Tên gói" style={{ padding: '10px 12px', fontWeight: 600 }}>{pkg.title}</td>
                  <td data-label="Giáo viên" style={{ padding: '10px 12px' }}>
                    <div>{pkg.teacherName}</div>
                    <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>{pkg.teacherEmail}</div>
                  </td>
                  <td data-label="Học phí" style={{ padding: '10px 12px', fontWeight: 700 }}>{pkg.priceVnd.toLocaleString('vi-VN')} ₫</td>
                  <td data-label="Số buổi" style={{ padding: '10px 12px' }}>{pkg.totalSessions} buổi</td>
                  <td data-label="Lớp liên kết" style={{ padding: '10px 12px' }}>{pkg.targetClassName || 'Chưa gắn lớp'}</td>
                  <td data-label="Đăng ký" style={{ padding: '10px 12px' }}>
                    <strong>{pkg.totalEnrollments}</strong> ({pkg.approvedEnrollments} duyệt · {pkg.pendingEnrollments} chờ)
                  </td>
                  <td data-label="Trạng thái" style={{ padding: '10px 12px' }}>
                    <select
                      aria-label={`Trạng thái gói ${pkg.title}`}
                      value={pkg.status}
                      disabled={updatingId === pkg.id}
                      onChange={(e) => void handleStatusChange(pkg.id, e.target.value)}
                      className="ds-input"
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="PUBLISHED">PUBLISHED</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
