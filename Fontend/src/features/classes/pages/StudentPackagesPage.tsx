import React, { useEffect, useState, useCallback } from 'react';
import { Package, Calendar, Clock, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  teachingPackageService,
  type TeachingPackageDto,
  type TeachingPackageEnrollmentDto,
} from '../../../management/teacher/services/teaching-package.service';
import { Button } from '../../../design-system';
import '../student-classes-page.css';

export const StudentPackagesPage: React.FC = () => {
  const [packages, setPackages] = useState<TeachingPackageDto[]>([]);
  const [enrollments, setEnrollments] = useState<TeachingPackageEnrollmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pkgs, myEnrs] = await Promise.all([
        teachingPackageService.getPublishedPackages(),
        teachingPackageService.getMyEnrollments().catch(() => [] as TeachingPackageEnrollmentDto[]),
      ]);
      setPackages(pkgs);
      setEnrollments(myEnrs);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách gói dạy học.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleEnroll = async (pkg: TeachingPackageDto) => {
    if (submittingId) return;
    setSubmittingId(pkg.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await teachingPackageService.enrollInPackage(pkg.id);
      setSuccessMsg(`Đã gửi yêu cầu đăng ký gói "${pkg.title}". Vui lòng chờ giảng viên xác nhận.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Không thể đăng ký gói dạy học.');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="student-content-container student-classes-page" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <section style={{ padding: '24px', borderRadius: '16px', backgroundColor: 'var(--surface)', border: '1.5px solid var(--border)', display: 'flex', alignItems: 'center', gap: '14px' }}>
        <div style={{ width: '48px', height: '48px', borderRadius: '14px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Package size={24} />
        </div>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>Gói dạy học của Giảng viên</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--muted)' }}>
            Xem chi tiết học phí, số buổi, lịch học và đăng ký trực tiếp với giảng viên.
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

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '48px 0' }}>
          <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
        </div>
      ) : packages.length === 0 ? (
        <div style={{ padding: '40px 24px', borderRadius: '16px', backgroundColor: 'var(--surface)', border: '1.5px dashed var(--border)', textAlign: 'center', color: 'var(--muted)' }}>
          Hiện chưa có gói dạy học nào được mở đăng ký từ giảng viên.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px' }}>
          {packages.map((pkg) => {
            const myEnr = enrollments.find((e) => e.packageId === pkg.id && e.status !== 'REJECTED');
            return (
              <div key={pkg.id} style={{ padding: '20px', borderRadius: '16px', backgroundColor: 'var(--surface)', border: '1.5px solid var(--border)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: 700, marginBottom: '4px' }}>
                    {pkg.hskLevelId.toUpperCase()} · {pkg.teacherName}
                  </div>
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 700 }}>{pkg.title}</h3>
                  <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: 'var(--muted)' }}>{pkg.description || 'Khóa học kèm trực tiếp theo lộ trình HSK.'}</p>
                  <div style={{ fontSize: '20px', fontWeight: 800, marginBottom: '10px' }}>
                    {new Intl.NumberFormat('vi-VN').format(pkg.feeVnd)} đ
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', color: 'var(--muted)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={14} /> {pkg.totalSessions} buổi học
                    </span>
                    {pkg.scheduleSummary && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Calendar size={14} /> {pkg.scheduleSummary}
                      </span>
                    )}
                  </div>
                </div>

                {myEnr ? (
                  <div style={{ padding: '10px', borderRadius: '10px', backgroundColor: 'var(--background)', textAlign: 'center', fontSize: '13px', fontWeight: 700 }}>
                    Trạng thái: {myEnr.status === 'APPROVED' ? 'Đã duyệt (Đã vào lớp)' : 'Đang chờ giảng viên duyệt'}
                  </div>
                ) : (
                  <Button variant="primary" disabled={submittingId === pkg.id} onClick={() => void handleEnroll(pkg)}>
                    {submittingId === pkg.id ? 'Đang gửi...' : 'Đăng ký gói học'}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default StudentPackagesPage;
