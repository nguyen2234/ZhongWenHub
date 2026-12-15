import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Info,
  Users,
  Calendar,
  CheckSquare,
  BarChart3,
  BookOpen,
  ClipboardList,
  ArrowLeft,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { curriculumService } from '../../admin/content/services/curriculum.service';
import { hskRepositoryService } from '../../admin/content/services/hsk-repository.service';
import type { Course, HskLevel } from '../../admin/content/types';
import { ConfirmDialog } from '../../shared/components';
import {
  ClassAssignmentsTab,
  ClassAttendanceModal,
  ClassCurriculumTab,
  ClassDetailHeader,
  ClassFormDrawer,
  ClassOverviewTab,
  ClassPerformanceTab,
  ClassScheduleTab,
  ClassStudentsTab,
} from '../components';
import { teacherPortalService } from '../services';
import { teachingPackageService } from '../services/teaching-package.service';
import type {
  ClassDetailDTO,
  ClassMemberViewDTO,
  CreateTeachingClassDTO,
  UpdateTeachingClassDTO,
} from '../types';

type ActiveTab = 'overview' | 'students' | 'schedule' | 'curriculum' | 'assignments' | 'attendance' | 'performance';

export const TeacherClassDetailPage: React.FC = () => {
  const { classId } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as ActiveTab) || 'overview';

  // Tab State
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);

  // Data State
  const [detail, setDetail] = useState<ClassDetailDTO | null>(null);
  const [linkedPackageId, setLinkedPackageId] = useState<string | null>(null);
  const [packageLookupError, setPackageLookupError] = useState(false);
  const [packageLookupComplete, setPackageLookupComplete] = useState(false);
  const [members, setMembers] = useState<ClassMemberViewDTO[]>([]);
  const [hskLevels, setHskLevels] = useState<HskLevel[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dialog & Drawer
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const loadClassDetail = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    setError(null);
    setPackageLookupComplete(false);
    setPackageLookupError(false);
    setLinkedPackageId(null);
    try {
      const data = await teacherPortalService.getClassById(classId);
      if (data) {
        setDetail(data);
        const memberList = await teacherPortalService.getClassMembers(classId);
        setMembers(memberList);
        try {
          const packages = await teachingPackageService.getMyPackages();
          setLinkedPackageId(packages.find((pkg) => pkg.linkedClassId === classId)?.id ?? null);
          setPackageLookupComplete(true);
        } catch {
          setPackageLookupError(true);
        }
      } else {
        setDetail(null);
      }
      setHskLevels(hskRepositoryService.getLevels());
      setCourses(curriculumService.getCourses());
    } catch (err: any) {
      setError(err?.message || 'Đã xảy ra lỗi khi tải thông tin lớp học.');
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    loadClassDetail();
  }, [loadClassDetail]);

  const handleUpdateClass = async (dto: CreateTeachingClassDTO | UpdateTeachingClassDTO) => {
    if (!classId) return;
    if (!packageLookupComplete || linkedPackageId) throw new Error('Vui lòng chỉnh sửa thông tin lớp từ danh sách lớp học.');
    await teacherPortalService.updateClass(classId, dto as UpdateTeachingClassDTO);
    await loadClassDetail();
  };

  const handleConfirmArchive = async () => {
    if (!classId || !packageLookupComplete) return;
    setArchiveError(null);
    try {
      if (linkedPackageId) await teachingPackageService.archivePackage(linkedPackageId);
      else await teacherPortalService.archiveClass(classId);
      setIsArchiveDialogOpen(false);
      navigate('/management/teacher/classes');
    } catch (err: any) {
      setArchiveError(err?.message || 'Không thể lưu trữ lớp học.');
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--muted)' }}>
        Đang tải thông tin lớp học...
      </div>
    );
  }

  if (error) {
    return (
    <div className="teacher-classes-page"
        style={{
          padding: 'var(--space-12)',
          textAlign: 'center',
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-xl)',
        }}
      >
        <div style={{ color: 'var(--destructive, #ef4444)', marginBottom: 'var(--space-2)', display: 'flex', justifyContent: 'center' }}>
          <AlertCircle size={36} />
        </div>
        <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, marginBottom: '8px' }}>
          Không thể tải thông tin lớp học
        </h2>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', marginBottom: 'var(--space-4)' }}>
          {error}
        </p>
        <div style={{ display: 'flex', gap: 'var(--space-3)', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={loadClassDetail}
            className="ds-btn ds-btn-primary ds-btn-sm"
            style={{ gap: '6px' }}
          >
            <RefreshCw size={14} /> Thử lại
          </button>
          <button
            type="button"
            onClick={() => navigate('/management/teacher/classes')}
            className="ds-btn ds-btn-outline ds-btn-sm"
            style={{ gap: '6px' }}
          >
            <ArrowLeft size={14} /> Quay lại danh sách lớp
          </button>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div
        style={{
          padding: 'var(--space-12)',
          textAlign: 'center',
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-xl)',
        }}
      >
        <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, marginBottom: '8px' }}>
          Không tìm thấy lớp học
        </h2>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', marginBottom: 'var(--space-4)' }}>
          Lớp học này không tồn tại hoặc bạn không có quyền phụ trách giảng dạy.
        </p>
        <button
          type="button"
          onClick={() => navigate('/management/teacher/classes')}
          className="ds-btn ds-btn-primary ds-btn-sm"
          style={{ gap: '6px' }}
        >
          <ArrowLeft size={14} /> Quay lại danh sách lớp
        </button>
      </div>
    );
  }

  return (
    <div>
      {/* Class Detail Header */}
      <ClassDetailHeader
        detail={detail}
        actionsAvailable={packageLookupComplete}
        onEdit={() => linkedPackageId
          ? navigate(`/management/teacher/classes?edit=${linkedPackageId}`)
          : setIsEditDrawerOpen(true)}
              onArchive={() => {
                setArchiveError(null);
                setIsArchiveDialogOpen(true);
              }}
      />
      {packageLookupError && <div role="alert" style={{ marginBottom: 'var(--space-4)', color: 'var(--muted)' }}>
        Chưa xác định được thông tin liên kết của lớp. <button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => void loadClassDetail()}>Thử lại</button>
      </div>}

      {/* 5 Tabs Navigation */}
      <div className="tp-tabs-nav" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          onClick={() => setActiveTab('overview')}
          className={`tp-tab-item ${activeTab === 'overview' ? 'active' : ''}`}
        >
          <Info size={16} /> Tổng Quan
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'students'}
          onClick={() => setActiveTab('students')}
          className={`tp-tab-item ${activeTab === 'students' ? 'active' : ''}`}
        >
          <Users size={16} /> Học Viên ({detail.derivedEnrollmentCount})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'schedule'}
          onClick={() => setActiveTab('schedule')}
          className={`tp-tab-item ${activeTab === 'schedule' ? 'active' : ''}`}
        >
          <Calendar size={16} /> Lịch Dạy ({detail.schedules.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'curriculum'}
          onClick={() => setActiveTab('curriculum')}
          className={`tp-tab-item ${activeTab === 'curriculum' ? 'active' : ''}`}
        >
          <BookOpen size={16} /> Bài Giảng
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'assignments'}
          onClick={() => setActiveTab('assignments')}
          className={`tp-tab-item ${activeTab === 'assignments' ? 'active' : ''}`}
        >
          <CheckSquare size={16} /> Bài Tập
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'attendance'}
          onClick={() => setActiveTab('attendance')}
          className={`tp-tab-item ${activeTab === 'attendance' ? 'active' : ''}`}
        >
          <ClipboardList size={16} /> Điểm Danh
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'performance'}
          onClick={() => setActiveTab('performance')}
          className={`tp-tab-item ${activeTab === 'performance' ? 'active' : ''}`}
        >
          <BarChart3 size={16} /> Kết Quả Học Tập
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'overview' && <ClassOverviewTab detail={detail} />}
      {activeTab === 'students' && (
        <ClassStudentsTab
          classId={classId}
          members={members}
          onMemberAdded={loadClassDetail}
          onMemberRemoved={loadClassDetail}
        />
      )}
      {activeTab === 'schedule' && (
        <ClassScheduleTab
          schedules={detail.schedules}
          classInfo={detail.classInfo}
          canEditSchedule={packageLookupComplete && !['COMPLETED', 'ARCHIVED'].includes(detail.classInfo.status) &&
            ((!detail.classInfo.isScheduleConfirmed && (members.length === 0 || Boolean(linkedPackageId))) ||
              (Boolean(linkedPackageId) && detail.schedules.length === 0))}
          classId={classId}
          className={detail.classInfo.name}
          members={members}
          onAttendanceSaved={loadClassDetail}
          onScheduleSaved={async (schedules) => {
            await teacherPortalService.updateClassSchedules(classId!, schedules);
            await loadClassDetail();
          }}
          onEditClass={() => linkedPackageId
            ? navigate(`/management/teacher/classes?edit=${linkedPackageId}`)
            : setIsEditDrawerOpen(true)}
          onScheduleConfirmed={async () => {
            await teacherPortalService.confirmOfficialSchedule(classId!);
            await loadClassDetail();
          }}
        />
      )}
      {activeTab === 'curriculum' && (
        <ClassCurriculumTab
          classId={classId!}
          className={detail.classInfo.name}
        />
      )}
      {activeTab === 'assignments' && (
        <ClassAssignmentsTab
          classId={classId!}
          className={detail.classInfo.name}
        />
      )}
      {activeTab === 'attendance' && (
        <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700 }}>Điểm danh lớp {detail.classInfo.name}</h3>
              <p style={{ margin: '4px 0 0', fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
                Tỷ lệ chuyên cần trung bình: {detail.derivedAttendanceAverage}% • {members.length} học viên
              </p>
            </div>
            <button type="button" onClick={() => setIsAttendanceModalOpen(true)} className="ds-btn ds-btn-primary ds-btn-sm">
              Ghi nhận điểm danh
            </button>
          </div>
          <ClassAttendanceModal
            isOpen={isAttendanceModalOpen}
            onClose={() => setIsAttendanceModalOpen(false)}
            classId={classId!}
            className={detail.classInfo.name}
            members={members}
            onAttendanceSaved={() => {
              // Keep the modal open long enough for its success confirmation
              // to be visible; it closes itself after the confirmation delay.
              void loadClassDetail();
            }}
          />
        </div>
      )}
      {activeTab === 'performance' && (
        <ClassPerformanceTab
          classId={classId!}
        />
      )}

      {/* Edit Drawer */}
      <ClassFormDrawer
        isOpen={isEditDrawerOpen}
        onClose={() => setIsEditDrawerOpen(false)}
        onSubmit={handleUpdateClass}
        editingClass={detail.classInfo}
        initialSchedules={detail.schedules}
        hskLevels={hskLevels}
        courses={courses}
      />

      {/* Confirm Archive Dialog */}
      <ConfirmDialog
        isOpen={isArchiveDialogOpen}
        title="Xác nhận lưu trữ lớp học"
        message={`Bạn có chắc chắn muốn chuyển lớp "${detail.classInfo.name}" (${detail.classInfo.code}) vào trạng thái Lưu trữ (Archived)? Lớp học sẽ được đóng và ẩn khỏi danh sách lớp đang dạy.`}
        confirmLabel="Lưu trữ lớp"
        cancelLabel="Hủy bỏ"
        isDestructive={true}
        errorMessage={archiveError}
        onConfirm={handleConfirmArchive}
        onCancel={() => setIsArchiveDialogOpen(false)}
      />
    </div>
  );
};

export default TeacherClassDetailPage;
