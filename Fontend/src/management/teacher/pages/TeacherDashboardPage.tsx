import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  RefreshCw,
  AlertCircle,
  RotateCcw,
  Calendar,
  Users,
  BookOpen,
  ClipboardCheck,
  Clock,
  AlertTriangle,
  LifeBuoy,
  PackageCheck,
  ArrowRight,
  GraduationCap,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { curriculumService } from '../../admin/content/services/curriculum.service';
import { hskRepositoryService } from '../../admin/content/services/hsk-repository.service';
import type { Course, HskLevel } from '../../admin/content/types';
import { PageHeader } from '../../shared/components';
import {
  ActiveClassesSnapshot,
  ClassFormDrawer,
  UpcomingSessionsCard,
} from '../components';
import { teacherPortalService } from '../services';
import type { CreateTeachingClassDTO, UpdateTeachingClassDTO } from '../types';
import type {
  TeacherDashboardDTO,
  TeacherDashboardFilter,
  TeacherDashboardMetricGroup,
  TeacherDashboardRange,
} from '../types/dashboard.types';

type ChartMetricKey =
  | 'submissionsCount'
  | 'assignmentsAssigned'
  | 'averageScore'
  | 'packageEnrollments'
  | 'learningActivities';

const CHART_METRICS: { key: ChartMetricKey; label: string; color: string; suffix?: string }[] = [
  { key: 'submissionsCount', label: 'Bài đã nộp', color: '#2563eb' },
  { key: 'assignmentsAssigned', label: 'Bài tập giao', color: '#0891b2' },
  { key: 'averageScore', label: 'Điểm trung bình (%)', color: '#059669', suffix: '%' },
  { key: 'packageEnrollments', label: 'Đăng ký gói dạy', color: '#7c3aed' },
  { key: 'learningActivities', label: 'Hoạt động học tập', color: '#d97706' },
];

const RANGE_OPTIONS: { value: TeacherDashboardRange; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: '90d', label: '90 ngày' },
  { value: 'custom', label: 'Tùy chỉnh' },
];

const METRIC_GROUP_OPTIONS: { value: TeacherDashboardMetricGroup; label: string }[] = [
  { value: 'all', label: 'Tất cả nhóm chỉ số' },
  { value: 'classes', label: 'Lớp học & Lịch dạy' },
  { value: 'assignments', label: 'Bài tập & Chấm điểm' },
  { value: 'packages', label: 'Gói dạy học' },
  { value: 'students', label: 'Học sinh' },
  { value: 'support', label: 'Hỗ trợ vận hành' },
];

export const TeacherDashboardPage: React.FC = () => {
  const navigate = useNavigate();

  const [filter, setFilter] = useState<TeacherDashboardFilter>({
    range: '30d',
    classId: 'ALL',
    status: 'ALL',
    metricGroup: 'all',
  });

  const [dashboardData, setDashboardData] = useState<TeacherDashboardDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCreateDrawerOpen, setIsCreateDrawerOpen] = useState(false);
  const [hskLevels, setHskLevels] = useState<HskLevel[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [allClassOptions, setAllClassOptions] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [chartMetric, setChartMetric] = useState<ChartMetricKey>('submissionsCount');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    teacherPortalService
      .getClasses({ search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' }, { page: 1, pageSize: 100 })
      .then((res) => setAllClassOptions(res.items.map((c) => ({ id: c.id, name: c.name, code: c.code }))))
      .catch(() => {});
  }, []);

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await teacherPortalService.getDashboard(filter);
      setHskLevels(hskRepositoryService.getLevels());
      setCourses(curriculumService.getCourses());
      setDashboardData(data);
    } catch (err: any) {
      setDashboardData(null);
      setError(err?.message || 'Đã xảy ra lỗi khi tải dữ liệu bảng điều khiển giảng viên.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const handleResetFilters = () => {
    setFilter({
      range: '30d',
      startDate: undefined,
      endDate: undefined,
      classId: 'ALL',
      status: 'ALL',
      metricGroup: 'all',
    });
  };

  const handleCreateClass = async (dto: CreateTeachingClassDTO | UpdateTeachingClassDTO) => {
    await teacherPortalService.createClass(dto as CreateTeachingClassDTO);
    await loadDashboardData();
  };

  const timeSeries = useMemo(() => dashboardData?.charts?.timeSeries ?? [], [dashboardData]);
  const selectedMetricMeta = CHART_METRICS.find((m) => m.key === chartMetric) ?? CHART_METRICS[0];

  const maxChartValue = useMemo(() => {
    const vals = timeSeries.map((p) => Number(p[chartMetric] ?? 0));
    return Math.max(1, ...vals);
  }, [timeSeries, chartMetric]);

  const showGroup = (group: TeacherDashboardMetricGroup) =>
    !filter.metricGroup || filter.metricGroup === 'all' || filter.metricGroup === group;

  if (loading && !dashboardData) {
    return (
      <div style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--muted)' }}>
        Đang tải dữ liệu Tổng quan giảng dạy...
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          padding: 'var(--space-12)',
          textAlign: 'center',
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-xl)',
          margin: 'var(--space-6) 0',
        }}
      >
        <div style={{ color: 'var(--destructive, #ef4444)', marginBottom: 'var(--space-2)', display: 'flex', justifyContent: 'center' }}>
          <AlertCircle size={36} />
        </div>
        <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, marginBottom: '8px' }}>
          Không thể tải dữ liệu Tổng quan giảng dạy
        </h2>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)', marginBottom: 'var(--space-4)' }}>
          {error}
        </p>
        <button type="button" onClick={loadDashboardData} className="ds-btn ds-btn-primary ds-btn-sm" style={{ gap: '6px' }}>
          <RefreshCw size={14} /> Thử lại
        </button>
      </div>
    );
  }

  if (!dashboardData) {
    return null;
  }

  const m = dashboardData.metrics;
  const kpiCards = [
    {
      id: 'classes',
      label: 'Lớp đang phụ trách',
      value: m.activeClassesCount,
      sub: `${m.weeklyTeachingHours} giờ/tuần`,
      icon: <BookOpen size={18} />,
      onClick: () => navigate('/management/teacher/classes'),
    },
    {
      id: 'students',
      label: 'Tổng học sinh',
      value: m.totalEnrolledStudents,
      sub: 'Đang theo học',
      icon: <Users size={18} />,
      onClick: () => navigate('/management/teacher/students'),
    },
    {
      id: 'sessions',
      label: 'Tiết học sắp tới',
      value: m.upcomingSessionsCount ?? dashboardData.upcomingSessions.length,
      sub: 'Theo lịch giảng dạy',
      icon: <Calendar size={18} />,
      onClick: () => navigate('/management/teacher/calendar'),
    },
    {
      id: 'assignments',
      label: 'Bài tập đang giao',
      value: m.activeAssignmentsCount ?? 0,
      sub: `Hoàn thành ${m.assignmentCompletionRate ?? 0}%`,
      icon: <GraduationCap size={18} />,
      onClick: () => navigate('/management/teacher/assignments'),
    },
    {
      id: 'pending-grading',
      label: 'Bài nộp chưa chấm',
      value: m.pendingSubmissionsCount,
      sub: 'Cần chấm & trả kết quả',
      icon: <ClipboardCheck size={18} />,
      onClick: () => navigate('/management/teacher/grading'),
    },
    {
      id: 'enrollments',
      label: 'Đăng ký gói chờ duyệt',
      value: m.pendingPackageEnrollmentsCount ?? 0,
      sub: 'Gói dạy học',
      icon: <PackageCheck size={18} />,
      onClick: () => navigate('/management/teacher/packages'),
    },
    {
      id: 'at-risk',
      label: 'Học sinh cần hỗ trợ',
      value: m.atRiskStudentsCount ?? 0,
      sub: 'Điểm hoặc chuyên cần thấp',
      icon: <AlertTriangle size={18} />,
      onClick: () => navigate('/management/teacher/ai-analytics'),
    },
    {
      id: 'support',
      label: 'Yêu cầu hỗ trợ mở',
      value: m.unreadSupportCount ?? 0,
      sub: 'Hỗ trợ vận hành',
      icon: <LifeBuoy size={18} />,
      onClick: () => navigate('/management/teacher/support'),
    },
  ];

  const todaySessions = dashboardData.upcomingSessions.filter((s) => s.isToday);

  return (
    <div className="teacher-dashboard-page" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title="Tổng quan giảng dạy"
        subtitle={`Giảng viên: ${dashboardData.teacherName} • Theo dõi lớp học, lịch dạy, chấm bài và tiến độ học sinh.`}
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <button
              type="button"
              onClick={loadDashboardData}
              className="ds-btn ds-btn-outline ds-btn-sm"
              disabled={loading}
              style={{ gap: '6px' }}
            >
              <RefreshCw size={14} /> Làm mới
            </button>
            <button
              type="button"
              onClick={() => setIsCreateDrawerOpen(true)}
              className="ds-btn ds-btn-primary ds-btn-sm"
              style={{ gap: '6px' }}
            >
              <Plus size={16} /> Tạo lớp mới
            </button>
          </div>
        }
      />

      {/* Filter Bar */}
      <section
        aria-label="Bộ lọc thống kê giảng dạy"
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-4)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
          alignItems: 'flex-end',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '140px' }}>
          <label htmlFor="td-range" style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>
            Khoảng thời gian
          </label>
          <select
            id="td-range"
            className="ds-input ds-input-sm"
            value={filter.range}
            onChange={(e) => setFilter((f) => ({ ...f, range: e.target.value as TeacherDashboardRange }))}
          >
            {RANGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {filter.range === 'custom' && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor="td-start" style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>
                Từ ngày
              </label>
              <input
                id="td-start"
                type="date"
                className="ds-input ds-input-sm"
                value={filter.startDate ?? ''}
                onChange={(e) => setFilter((f) => ({ ...f, startDate: e.target.value }))}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor="td-end" style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>
                Đến ngày
              </label>
              <input
                id="td-end"
                type="date"
                className="ds-input ds-input-sm"
                value={filter.endDate ?? ''}
                onChange={(e) => setFilter((f) => ({ ...f, endDate: e.target.value }))}
              />
            </div>
          </>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '180px' }}>
          <label htmlFor="td-class" style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>
            Lớp học
          </label>
          <select
            id="td-class"
            className="ds-input ds-input-sm"
            value={filter.classId ?? 'ALL'}
            onChange={(e) => setFilter((f) => ({ ...f, classId: e.target.value }))}
          >
            <option value="ALL">Tất cả lớp học</option>
            {(allClassOptions.length > 0 ? allClassOptions : dashboardData.activeClasses).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '150px' }}>
          <label htmlFor="td-status" style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>
            Trạng thái lớp
          </label>
          <select
            id="td-status"
            className="ds-input ds-input-sm"
            value={filter.status ?? 'ALL'}
            onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))}
          >
            <option value="ALL">Đang hoạt động & Sắp mở</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="UPCOMING">Sắp mở</option>
            <option value="COMPLETED">Đã hoàn thành</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: '180px' }}>
          <label htmlFor="td-group" style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--muted)' }}>
            Nhóm tiêu chí
          </label>
          <select
            id="td-group"
            className="ds-input ds-input-sm"
            value={filter.metricGroup ?? 'all'}
            onChange={(e) => setFilter((f) => ({ ...f, metricGroup: e.target.value as TeacherDashboardMetricGroup }))}
          >
            {METRIC_GROUP_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleResetFilters}
          className="ds-btn ds-btn-ghost ds-btn-sm"
          style={{ gap: '6px' }}
        >
          <RotateCcw size={14} /> Đặt lại
        </button>
      </section>

      {/* KPI Strip (Clean, minimal, non-cluttered) */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 'var(--space-3)',
        }}
      >
        {kpiCards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={card.onClick}
            style={{
              textAlign: 'left',
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-lg)',
              padding: 'var(--space-4)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--muted)' }}>
              <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>{card.label}</span>
              {card.icon}
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text)' }}>{card.value}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>{card.sub}</div>
          </button>
        ))}
      </section>

      {/* Charts Section */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)',
          gap: 'var(--space-4)',
        }}
      >
        {/* Time-series chart */}
        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-5)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: 'var(--space-4)' }}>
            <div>
              <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>
                Xu hướng giảng dạy & học tập
              </h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)', margin: '2px 0 0' }}>
                Dữ liệu tổng hợp theo khoảng thời gian đã chọn
              </p>
            </div>
            <select
              aria-label="Chọn chỉ số biểu đồ"
              className="ds-input ds-input-sm"
              value={chartMetric}
              onChange={(e) => setChartMetric(e.target.value as ChartMetricKey)}
            >
              {CHART_METRICS.map((cm) => (
                <option key={cm.key} value={cm.key}>
                  {cm.label}
                </option>
              ))}
            </select>
          </div>

          {timeSeries.length === 0 ? (
            <div style={{ padding: 'var(--space-8)', textAlign: 'center', color: 'var(--muted)', fontSize: 'var(--text-sm)' }}>
              Chưa có dữ liệu trong khoảng thời gian này.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '190px', minWidth: '420px', paddingTop: '20px' }}>
                {timeSeries.map((pt, idx) => {
                  const val = Number(pt[chartMetric] ?? 0);
                  const pct = Math.max(4, Math.round((val / maxChartValue) * 100));
                  const isHovered = hoveredIdx === idx;
                  return (
                    <div
                      key={pt.dateKey}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      style={{
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        height: '100%',
                        justifyContent: 'flex-end',
                        position: 'relative',
                      }}
                      title={`${pt.dateLabel}: ${val}${selectedMetricMeta.suffix ?? ''}`}
                    >
                      {isHovered && (
                        <div
                          style={{
                            position: 'absolute',
                            top: 0,
                            backgroundColor: 'var(--text)',
                            color: 'var(--surface)',
                            fontSize: '11px',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            whiteSpace: 'nowrap',
                            zIndex: 2,
                          }}
                        >
                          {pt.dateLabel}: {val}
                          {selectedMetricMeta.suffix ?? ''}
                        </div>
                      )}
                      <div
                        style={{
                          width: '100%',
                          maxWidth: '28px',
                          height: `${pct}%`,
                          backgroundColor: selectedMetricMeta.color,
                          opacity: isHovered ? 1 : 0.82,
                          borderRadius: '4px 4px 0 0',
                          transition: 'opacity 0.15s ease',
                        }}
                      />
                      <span style={{ fontSize: '10px', color: 'var(--muted)', marginTop: '6px', whiteSpace: 'nowrap' }}>
                        {pt.dateLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Class Average Score & Completion */}
        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-5)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        >
          <div>
            <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>
              Điểm trung bình theo lớp
            </h3>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)', margin: '2px 0 0' }}>
              Tỷ lệ hoàn thành & điểm đã chấm
            </p>
          </div>
          {(dashboardData.charts?.classPerformance ?? []).length === 0 ? (
            <div style={{ color: 'var(--muted)', fontSize: 'var(--text-sm)', padding: 'var(--space-6) 0' }}>
              Chưa có dữ liệu lớp học.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {dashboardData.charts!.classPerformance.slice(0, 6).map((cp) => (
                <div key={cp.classId} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                    <Link to={`/management/teacher/classes/${cp.classId}`} style={{ color: 'var(--text)', textDecoration: 'none' }}>
                      {cp.className}
                    </Link>
                    <span style={{ color: 'var(--muted)' }}>
                      {cp.averageScore !== null && cp.averageScore !== undefined ? `${cp.averageScore}%` : 'Chưa có điểm'} • {cp.completionRate}% nộp
                    </span>
                  </div>
                  <div style={{ height: '6px', backgroundColor: 'var(--border)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.min(100, cp.averageScore ?? cp.completionRate)}%`,
                        backgroundColor: cp.averageScore !== null && cp.averageScore !== undefined ? '#059669' : '#2563eb',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Actionable Worklists & Split Workspace */}
      <div className="teacher-dashboard-split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {showGroup('classes') && (
            <>
              {todaySessions.length > 0 && (
                <div
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-lg)',
                    padding: 'var(--space-4)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                    <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Clock size={16} /> Tiết học hôm nay ({todaySessions.length})
                    </h3>
                    <Link to="/management/teacher/calendar" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                      Mở lịch giảng dạy
                    </Link>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {todaySessions.map((s) => (
                      <div
                        key={s.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '10px 12px',
                          border: '1px solid var(--border)',
                          borderRadius: 'var(--radius-md)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{s.className}</div>
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
                            {s.timeRange} • {s.locationType}
                          </div>
                        </div>
                        <Link to={`/management/teacher/classes/${s.classId}`} className="ds-btn ds-btn-outline ds-btn-sm">
                          Vào lớp
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <UpcomingSessionsCard
                sessions={dashboardData.upcomingSessions}
                onViewAllClasses={() => navigate('/management/teacher/calendar')}
              />
              <ActiveClassesSnapshot classes={dashboardData.activeClasses} />
            </>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {/* Pending Grading */}
          {showGroup('assignments') && (
            <div
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-4)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>
                  Bài nộp chờ chấm ({dashboardData.pendingSubmissions.length})
                </h3>
                <Link to="/management/teacher/grading" style={{ fontSize: 'var(--text-xs)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  Chấm bài <ArrowRight size={12} />
                </Link>
              </div>
              {dashboardData.pendingSubmissions.length === 0 ? (
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>Không có bài nộp nào đang chờ chấm.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {dashboardData.pendingSubmissions.slice(0, 5).map((sub) => (
                    <div
                      key={sub.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 10px',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-md)',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>{sub.studentName}</div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
                          {sub.assignmentTitle} • {sub.className}
                        </div>
                      </div>
                      <Link to={`/management/teacher/grading?submissionId=${sub.id}`} className="ds-btn ds-btn-outline ds-btn-sm">
                        Chấm
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Upcoming Due Assignments */}
          {showGroup('assignments') && (dashboardData.upcomingDueAssignments?.length ?? 0) > 0 && (
            <div
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-4)',
              }}
            >
              <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: '0 0 10px' }}>
                Bài tập sắp đến hạn
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {dashboardData.upcomingDueAssignments!.map((a) => (
                  <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', padding: '8px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{a.title}</div>
                      <div style={{ color: 'var(--muted)' }}>{a.className}</div>
                    </div>
                    <div style={{ textAlign: 'right', color: 'var(--muted)' }}>
                      <div>{a.dueDate ? new Date(a.dueDate).toLocaleDateString('vi-VN') : ''}</div>
                      <div>{a.submittedCount}/{a.targetCount} đã nộp</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pending Package Enrollments */}
          {showGroup('packages') && (
            <div
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-4)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>
                  Đăng ký gói học chờ duyệt ({dashboardData.pendingEnrollments?.length ?? 0})
                </h3>
                <Link to="/management/teacher/packages" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                  Quản lý gói
                </Link>
              </div>
              {(dashboardData.pendingEnrollments?.length ?? 0) === 0 ? (
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}>Không có đăng ký gói nào đang chờ duyệt.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {dashboardData.pendingEnrollments!.map((en) => (
                    <div key={en.enrollmentId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{en.studentName}</div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>{en.packageTitle}</div>
                      </div>
                      <Link to="/management/teacher/packages" className="ds-btn ds-btn-outline ds-btn-sm">
                        Xử lý
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* At-risk Students */}
          {showGroup('students') && (dashboardData.atRiskStudents?.length ?? 0) > 0 && (
            <div
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-4)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>
                  Học sinh cần hỗ trợ ({dashboardData.atRiskStudents!.length})
                </h3>
                <Link to="/management/teacher/ai-analytics" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                  AI Phân tích
                </Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {dashboardData.atRiskStudents!.map((st) => (
                  <div key={`${st.classId}-${st.studentId}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{st.studentName}</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>{st.className} • {st.reason}</div>
                    </div>
                    <Link to={`/management/teacher/students/${st.studentId}`} className="ds-btn ds-btn-outline ds-btn-sm">
                      Chi tiết
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Open Support Tickets */}
          {showGroup('support') && (dashboardData.openSupportTickets?.length ?? 0) > 0 && (
            <div
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-4)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>
                  Yêu cầu hỗ trợ đang mở
                </h3>
                <Link to="/management/teacher/support" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                  Mở hộp thư
                </Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {dashboardData.openSupportTickets!.map((tk) => (
                  <div key={tk.ticketId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', padding: '8px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{tk.subject}</div>
                      <div style={{ color: 'var(--muted)' }}>{tk.ticketCode}</div>
                    </div>
                    <span style={{ fontWeight: 600 }}>{tk.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <ClassFormDrawer
        isOpen={isCreateDrawerOpen}
        onClose={() => setIsCreateDrawerOpen(false)}
        onSubmit={handleCreateClass}
        hskLevels={hskLevels}
        courses={courses}
      />
    </div>
  );
};

export default TeacherDashboardPage;
