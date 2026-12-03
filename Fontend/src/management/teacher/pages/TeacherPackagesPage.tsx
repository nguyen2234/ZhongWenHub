import React, { useEffect, useState, useCallback } from 'react';
import { Package, Plus, CheckCircle2, Archive, Send, Loader2, AlertCircle, UserCheck, UserX } from 'lucide-react';
import {
  teachingPackageService,
  type TeachingPackageDto,
  type TeachingPackageEnrollmentDto,
} from '../services/teaching-package.service';
import { teacherPortalService } from '../services/teacher-portal.service';
import type { ClassSummaryDTO } from '../types/class.types';

export const TeacherPackagesPage: React.FC = () => {
  const [packages, setPackages] = useState<TeachingPackageDto[]>([]);
  const [enrollments, setEnrollments] = useState<TeachingPackageEnrollmentDto[]>([]);
  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hskLevelId, setHskLevelId] = useState('level-hsk-1');
  const [feeVnd, setFeeVnd] = useState<number>(500000);
  const [totalSessions, setTotalSessions] = useState<number>(12);
  const [scheduleSummary, setScheduleSummary] = useState('');
  const [linkedClassId, setLinkedClassId] = useState<string>('');
  const [selectedClassByPkg, setSelectedClassByPkg] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pkgs, clsPage, enrs] = await Promise.all([
        teachingPackageService.getMyPackages(),
        teacherPortalService.getClasses({ search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' }, { page: 1, pageSize: 50 }),
        teachingPackageService.getTeacherEnrollments(),
      ]);
      setPackages(pkgs);
      setClasses(clsPage.items || []);
      setEnrollments(enrs || []);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách gói giảng dạy.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await teachingPackageService.createPackage({
        title: title.trim(),
        description: description.trim(),
        hskLevelId,
        feeVnd,
        totalSessions,
        scheduleSummary: scheduleSummary.trim(),
        linkedClassId: linkedClassId || null,
        assignmentTemplates: [],
      });
      setTitle('');
      setDescription('');
      setScheduleSummary('');
      setMessage('Đã tạo gói giảng dạy mới.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo gói giảng dạy.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublish = async (id: string) => {
    setError(null);
    try {
      await teachingPackageService.publishPackage(id);
      setMessage('Đã xuất bản gói giảng dạy.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Không thể xuất bản gói.');
    }
  };

  const handleArchive = async (id: string) => {
    setError(null);
    try {
      await teachingPackageService.archivePackage(id);
      setMessage('Đã lưu trữ gói giảng dạy.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu trữ gói.');
    }
  };

  const handleApply = async (packageId: string) => {
    const classId = selectedClassByPkg[packageId];
    if (!classId) {
      setError('Vui lòng chọn lớp học để áp dụng gói.');
      return;
    }
    setError(null);
    try {
      const res = await teachingPackageService.applyToClass(packageId, classId, true);
      setMessage(`Đã áp dụng phiên bản v${res.appliedVersion} vào lớp (tạo ${res.createdDraftAssignmentsCount} bài tập nháp).`);
    } catch (err: any) {
      setError(err?.message || 'Không thể áp dụng gói vào lớp.');
    }
  };

  const handleApproveEnrollment = async (enrollmentId: string) => {
    setError(null);
    try {
      await teachingPackageService.approveEnrollment(enrollmentId);
      setMessage('Đã xác nhận đăng ký và liên kết học viên vào lớp học.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Không thể duyệt đăng ký.');
    }
  };

  const handleRejectEnrollment = async (enrollmentId: string) => {
    setError(null);
    try {
      await teachingPackageService.rejectEnrollment(enrollmentId, 'Không phù hợp lịch học hiện tại.');
      setMessage('Đã từ chối yêu cầu đăng ký.');
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Không thể từ chối đăng ký.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <Package size={24} style={{ color: 'var(--primary)' }} />
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Gói dạy học &amp; Đăng ký học viên</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
            Quản lý học phí, số buổi, lịch học, lớp liên kết và duyệt yêu cầu đăng ký từ học viên.
          </p>
        </div>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#FFF0F1', border: '1px solid #fed7da', color: '#c92a2a', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46' }}>
          {message}
        </div>
      )}

      <form onSubmit={handleCreate} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', padding: '16px', borderRadius: '14px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0' }}>
        <input
          type="text"
          placeholder="Tên gói dạy học..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          type="text"
          placeholder="Mô tả ngắn..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          type="number"
          min={0}
          placeholder="Học phí (VND)"
          value={feeVnd}
          onChange={(e) => setFeeVnd(Number(e.target.value) || 0)}
          style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          type="number"
          min={1}
          max={500}
          placeholder="Số buổi"
          value={totalSessions}
          onChange={(e) => setTotalSessions(Number(e.target.value) || 1)}
          style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <input
          type="text"
          placeholder="Lịch học (vd: T3-T5 19:30)"
          value={scheduleSummary}
          onChange={(e) => setScheduleSummary(e.target.value)}
          style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
        />
        <select value={hskLevelId} onChange={(e) => setHskLevelId(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={`level-hsk-${n}`}>HSK {n}</option>
          ))}
        </select>
        <select value={linkedClassId} onChange={(e) => setLinkedClassId(e.target.value)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
          <option value="">Lớp liên kết (tùy chọn)</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button
          type="submit"
          disabled={submitting || !title.trim()}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: 'var(--primary)', color: 'var(--primary-foreground)', fontWeight: 600, cursor: 'pointer' }}
        >
          <Plus size={16} />
          <span>Tạo gói</span>
        </button>
      </form>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '32px' }}>
          <Loader2 size={24} className="animate-spin" />
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            {packages.map((pkg) => (
              <div key={pkg.id} style={{ padding: '18px', borderRadius: '14px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{pkg.title}</strong>
                  <span style={{ fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', backgroundColor: 'var(--primary-light)', color: 'var(--primary-dark)' }}>
                    {pkg.status} · v{pkg.version}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>{pkg.description || 'Không có mô tả'}</p>
                <div style={{ fontSize: '12px', color: '#334155', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span>Học phí: <strong>{new Intl.NumberFormat('vi-VN').format(pkg.feeVnd)} đ</strong> · {pkg.totalSessions} buổi</span>
                  {pkg.scheduleSummary && <span>Lịch học: {pkg.scheduleSummary}</span>}
                  {pkg.linkedClassName && <span>Lớp liên kết: <strong>{pkg.linkedClassName}</strong></span>}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {pkg.status === 'DRAFT' && (
                    <button type="button" onClick={() => void handlePublish(pkg.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #10b981', backgroundColor: '#ecfdf5', color: '#065f46', fontSize: '12px', cursor: 'pointer' }}>
                      <CheckCircle2 size={14} /> Xuất bản
                    </button>
                  )}
                  {pkg.status !== 'ARCHIVED' && (
                    <button type="button" onClick={() => void handleArchive(pkg.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#475569', fontSize: '12px', cursor: 'pointer' }}>
                      <Archive size={14} /> Lưu trữ
                    </button>
                  )}
                </div>

                {pkg.status === 'PUBLISHED' && classes.length > 0 && (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                    <select
                      value={selectedClassByPkg[pkg.id] || ''}
                      onChange={(e) => setSelectedClassByPkg((prev) => ({ ...prev, [pkg.id]: e.target.value }))}
                      style={{ flex: 1, padding: '6px 8px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    >
                      <option value="">Chọn lớp để áp dụng...</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleApply(pkg.id)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: 'none', backgroundColor: 'var(--primary)', color: 'var(--primary-foreground)', fontSize: '12px', cursor: 'pointer' }}
                    >
                      <Send size={13} /> Áp dụng
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700 }}>Yêu cầu đăng ký từ học viên ({enrollments.length})</h2>
            {enrollments.length === 0 ? (
              <div style={{ padding: '16px', borderRadius: '12px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', color: '#64748b', fontSize: '13px' }}>
                Chưa có yêu cầu đăng ký nào.
              </div>
            ) : (
              enrollments.map((enr) => (
                <div key={enr.id} style={{ padding: '14px 16px', borderRadius: '12px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '14px' }}>{enr.studentName} ({enr.studentEmail}) → {enr.packageTitle}</div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      Trạng thái: <strong>{enr.status}</strong> {enr.studentNote ? `· Ghi chú: "${enr.studentNote}"` : ''}
                    </div>
                  </div>
                  {enr.status === 'PENDING' && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button type="button" onClick={() => void handleApproveEnrollment(enr.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: 'none', backgroundColor: '#10b981', color: '#ffffff', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                        <UserCheck size={14} /> Xác nhận
                      </button>
                      <button type="button" onClick={() => void handleRejectEnrollment(enr.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #ef4444', backgroundColor: '#ffffff', color: '#ef4444', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>
                        <UserX size={14} /> Từ chối
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default TeacherPackagesPage;
