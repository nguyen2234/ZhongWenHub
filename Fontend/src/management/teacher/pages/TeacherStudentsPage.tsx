import React, { useState, useEffect, useCallback } from 'react';
import { Search, RefreshCw, AlertCircle, Users, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader, Pagination } from '../../shared/components';
import { teacherPortalService } from '../services';
import {
  teacherStudentService,
  type TeacherStudentFilter,
  type TeacherStudentListItem,
} from '../services/teacher-student.service';
import type { ClassSummaryDTO } from '../types';
import './teacher-students.css';

export const TeacherStudentsPage: React.FC = () => {
  const [filters, setFilters] = useState<TeacherStudentFilter>({
    search: '',
    classId: 'ALL',
    status: 'ALL',
    performanceTier: 'ALL',
    sortField: 'joinedAt',
    sortDirection: 'desc',
    page: 1,
    pageSize: 15,
  });

  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
  const [students, setStudents] = useState<TeacherStudentListItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [stuRes, clsRes] = await Promise.all([
        teacherStudentService.getStudents(filters),
        teacherPortalService.getClasses(
          { search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' },
          { page: 1, pageSize: 100 }
        ),
      ]);
      setStudents(stuRes.items);
      setTotalItems(stuRes.totalItems);
      setTotalPages(stuRes.totalPages);
      setClasses(clsRes.items);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách học sinh.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="teacher-students" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Quản lý học sinh"
        subtitle="Theo dõi danh sách học sinh thuộc các lớp bạn phụ trách, tiến độ bài tập và chuyên cần."
        actions={
          <button type="button" onClick={loadData} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
            <RefreshCw size={14} /> Làm mới
          </button>
        }
      />

      {/* Filter Toolbar */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-4)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'flex-end',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 220px' }}>
          <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>Tìm kiếm học sinh</label>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
            <input
              type="text"
              className="ds-input ds-input-sm"
              style={{ paddingLeft: '30px', width: '100%' }}
              placeholder="Nhập tên học sinh..."
              value={filters.search ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '160px' }}>
          <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>Lớp học</label>
          <select
            className="ds-input ds-input-sm"
            value={filters.classId ?? 'ALL'}
            onChange={(e) => setFilters((f) => ({ ...f, classId: e.target.value, page: 1 }))}
          >
            <option value="ALL">Tất cả lớp</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '130px' }}>
          <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>Trạng thái</label>
          <select
            className="ds-input ds-input-sm"
            value={filters.status ?? 'ALL'}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
          >
            <option value="ALL">Tất cả</option>
            <option value="ACTIVE">Đang học</option>
            <option value="PAUSED">Tạm dừng</option>
            <option value="DROPPED">Đã nghỉ</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '150px' }}>
          <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>Kết quả học tập</label>
          <select
            className="ds-input ds-input-sm"
            value={filters.performanceTier ?? 'ALL'}
            onChange={(e) => setFilters((f) => ({ ...f, performanceTier: e.target.value, page: 1 }))}
          >
            <option value="ALL">Tất cả</option>
            <option value="AT_RISK">Cần hỗ trợ (&lt; 60%)</option>
            <option value="GOOD">Tốt (&ge; 80%)</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '150px' }}>
          <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>Sắp xếp</label>
          <select
            className="ds-input ds-input-sm"
            value={`${filters.sortField}:${filters.sortDirection}`}
            onChange={(e) => {
              const [field, dir] = e.target.value.split(':');
              setFilters((f) => ({ ...f, sortField: field, sortDirection: dir as 'asc' | 'desc', page: 1 }));
            }}
          >
            <option value="joinedAt:desc">Mới tham gia</option>
            <option value="name:asc">Tên A → Z</option>
            <option value="averageScore:desc">Điểm TB cao nhất</option>
            <option value="averageScore:asc">Điểm TB thấp nhất</option>
            <option value="attendanceRate:asc">Chuyên cần thấp nhất</option>
          </select>
        </div>
      </div>

      {error && <div role="alert" style={{ padding: '12px 16px', backgroundColor: '#fcf0f1', color: '#8f2638', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}><AlertCircle size={16} /> {error}<button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => void loadData()}>Thử lại</button></div>}

      {/* Table */}
      <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>Đang tải danh sách học sinh...</div>
        ) : error ? (
          <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>Không thể hiển thị dữ liệu cho đến khi tải thành công.</div>
        ) : students.length === 0 ? (
          <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>
            <Users size={28} style={{ marginBottom: '8px', opacity: 0.5 }} />
            <div>Không tìm thấy học sinh nào phù hợp với bộ lọc.</div>
          </div>
        ) : (
          <table className="teacher-students-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--muted)', fontSize: 'var(--text-xs)' }}>
                <th style={{ padding: '12px 16px' }}>Học sinh</th>
                <th style={{ padding: '12px 16px' }}>Lớp đang tham gia</th>
                <th style={{ padding: '12px 16px' }}>Ngày tham gia</th>
                <th style={{ padding: '12px 16px' }}>Bài tập</th>
                <th style={{ padding: '12px 16px' }}>Điểm TB</th>
                <th style={{ padding: '12px 16px' }}>Chuyên cần</th>
                <th style={{ padding: '12px 16px' }}>Cần củng cố</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {students.map((stu) => (
                <tr key={stu.studentId} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 600 }}>{stu.fullName}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {stu.classes.map((c) => (
                        <span key={c.classId} style={{ fontSize: '11px', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--border)' }}>
                          {c.className}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--muted)' }}>
                    {new Date(stu.joinedAt).toLocaleDateString('vi-VN')}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {stu.completedCount}/{stu.assignedCount}
                  </td>
                  <td style={{ padding: '12px 16px', fontWeight: 600 }}>
                    {stu.averageScore !== null && stu.averageScore !== undefined ? `${stu.averageScore}%` : '—'}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {stu.attendanceRate !== null && stu.attendanceRate !== undefined ? `${stu.attendanceRate}%` : '—'}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 'var(--text-xs)', color: stu.weakFocusHint ? '#b45309' : 'var(--muted)' }}>
                    {stu.weakFocusHint || '—'}
                  </td>
                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <Link to={`/management/teacher/students/${stu.studentId}`} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '4px' }}>
                      Hồ sơ <ArrowRight size={12} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {!loading && !error && students.length > 0 && <div className="teacher-student-cards">{students.map((stu) => <article className="teacher-student-card" key={stu.studentId}>
        <div className="teacher-student-card-head"><div><strong>{stu.fullName}</strong><span>Tham gia {new Date(stu.joinedAt).toLocaleDateString('vi-VN')}</span></div><Link to={`/management/teacher/students/${stu.studentId}`} className="ds-btn ds-btn-outline ds-btn-sm">Hồ sơ <ArrowRight size={12}/></Link></div>
        <div className="teacher-student-classes">{stu.classes.map((item) => <span key={item.classId}>{item.className}</span>)}</div>
        <dl><div><dt>Bài tập</dt><dd>{stu.completedCount}/{stu.assignedCount}</dd></div><div><dt>Điểm TB</dt><dd>{stu.averageScore != null ? `${stu.averageScore}%` : 'Chưa có'}</dd></div><div><dt>Chuyên cần</dt><dd>{stu.attendanceRate != null ? `${stu.attendanceRate}%` : 'Chưa có'}</dd></div></dl>
        {stu.weakFocusHint && <p className="teacher-student-hint">Cần củng cố · {stu.weakFocusHint}</p>}
      </article>)}</div>}

      <Pagination
        currentPage={filters.page}
        totalPages={totalPages}
        totalItems={totalItems}
        pageSize={filters.pageSize}
        onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
      />
    </div>
  );
};

export default TeacherStudentsPage;
