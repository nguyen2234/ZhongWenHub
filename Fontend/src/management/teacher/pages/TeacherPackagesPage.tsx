import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Archive, Check, Clock3, Loader2, Package, Plus, RefreshCw, Send, UserCheck, UserX } from 'lucide-react';
import { ConfirmDialog, PageHeader } from '../../shared/components';
import { teachingPackageService, type TeachingPackageDto, type TeachingPackageEnrollmentDto } from '../services/teaching-package.service';
import { teacherPortalService } from '../services/teacher-portal.service';
import type { ClassSummaryDTO } from '../types/class.types';
import './teacher-packages.css';

const statusLabels: Record<TeachingPackageDto['status'], string> = {
  DRAFT: 'Bản nháp', PENDING_APPROVAL: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Cần chỉnh sửa', PUBLISHED: 'Đang mở đăng ký', ARCHIVED: 'Đã lưu trữ',
};

export const TeacherPackagesPage: React.FC = () => {
  const [packages, setPackages] = useState<TeachingPackageDto[]>([]);
  const [enrollments, setEnrollments] = useState<TeachingPackageEnrollmentDto[]>([]);
  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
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
  const [linkedClassId, setLinkedClassId] = useState('');
  const [selectedClassByPkg, setSelectedClassByPkg] = useState<Record<string, string>>({});
  const [targetClassByEnrollment, setTargetClassByEnrollment] = useState<Record<string, string>>({});
  const [teacherNoteByEnrollment, setTeacherNoteByEnrollment] = useState<Record<string, string>>({});
  const [rejectConfirmation, setRejectConfirmation] = useState<{ id: string; note?: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [pkgs, clsPage, enrs] = await Promise.all([
        teachingPackageService.getMyPackages(),
        teacherPortalService.getClasses({ search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' }, { page: 1, pageSize: 100 }),
        teachingPackageService.getTeacherEnrollments(),
      ]);
      setPackages(pkgs); setClasses(clsPage.items); setEnrollments(enrs);
    } catch (err) { setError(err instanceof Error ? err.message : 'Không thể tải gói học tập và yêu cầu đăng ký.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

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
    const fee = Number(feeVnd); const sessions = Number(totalSessions);
    if (!Number.isFinite(fee) || fee < 0 || !Number.isInteger(sessions) || sessions < 1 || sessions > 500) {
      setError('Kiểm tra học phí và số buổi trước khi tạo gói.'); return;
    }
    await runAction('create', async () => {
      await teachingPackageService.createPackage({ title: title.trim(), description: description.trim(), hskLevelId, feeVnd: fee, totalSessions: sessions, scheduleSummary: scheduleSummary.trim(), linkedClassId: linkedClassId || null, assignmentTemplates: [] });
      setTitle(''); setDescription(''); setHskLevelId(''); setFeeVnd(''); setTotalSessions(''); setScheduleSummary(''); setLinkedClassId('');
    }, 'Đã tạo bản nháp gói học tập.');
  };

  const pendingEnrollments = enrollments.filter((enrollment) => enrollment.status === 'PENDING');
  const formatMoney = (amount: number) => new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';

  return <div className="teacher-packages">
    <PageHeader title="Gói học tập" subtitle="Chuẩn bị chương trình, gửi phê duyệt và xử lý yêu cầu đăng ký của học viên." actions={<button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => void loadData()} disabled={loading}><RefreshCw size={15}/> Làm mới</button>} />
    {error && <div className="tpkg-alert tpkg-alert-error" role="alert"><AlertCircle size={17}/><span>{error}</span></div>}
    {message && <div className="tpkg-alert tpkg-alert-success" role="status"><Check size={17}/><span>{message}</span></div>}

    <section className="tpkg-create-section" aria-labelledby="tpkg-create-title">
      <div className="tpkg-section-heading"><div><span className="tpkg-eyebrow">THIẾT KẾ CHƯƠNG TRÌNH</span><h2 id="tpkg-create-title">Tạo gói học tập</h2><p>Gói mới được lưu dưới dạng bản nháp. Gửi phê duyệt trước khi xuất bản.</p></div><Package size={22}/></div>
      <form className="tpkg-form" onSubmit={(event) => void handleCreate(event)}>
        <label className="tpkg-field tpkg-field-wide">Tên gói<input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: HSK 3 — nền tảng và ứng dụng" /></label>
        <label className="tpkg-field tpkg-field-wide">Mô tả<textarea rows={3} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mục tiêu và nội dung chương trình" /></label>
        <label className="tpkg-field">Cấp độ HSK<select required value={hskLevelId} onChange={(e) => setHskLevelId(e.target.value)}><option value="">Chọn cấp độ</option>{[1,2,3,4,5,6].map((n) => <option key={n} value={`level-hsk-${n}`}>HSK {n}</option>)}</select></label>
        <label className="tpkg-field">Học phí (VND)<input required type="number" min="0" step="1000" value={feeVnd} onChange={(e) => setFeeVnd(e.target.value)} placeholder="Nhập học phí" /></label>
        <label className="tpkg-field">Số buổi<input required type="number" min="1" max="500" step="1" value={totalSessions} onChange={(e) => setTotalSessions(e.target.value)} placeholder="Nhập số buổi" /></label>
        <label className="tpkg-field">Lịch dự kiến<input maxLength={500} value={scheduleSummary} onChange={(e) => setScheduleSummary(e.target.value)} placeholder="Ví dụ: T3, T5 · 19:00" /></label>
        <label className="tpkg-field tpkg-field-wide">Lớp liên kết <span className="tpkg-optional">Tùy chọn</span><select value={linkedClassId} onChange={(e) => setLinkedClassId(e.target.value)}><option value="">Chưa liên kết lớp</option>{classes.filter((c) => !['ARCHIVED','COMPLETED'].includes(c.status)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="tpkg-form-footer"><span>Thông tin cần thiết có thể được cập nhật trước khi gửi duyệt.</span><button type="submit" className="ds-btn ds-btn-primary" disabled={busyId === 'create'}>{busyId === 'create' ? <Loader2 className="tpkg-spin" size={16}/> : <Plus size={16}/>} Tạo bản nháp</button></div>
      </form>
    </section>

    <section className="tpkg-section" aria-labelledby="tpkg-list-title">
      <div className="tpkg-section-title"><div><h2 id="tpkg-list-title">Gói của tôi</h2><p>{loading ? 'Đang tải dữ liệu…' : `${packages.length} gói học tập`}</p></div></div>
      {loading ? <div className="tpkg-state"><Loader2 className="tpkg-spin"/>Đang tải danh sách gói…</div> : packages.length === 0 ? <div className="tpkg-state"><Package size={24}/><strong>Chưa có gói học tập</strong><span>Tạo bản nháp đầu tiên để bắt đầu chuẩn bị chương trình.</span></div> : <div className="tpkg-package-grid">{packages.map((pkg) => <article className="tpkg-package" key={pkg.id}>
        <div className="tpkg-package-top"><span className={`tpkg-status tpkg-status-${pkg.status.toLowerCase()}`}><i/> {statusLabels[pkg.status]}</span><span className="tpkg-version">Phiên bản {pkg.version}</span></div>
        <h3>{pkg.title}</h3><p className="tpkg-description">{pkg.description || 'Chưa có mô tả.'}</p>
        <div className="tpkg-facts"><div><span>Cấp độ</span><strong>HSK {pkg.hskLevelId.replace('level-hsk-', '')}</strong></div><div><span>Học phí</span><strong>{formatMoney(pkg.feeVnd)}</strong></div><div><span>Thời lượng</span><strong>{pkg.totalSessions} buổi</strong></div></div>
        {(pkg.scheduleSummary || pkg.linkedClassName) && <div className="tpkg-meta">{pkg.scheduleSummary && <span>{pkg.scheduleSummary}</span>}{pkg.linkedClassName && <span>Lớp: {pkg.linkedClassName}</span>}</div>}
        {pkg.status === 'REJECTED' && pkg.rejectionReason && <p className="tpkg-rejection"><strong>Phản hồi phê duyệt:</strong> {pkg.rejectionReason}</p>}
        {pkg.status === 'PENDING_APPROVAL' && <p className="tpkg-note"><Clock3 size={14}/> Gói đang chờ Admin xem xét.</p>}
        <div className="tpkg-actions">
          {(pkg.status === 'DRAFT' || pkg.status === 'REJECTED') && <button className="ds-btn ds-btn-primary ds-btn-sm" type="button" disabled={busyId === pkg.id} onClick={() => void runAction(pkg.id, () => teachingPackageService.submitForApproval(pkg.id), 'Đã gửi gói để phê duyệt.')}><Send size={14}/> Gửi phê duyệt</button>}
          {pkg.status === 'APPROVED' && <button className="ds-btn ds-btn-primary ds-btn-sm" type="button" disabled={busyId === pkg.id} onClick={() => void runAction(pkg.id, () => teachingPackageService.publishPackage(pkg.id), 'Gói đã được xuất bản.')}><Check size={14}/> Xuất bản</button>}
          {pkg.status === 'PUBLISHED' && classes.length > 0 && <div className="tpkg-apply"><label className="sr-only" htmlFor={`tpkg-class-${pkg.id}`}>Chọn lớp áp dụng {pkg.title}</label><select id={`tpkg-class-${pkg.id}`} value={selectedClassByPkg[pkg.id] || ''} onChange={(e) => setSelectedClassByPkg((v) => ({...v, [pkg.id]: e.target.value}))}><option value="">Chọn lớp</option>{classes.filter((c) => !['ARCHIVED','COMPLETED'].includes(c.status)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="ds-btn ds-btn-outline ds-btn-sm" type="button" disabled={busyId === pkg.id || !selectedClassByPkg[pkg.id]} onClick={() => void runAction(pkg.id, () => teachingPackageService.applyToClass(pkg.id, selectedClassByPkg[pkg.id], false), 'Đã áp dụng gói vào lớp.')}><Send size={14}/> Áp dụng</button></div>}
          {pkg.status !== 'ARCHIVED' && <button className="ds-btn ds-btn-ghost ds-btn-sm" type="button" disabled={busyId === pkg.id} onClick={() => void runAction(pkg.id, () => teachingPackageService.archivePackage(pkg.id), 'Đã lưu trữ gói học tập.')}><Archive size={14}/> Lưu trữ</button>}
        </div>
      </article>)}</div>}
    </section>

    <section className="tpkg-section" aria-labelledby="tpkg-enrollment-title"><div className="tpkg-section-title"><div><h2 id="tpkg-enrollment-title">Yêu cầu đăng ký</h2><p>{pendingEnrollments.length} yêu cầu đang chờ xử lý</p></div></div>
      {loading ? <div className="tpkg-state">Đang tải yêu cầu…</div> : enrollments.length === 0 ? <div className="tpkg-state">Chưa có yêu cầu đăng ký.</div> : <div className="tpkg-enrollment-list">{enrollments.map((enrollment) => <article className="tpkg-enrollment" key={enrollment.id}>
        <div className="tpkg-enrollment-info"><div><strong>{enrollment.studentName}</strong><span>{enrollment.studentEmail}</span></div><div className="tpkg-enrollment-package"><strong>{enrollment.packageTitle}</strong><span>{formatMoney(enrollment.feeVnd)} · {enrollment.totalSessions} buổi</span></div><div className="tpkg-status-line"><span className={`tpkg-status tpkg-status-${enrollment.status.toLowerCase()}`}><i/> {enrollment.status === 'PENDING' ? 'Chờ xác nhận' : enrollment.status === 'APPROVED' ? 'Đã xác nhận' : 'Đã từ chối'}</span>{enrollment.targetClassName && <span>Lớp yêu cầu: {enrollment.targetClassName}</span>}</div></div>
        {enrollment.studentNote && <blockquote>“{enrollment.studentNote}”</blockquote>}
        {enrollment.status === 'PENDING' && <div className="tpkg-enrollment-actions"><label className="tpkg-field">Lớp tiếp nhận<select value={targetClassByEnrollment[enrollment.id] ?? enrollment.targetClassId ?? packages.find((pkg) => pkg.id === enrollment.packageId)?.linkedClassId ?? ''} onChange={(e) => setTargetClassByEnrollment((v) => ({...v, [enrollment.id]: e.target.value}))}><option value="">Chọn lớp phù hợp</option>{classes.filter((c) => !['ARCHIVED','COMPLETED'].includes(c.status) && (!enrollment.targetClassId || c.id === enrollment.targetClassId) && (!packages.find((pkg) => pkg.id === enrollment.packageId)?.linkedClassId || c.id === packages.find((pkg) => pkg.id === enrollment.packageId)?.linkedClassId)).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.derivedEnrollmentCount}/{c.capacity}</option>)}</select></label><label className="tpkg-field">Ghi chú <span className="tpkg-optional">Tùy chọn</span><input maxLength={500} value={teacherNoteByEnrollment[enrollment.id] || ''} onChange={(e) => setTeacherNoteByEnrollment((v) => ({...v, [enrollment.id]: e.target.value}))} placeholder="Thông tin dành cho học viên"/></label><div className="tpkg-enrollment-buttons"><button className="ds-btn ds-btn-primary ds-btn-sm" type="button" disabled={busyId === enrollment.id || !(targetClassByEnrollment[enrollment.id] || enrollment.targetClassId || packages.find((pkg) => pkg.id === enrollment.packageId)?.linkedClassId)} onClick={() => { const target = targetClassByEnrollment[enrollment.id] || enrollment.targetClassId || packages.find((pkg) => pkg.id === enrollment.packageId)?.linkedClassId || null; if (!target) return; void runAction(enrollment.id, () => teachingPackageService.approveEnrollment(enrollment.id, target, teacherNoteByEnrollment[enrollment.id]), 'Đã xác nhận đăng ký và chuyển yêu cầu sang lớp.'); }}><UserCheck size={14}/> Xác nhận</button><button className="ds-btn ds-btn-outline ds-btn-sm" type="button" disabled={busyId === enrollment.id} onClick={() => setRejectConfirmation({ id: enrollment.id, note: teacherNoteByEnrollment[enrollment.id]?.trim() })}><UserX size={14}/> Từ chối</button></div></div>}
      </article>)}</div>}
    </section>
    <ConfirmDialog isOpen={Boolean(rejectConfirmation)} title="Từ chối yêu cầu đăng ký?" message="Yêu cầu đăng ký này sẽ bị từ chối và học viên sẽ nhận được trạng thái cập nhật." confirmLabel="Từ chối yêu cầu" cancelLabel="Hủy" isDestructive isLoading={Boolean(rejectConfirmation && busyId === rejectConfirmation.id)} errorMessage={rejectConfirmation ? error : null} onCancel={() => { if (!busyId) setRejectConfirmation(null); }} onConfirm={() => { if (rejectConfirmation) void runAction(rejectConfirmation.id, () => teachingPackageService.rejectEnrollment(rejectConfirmation.id, rejectConfirmation.note), 'Đã từ chối yêu cầu đăng ký.').then(() => setRejectConfirmation(null)); }} />
  </div>;
};

export default TeacherPackagesPage;

