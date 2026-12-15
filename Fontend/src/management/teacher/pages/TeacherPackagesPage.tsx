import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AlertCircle, Archive, Check, Clock3, ExternalLink, Loader2, Plus, RefreshCw, Send, Save, X } from 'lucide-react';
import { httpClient } from '../../../core/api/client/http-client';
import { PageHeader } from '../../shared/components';
import { teachingPackageService, type TeachingPackageDto } from '../services/teaching-package.service';
import { teacherPortalService } from '../services';
import type { ClassSummaryDTO } from '../types';
import './teacher-packages.css';

const statusLabels: Record<TeachingPackageDto['status'], string> = {
  DRAFT: 'Bản nháp', PENDING_APPROVAL: 'Chờ duyệt', APPROVED: 'Đang mở đăng ký', OPEN: 'Đang mở đăng ký', IN_PROGRESS: 'Đang diễn ra', COMPLETED: 'Đã hoàn thành', CANCELLED: 'Đã hủy', REJECTED: 'Cần chỉnh sửa', PUBLISHED: 'Đang mở đăng ký', ARCHIVED: 'Đã lưu trữ',
};

export const TeacherPackagesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hash } = useLocation();
  const [packages, setPackages] = useState<TeachingPackageDto[]>([]);
  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; title: string; hskLevel: number }>>([]);
  const [courseError, setCourseError] = useState<string | null>(null);
  const [courseId, setCourseId] = useState('');
  const [showForm, setShowForm] = useState(() => searchParams.get('create') === '1');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hskLevelId, setHskLevelId] = useState('');
  const [feeVnd, setFeeVnd] = useState('');
  const [totalSessions, setTotalSessions] = useState('');
  const [scheduleSummary, setScheduleSummary] = useState('');
  const [capacity, setCapacity] = useState('30');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const resetForm = () => { setShowForm(false); setEditingId(null); setTitle(''); setDescription(''); setHskLevelId(''); setCourseId(''); setFeeVnd(''); setTotalSessions(''); setScheduleSummary(''); setCapacity('30'); setStartDate(''); setEndDate(''); };

  const loadCourses = useCallback(async () => {
    setCourseError(null);
    try {
      setCourses(await httpClient.get<Array<{ id: string; title: string; hskLevel: number }>>('/content/courses', { params: { status: 'PUBLISHED' } }));
    } catch {
      setCourseError('Không thể tải giáo trình. Vui lòng thử lại.');
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [pkgs, firstPage] = await Promise.all([
        teachingPackageService.getMyPackages(),
        teacherPortalService.getClasses({ search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' }, { page: 1, pageSize: 100 }),
      ]);
      const remaining = await Promise.all(Array.from({ length: Math.max(0, firstPage.totalPages - 1) }, (_, index) =>
        teacherPortalService.getClasses({ search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' }, { page: index + 2, pageSize: 100 })));
      setPackages(pkgs);
      setClasses([firstPage, ...remaining].flatMap((page) => page.items));
    } catch (err) { setError(err instanceof Error ? err.message : 'Không thể tải danh sách lớp học.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadData(); void loadCourses(); }, [loadData, loadCourses]);

  const runAction = async (id: string, action: () => Promise<unknown>, success: string) => {
    if (busyId) return;
    setBusyId(id); setError(null); setMessage(null);
    try { await action(); setMessage(success); await loadData(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Thao tác chưa hoàn tất. Vui lòng thử lại.'); }
    finally { setBusyId(null); }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !hskLevelId || feeVnd === '' || totalSessions === '') return;
    const fee = Number(feeVnd); const sessions = Number(totalSessions); const maxStudents = Number(capacity);
    if (!Number.isFinite(fee) || fee < 0 || !Number.isInteger(sessions) || sessions < 1 || sessions > 500 || !Number.isInteger(maxStudents) || maxStudents < 1 || maxStudents > 10000 || !startDate || !endDate || endDate < startDate) {
      setError('Kiểm tra học phí, số buổi, sức chứa và thời gian lớp học.'); return;
    }
    await runAction('create', async () => {
      const payload = { title: title.trim(), description: description.trim(), hskLevelId, courseId: courseId || null, feeVnd: fee, totalSessions: sessions, capacity: maxStudents, startDate: startDate || null, endDate: endDate || null, scheduleSummary: scheduleSummary.trim(), assignmentTemplates: editingId ? packages.find((pkg) => pkg.id === editingId)?.assignmentTemplates ?? [] : [] };
      if (editingId) await teachingPackageService.updatePackage(editingId, payload);
      else await teachingPackageService.createPackage(payload);
      resetForm();
    }, editingId ? 'Đã cập nhật lớp học.' : 'Đã tạo bản nháp lớp học.');
  };
  const beginEdit = useCallback((pkg: TeachingPackageDto) => { setShowForm(true); setEditingId(pkg.id); setTitle(pkg.title); setDescription(pkg.description); setHskLevelId(pkg.hskLevelId); setCourseId(pkg.courseId || ''); setFeeVnd(String(pkg.feeVnd)); setTotalSessions(String(pkg.totalSessions)); setScheduleSummary(pkg.scheduleSummary); setCapacity(String(pkg.capacity)); setStartDate(pkg.startDate?.slice(0, 10) || ''); setEndDate(pkg.endDate?.slice(0, 10) || ''); requestAnimationFrame(() => document.getElementById('tpkg-create-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); }, []);
  useEffect(() => {
    const editId = searchParams.get('edit');
    if (loading || !editId) return;
    const pkg = packages.find((item) => item.id === editId);
    if (pkg) beginEdit(pkg);
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    setSearchParams(next, { replace: true });
  }, [loading, searchParams, packages, beginEdit, setSearchParams]);
  useEffect(() => {
    if (!loading && hash.startsWith('#class-')) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [loading, hash]);
  const formatMoney = (amount: number) => new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';
  const linkedClassIds = new Set(packages.map((pkg) => pkg.linkedClassId).filter(Boolean));
  const legacyClasses = classes.filter((cls) => !linkedClassIds.has(cls.id));

  return <div className="teacher-packages">
    <PageHeader title="Lớp học" subtitle="Tạo lớp, gửi duyệt và quản lý học viên, lịch học tại một nơi." actions={<div className="tpkg-actions"><button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => { void loadData(); void loadCourses(); }} disabled={loading}><RefreshCw size={15}/> Làm mới</button><button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={() => { resetForm(); setShowForm(true); }}><Plus size={16}/> Tạo lớp</button></div>} />
    {error && <div className="tpkg-alert tpkg-alert-error" role="alert"><AlertCircle size={17}/><span>{error}</span></div>}
    {message && <div className="tpkg-alert tpkg-alert-success" role="status"><Check size={17}/><span>{message}</span></div>}

    {showForm && <section className="tpkg-create-section" aria-labelledby="tpkg-create-title">
      <div className="tpkg-section-heading"><div><h2 id="tpkg-create-title">{editingId ? 'Chỉnh sửa lớp' : 'Tạo lớp học'}</h2><p>Lưu bản nháp, sau đó gửi duyệt để mở đăng ký.</p></div><button type="button" className="ds-btn ds-btn-ghost" onClick={resetForm} aria-label="Đóng biểu mẫu"><X size={16}/></button></div>
      {courseError && <div className="tpkg-alert tpkg-alert-error" role="alert">{courseError} <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => void loadCourses()}>Thử lại</button></div>}
      <form className="tpkg-form" onSubmit={(event) => void handleCreate(event)}>
        <label className="tpkg-field tpkg-field-wide">Tên lớp<input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Lớp HSK 3 tối thứ Ba" /></label>
        <label className="tpkg-field tpkg-field-wide">Mô tả<textarea rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mục tiêu và nội dung chương trình" /></label>
        <label className="tpkg-field">Cấp độ HSK<select required value={hskLevelId} onChange={(e) => { setHskLevelId(e.target.value); setCourseId(''); }}><option value="">Chọn cấp độ</option>{[1,2,3,4,5,6].map((n) => <option key={n} value={`level-hsk-${n}`}>HSK {n}</option>)}</select></label>
        <label className="tpkg-field">Giáo trình<select value={courseId} onChange={(e) => setCourseId(e.target.value)} disabled={!hskLevelId}><option value="">Chưa chọn giáo trình</option>{courses.filter((course) => `level-hsk-${course.hskLevel}` === hskLevelId).map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
        <label className="tpkg-field">Học phí (VND)<input required type="number" min="0" step="1000" value={feeVnd} onChange={(e) => setFeeVnd(e.target.value)} placeholder="Nhập học phí" /></label>
        <label className="tpkg-field">Số buổi<input required type="number" min="1" max="500" step="1" value={totalSessions} onChange={(e) => setTotalSessions(e.target.value)} placeholder="Nhập số buổi" /></label>
        <label className="tpkg-field">Sức chứa<input required type="number" min="1" max="10000" step="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} /></label>
        <label className="tpkg-field">Ngày bắt đầu<input required type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
        <label className="tpkg-field">Ngày kết thúc<input required type="date" min={startDate || undefined} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label>
        <label className="tpkg-field">Lịch dự kiến<input maxLength={300} value={scheduleSummary} onChange={(e) => setScheduleSummary(e.target.value)} placeholder="Ví dụ: T3, T5 · 19:00" /></label>
        <div className="tpkg-form-footer"><span>Thông tin lớp có thể được cập nhật trước khi gửi duyệt.</span><div><button type="button" className="ds-btn ds-btn-ghost" onClick={resetForm}><X size={16}/> Hủy</button><button type="submit" className="ds-btn ds-btn-primary" disabled={busyId === 'create'}>{busyId === 'create' ? <Loader2 className="tpkg-spin" size={16}/> : editingId ? <Save size={16}/> : <Plus size={16}/>} {editingId ? 'Lưu thay đổi' : 'Tạo bản nháp'}</button></div></div>
      </form>
    </section>}

    <section className="tpkg-section" aria-labelledby="tpkg-list-title">
      <div className="tpkg-section-title"><div><h2 id="tpkg-list-title">Lớp của tôi</h2><p>{loading ? 'Đang tải dữ liệu…' : `${packages.length + legacyClasses.length} lớp`}</p></div></div>
      {loading ? <div className="tpkg-state"><Loader2 className="tpkg-spin"/>Đang tải danh sách lớp…</div> : packages.length === 0 && legacyClasses.length === 0 ? <div className="tpkg-state"><strong>Chưa có lớp học</strong><span>Bấm Tạo lớp để bắt đầu.</span></div> : <div className="tpkg-package-grid">{packages.map((pkg) => <article className="tpkg-package" key={pkg.id} id={`class-${pkg.id}`}>
        <div className="tpkg-package-top"><span className={`tpkg-status tpkg-status-${pkg.status.toLowerCase()}`}><i/> {statusLabels[pkg.status]}</span><span className="tpkg-version">Phiên bản {pkg.version}</span></div>
        <h3>{pkg.title}</h3><p className="tpkg-description">{pkg.description || 'Chưa có mô tả.'}</p>
        <div className="tpkg-facts"><div><span>Cấp độ</span><strong>HSK {pkg.hskLevelId.replace('level-hsk-', '')}</strong></div><div><span>Học phí</span><strong>{formatMoney(pkg.feeVnd)}</strong></div><div><span>Thời lượng</span><strong>{pkg.totalSessions} buổi</strong></div></div>
        <div className="tpkg-meta">{pkg.scheduleSummary && <span>{pkg.scheduleSummary}</span>}<span>Sức chứa: {pkg.capacity}</span>{pkg.startDate && <span>Bắt đầu: {new Intl.DateTimeFormat('vi-VN').format(new Date(pkg.startDate))}</span>}{pkg.endDate && <span>Kết thúc: {new Intl.DateTimeFormat('vi-VN').format(new Date(pkg.endDate))}</span>}</div>
        {pkg.status === 'REJECTED' && pkg.rejectionReason && <p className="tpkg-rejection"><strong>Phản hồi phê duyệt:</strong> {pkg.rejectionReason}</p>}
        {pkg.status === 'PENDING_APPROVAL' && <p className="tpkg-note"><Clock3 size={14}/> Lớp đang chờ Content Manager duyệt.</p>}
        <div className="tpkg-actions">
          {pkg.linkedClassId && <Link className="ds-btn ds-btn-primary ds-btn-sm" to={`/management/teacher/classes/${pkg.linkedClassId}`}><ExternalLink size={14}/> Quản lý lớp</Link>}
          {(pkg.status === 'DRAFT' || pkg.status === 'REJECTED' || pkg.status === 'OPEN') && <button className="ds-btn ds-btn-outline ds-btn-sm" type="button" disabled={!!busyId} onClick={() => beginEdit(pkg)}>Chỉnh sửa</button>}
          {(pkg.status === 'DRAFT' || pkg.status === 'REJECTED') && <button className="ds-btn ds-btn-primary ds-btn-sm" type="button" disabled={busyId === pkg.id} onClick={() => void runAction(pkg.id, () => teachingPackageService.submitForApproval(pkg.id), 'Đã gửi lớp để phê duyệt.')}><Send size={14}/> Gửi duyệt</button>}
          {pkg.status !== 'ARCHIVED' && <button className="ds-btn ds-btn-ghost ds-btn-sm" type="button" disabled={busyId === pkg.id} onClick={() => { if (window.confirm(`Lưu trữ lớp “${pkg.title}”?`)) void runAction(pkg.id, () => teachingPackageService.archivePackage(pkg.id), 'Đã lưu trữ lớp học.'); }}><Archive size={14}/> Lưu trữ</button>}
        </div>
      </article>)}{legacyClasses.map((cls) => <article className="tpkg-package" key={cls.id}>
        <div className="tpkg-package-top"><span className="tpkg-status"><i/> {cls.status}</span></div>
        <h3>{cls.name}</h3><p className="tpkg-description">{cls.description || 'Lớp đã có'}</p>
        <div className="tpkg-meta"><span>{cls.hskLevelName}</span><span>{cls.derivedEnrollmentCount}/{cls.capacity} học viên</span></div>
        <div className="tpkg-actions"><Link className="ds-btn ds-btn-primary ds-btn-sm" to={`/management/teacher/classes/${cls.id}`}><ExternalLink size={14}/> Quản lý lớp</Link></div>
      </article>)}</div>}
    </section>

  </div>;
};

export default TeacherPackagesPage;
