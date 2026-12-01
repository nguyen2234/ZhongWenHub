import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  GraduationCap,
  FolderKanban,
  Crown,
  BookOpen,
  LifeBuoy,
  Bot,
  Wallet,
  AlertTriangle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { PageHeader } from '../../shared/components';
import {
  adminDashboardService,
  type AdminDashboardFilter,
  type AdminDashboardStats,
  type DashboardMetricGroup,
  type DashboardRange,
} from '../services/admin-dashboard.service';
import type { RecentUser } from '../types/dashboard.types';
import { RecentUsersCard } from '../components/RecentUsersCard';
import { RecentActivityFeed } from '../components/RecentActivityFeed';
import '../components/dashboard.css';

type ChartMetricKey =
  | 'userRegistrations'
  | 'learningSessions'
  | 'vipSubscriptions'
  | 'packageEnrollments'
  | 'assignmentSubmissions'
  | 'aiRequests'
  | 'confirmedRevenueVnd';

const CHART_METRICS: { key: ChartMetricKey; label: string; color: string; isCurrency?: boolean }[] = [
  { key: 'userRegistrations', label: 'Đăng ký tài khoản', color: '#2563eb' },
  { key: 'learningSessions', label: 'Hoạt động học tập', color: '#059669' },
  { key: 'vipSubscriptions', label: 'Đăng ký VIP', color: '#d97706' },
  { key: 'packageEnrollments', label: 'Đăng ký gói dạy', color: '#7c3aed' },
  { key: 'assignmentSubmissions', label: 'Nộp bài tập', color: '#0891b2' },
  { key: 'aiRequests', label: 'AI Usage', color: '#dc2626' },
  { key: 'confirmedRevenueVnd', label: 'Doanh thu xác nhận', color: '#16a34a', isCurrency: true },
];

const RANGE_OPTIONS: { value: DashboardRange; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: '90d', label: '90 ngày' },
  { value: 'custom', label: 'Tùy chỉnh' },
];

const METRIC_GROUP_OPTIONS: { value: DashboardMetricGroup; label: string }[] = [
  { value: 'all', label: 'Tất cả nhóm chỉ số' },
  { value: 'users', label: 'Người dùng' },
  { value: 'learning', label: 'Hoạt động học tập' },
  { value: 'vip', label: 'Gói VIP' },
  { value: 'teaching', label: 'Gói dạy học' },
  { value: 'classes', label: 'Lớp học & Bài tập' },
  { value: 'ai', label: 'AI Usage' },
  { value: 'support', label: 'Hỗ trợ vận hành' },
  { value: 'revenue', label: 'Giao dịch & Doanh thu' },
];

function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + ' ₫';
}

export const AdminDashboardPage: React.FC = () => {
  const [filter, setFilter] = useState<AdminDashboardFilter>({
    range: '30d',
    role: 'ALL',
    vipPlan: 'ALL',
    status: 'ALL',
    teacherId: '',
    classId: '',
    category: 'all',
  });

  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [recentUsers, setRecentUsers] = useState<RecentUser[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<ChartMetricKey>('userRegistrations');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [statsRes, usersRes] = await Promise.all([
        adminDashboardService.fetchDashboardStats(filter),
        adminDashboardService.fetchRecentUsers(5).catch(() => [] as RecentUser[]),
      ]);
      setStats(statsRes);
      setRecentUsers(usersRes);
    } catch (err) {
      setStats(null);
      setErrorMessage(err instanceof Error ? err.message : 'Không thể kết nối máy chủ thống kê.');
    } finally {
      setIsLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleResetFilters = () => {
    setFilter({
      range: '30d',
      startDate: undefined,
      endDate: undefined,
      role: 'ALL',
      vipPlan: 'ALL',
      status: 'ALL',
      teacherId: '',
      classId: '',
      category: 'all',
    });
  };

  const filteredClassOptions = useMemo(() => {
    if (!stats?.classOptions) return [];
    if (!filter.teacherId) return stats.classOptions;
    return stats.classOptions.filter((c) => c.teacherId === filter.teacherId);
  }, [stats?.classOptions, filter.teacherId]);

  const activeMetricConfig = CHART_METRICS.find((m) => m.key === chartMetric) || CHART_METRICS[0];
  const series = stats?.dailySeries ?? [];
  const hasAnyChartValue = series.some((pt) => Number(pt[chartMetric] || 0) > 0);
  const maxChartVal = Math.max(
    ...series.map((pt) => Number(pt[chartMetric] || 0)),
    activeMetricConfig.isCurrency ? 100000 : 5
  );

  const svgWidth = 720;
  const svgHeight = 230;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const showGroup = (group: DashboardMetricGroup) =>
    !filter.category || filter.category === 'all' || filter.category === group;

  const kpiCards = useMemo(() => {
    if (!stats) return [];
    const items = [
      {
        id: 'students',
        group: 'users' as DashboardMetricGroup,
        title: 'Tổng học viên',
        total: stats.totalStudents.toLocaleString('vi-VN'),
        sub: `${stats.activeStudentsInRange.toLocaleString('vi-VN')} hoạt động trong kỳ · +${stats.newUsersInRange} mới`,
        icon: <Users size={18} />,
      },
      {
        id: 'teachers',
        group: 'users' as DashboardMetricGroup,
        title: 'Tổng giáo viên',
        total: stats.totalTeachers.toLocaleString('vi-VN'),
        sub: `${stats.activeTeachersInRange.toLocaleString('vi-VN')} đang hoạt động · ${stats.totalStaff} nhân sự`,
        icon: <GraduationCap size={18} />,
      },
      {
        id: 'classes',
        group: 'classes' as DashboardMetricGroup,
        title: 'Lớp học đang hoạt động',
        total: stats.activeClassesCount.toLocaleString('vi-VN'),
        sub: `Tổng ${stats.totalClasses ?? 0} lớp · ${stats.totalAssignmentSubmissionsInRange} lượt nộp bài trong kỳ`,
        icon: <FolderKanban size={18} />,
      },
      {
        id: 'vip',
        group: 'vip' as DashboardMetricGroup,
        title: 'Gói VIP đang sử dụng',
        total: stats.activeVipSubscriptions.toLocaleString('vi-VN'),
        sub: `+${stats.newVipSubscriptionsInRange} đăng ký mới trong kỳ`,
        icon: <Crown size={18} />,
      },
      {
        id: 'teaching-packages',
        group: 'teaching' as DashboardMetricGroup,
        title: 'Đăng ký gói dạy học',
        total: stats.totalPackageEnrollments.toLocaleString('vi-VN'),
        sub: `+${stats.newPackageEnrollmentsInRange} lượt đăng ký trong kỳ`,
        icon: <BookOpen size={18} />,
      },
      {
        id: 'support',
        group: 'support' as DashboardMetricGroup,
        title: 'Hỗ trợ chưa xử lý',
        total: (stats.pendingSupportTickets ?? 0).toLocaleString('vi-VN'),
        sub: `${stats.openSupportTickets} mới · ${stats.inProgressSupportTickets} đang xử lý`,
        icon: <LifeBuoy size={18} />,
      },
      {
        id: 'ai',
        group: 'ai' as DashboardMetricGroup,
        title: 'Lượt sử dụng AI (trong kỳ)',
        total: stats.totalAiRequestsInRange.toLocaleString('vi-VN'),
        sub: `${stats.aiSuccessRequestsInRange} thành công · ${stats.aiFailedRequestsInRange} thất bại`,
        icon: <Bot size={18} />,
      },
      {
        id: 'revenue',
        group: 'revenue' as DashboardMetricGroup,
        title: 'Doanh thu đã xác nhận',
        total: formatVnd(stats.confirmedRevenueVndInRange),
        sub: `${stats.confirmedTransactionsInRange} giao dịch xác nhận trong kỳ`,
        icon: <Wallet size={18} />,
      },
    ];
    if (!filter.category || filter.category === 'all') return items;
    return items.filter((item) => item.group === filter.category);
  }, [stats, filter.category]);

  const activities = useMemo(() => {
    if (!stats?.recentActivities) return [];
    return stats.recentActivities.map((a) => ({
      id: a.id,
      actorName: a.actorName,
      actorRole: 'Hệ thống',
      actionText: a.actionText,
      targetName: a.targetName,
      timestamp: a.timestamp ? new Date(a.timestamp).toLocaleString('vi-VN') : a.timeAgo,
      category: (a.category === 'support' ? 'support' : 'system') as 'support' | 'system',
    }));
  }, [stats?.recentActivities]);

  return (
    <div className="admin-dashboard">
      <PageHeader
        title="Dashboard Quản trị"
        subtitle="Trung tâm giám sát người dùng, học tập, gói VIP, gói dạy học, AI và hỗ trợ vận hành."
        actions={
          <button
            type="button"
            className="ds-btn ds-btn-secondary"
            onClick={() => void loadData()}
            disabled={isLoading}
            style={{ gap: '6px' }}
          >
            <RefreshCw size={15} />
            Làm mới
          </button>
        }
      />

      {/* 1. Unified Filter Bar */}
      <section
        aria-label="Bộ lọc thống kê Dashboard"
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-xl)',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            {RANGE_OPTIONS.map((opt) => {
              const active = filter.range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFilter((prev) => ({ ...prev, range: opt.value }))}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '12.5px',
                    fontWeight: active ? 700 : 500,
                    backgroundColor: active ? 'var(--foreground)' : 'var(--bg-subtle, #f8fafc)',
                    color: active ? '#ffffff' : 'var(--foreground)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
            {filter.range === 'custom' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: '6px' }}>
                <input
                  type="date"
                  aria-label="Từ ngày"
                  value={filter.startDate || ''}
                  onChange={(e) => setFilter((prev) => ({ ...prev, startDate: e.target.value }))}
                  className="ds-input"
                  style={{ height: '32px', fontSize: '12.5px' }}
                />
                <span style={{ fontSize: '12px', color: 'var(--muted)' }}>đến</span>
                <input
                  type="date"
                  aria-label="Đến ngày"
                  value={filter.endDate || ''}
                  onChange={(e) => setFilter((prev) => ({ ...prev, endDate: e.target.value }))}
                  className="ds-input"
                  style={{ height: '32px', fontSize: '12.5px' }}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="ds-btn ds-btn-secondary"
            style={{ height: '32px', fontSize: '12px', gap: '5px' }}
          >
            <RotateCcw size={13} />
            Đặt lại bộ lọc
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '8px',
          }}
        >
          <select
            aria-label="Lọc theo nhóm chỉ số"
            value={filter.category || 'all'}
            onChange={(e) => setFilter((prev) => ({ ...prev, category: e.target.value as DashboardMetricGroup }))}
            className="ds-input"
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            {METRIC_GROUP_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>

          <select
            aria-label="Lọc theo vai trò"
            value={filter.role || 'ALL'}
            onChange={(e) => setFilter((prev) => ({ ...prev, role: e.target.value }))}
            className="ds-input"
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            <option value="ALL">Tất cả vai trò</option>
            <option value="STUDENT">Học viên</option>
            <option value="TEACHER">Giáo viên</option>
            <option value="SUPPORT">Nhân viên hỗ trợ</option>
            <option value="CONTENT_MANAGER">Quản lý nội dung</option>
            <option value="ADMIN">Quản trị viên</option>
          </select>

          <select
            aria-label="Lọc theo gói VIP"
            value={filter.vipPlan || 'ALL'}
            onChange={(e) => setFilter((prev) => ({ ...prev, vipPlan: e.target.value }))}
            className="ds-input"
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            <option value="ALL">Tất cả gói VIP</option>
            <option value="FREE">Free</option>
            <option value="BASIC">Basic</option>
            <option value="PREMIUM">Premium</option>
          </select>

          <select
            aria-label="Lọc theo trạng thái"
            value={filter.status || 'ALL'}
            onChange={(e) => setFilter((prev) => ({ ...prev, status: e.target.value }))}
            className="ds-input"
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="LOCKED">Bị khóa</option>
            <option value="PENDING">Chờ duyệt</option>
          </select>

          <select
            aria-label="Lọc theo giáo viên"
            value={filter.teacherId || ''}
            onChange={(e) => setFilter((prev) => ({ ...prev, teacherId: e.target.value, classId: '' }))}
            className="ds-input"
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            <option value="">Tất cả giáo viên</option>
            {(stats?.teacherOptions ?? []).map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <select
            aria-label="Lọc theo lớp học"
            value={filter.classId || ''}
            onChange={(e) => setFilter((prev) => ({ ...prev, classId: e.target.value }))}
            className="ds-input"
            style={{ height: '34px', fontSize: '12.5px' }}
          >
            <option value="">Tất cả lớp học</option>
            {filteredClassOptions.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      </section>

      {/* Error State (Never show 0 when API fails) */}
      {errorMessage && (
        <div
          role="alert"
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            borderRadius: 'var(--radius-xl)',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={20} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '14px' }}>Không thể tải dữ liệu thống kê</div>
              <div style={{ fontSize: '13px' }}>{errorMessage}</div>
            </div>
          </div>
          <button type="button" onClick={() => void loadData()} className="ds-btn ds-btn-secondary">
            Thử lại
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && !stats && (
        <div
          style={{
            padding: '40px',
            textAlign: 'center',
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-xl)',
            color: 'var(--muted)',
            fontSize: '14px',
          }}
        >
          Đang tổng hợp dữ liệu thực tế từ hệ thống...
        </div>
      )}

      {/* Main Content when stats are loaded */}
      {stats && (
        <>
          {/* 2. KPI Overview */}
          <section
            aria-label="Chỉ số tổng quan"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: '14px',
            }}
          >
            {kpiCards.map((card) => (
              <div
                key={card.id}
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-xl)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--muted)' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 600 }}>{card.title}</span>
                  <span>{card.icon}</span>
                </div>
                <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--foreground)', letterSpacing: '-0.02em' }}>
                  {card.total}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{card.sub}</div>
              </div>
            ))}
          </section>

          {/* 3. Main Interactive Chart */}
          <section
            aria-label="Biểu đồ theo thời gian"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-xl)',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--foreground)' }}>
                  Xu hướng theo thời gian ({activeMetricConfig.label})
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: 'var(--muted)' }}>
                  Dữ liệu SQL thực tế theo ngày trong khoảng thời gian đã chọn
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {CHART_METRICS.map((m) => {
                  const active = chartMetric === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setChartMetric(m.key)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 'var(--radius-md)',
                        fontSize: '12px',
                        fontWeight: active ? 700 : 500,
                        backgroundColor: active ? 'var(--foreground)' : 'transparent',
                        color: active ? '#ffffff' : 'var(--muted)',
                        border: '1px solid var(--border)',
                        cursor: 'pointer',
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {series.length === 0 || !hasAnyChartValue ? (
              <div
                style={{
                  padding: '36px 20px',
                  textAlign: 'center',
                  border: '1px dashed var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  color: 'var(--muted)',
                  fontSize: '13px',
                }}
              >
                Chưa có phát sinh dữ liệu cho chỉ số <strong>{activeMetricConfig.label}</strong> trong khoảng thời gian này.
              </div>
            ) : (
              <div style={{ position: 'relative', width: '100%', overflowX: 'auto' }}>
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  style={{ width: '100%', minWidth: '520px', height: 'auto', display: 'block' }}
                >
                  {[0, 1, 2, 3, 4].map((step) => {
                    const y = padTop + (plotH * (4 - step)) / 4;
                    const val = Math.round((maxChartVal * step) / 4);
                    return (
                      <g key={step}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={svgWidth - padRight}
                          y2={y}
                          stroke="var(--border)"
                          strokeDasharray={step === 0 ? undefined : '3 3'}
                        />
                        <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--muted)">
                          {activeMetricConfig.isCurrency ? `${Math.round(val / 1000)}k` : val}
                        </text>
                      </g>
                    );
                  })}

                  {series.map((pt, idx) => {
                    const slotW = plotW / series.length;
                    const barW = Math.min(28, Math.max(6, slotW * 0.6));
                    const val = Number(pt[chartMetric] || 0);
                    const barH = maxChartVal > 0 ? (val / maxChartVal) * plotH : 0;
                    const x = padLeft + idx * slotW + (slotW - barW) / 2;
                    const y = padTop + plotH - barH;
                    const showLabel = series.length <= 14 || idx % Math.ceil(series.length / 10) === 0 || idx === series.length - 1;

                    return (
                      <g
                        key={pt.date}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          x={x}
                          y={Math.max(padTop, y)}
                          width={barW}
                          height={Math.max(val > 0 ? 2 : 0, barH)}
                          rx={3}
                          fill={activeMetricConfig.color}
                          opacity={hoveredIdx === idx ? 1 : 0.82}
                        />
                        {showLabel && (
                          <text
                            x={x + barW / 2}
                            y={svgHeight - 10}
                            textAnchor="middle"
                            fontSize="10"
                            fill="var(--muted)"
                          >
                            {pt.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {hoveredIdx !== null && series[hoveredIdx] && (
                  <div
                    style={{
                      marginTop: '6px',
                      fontSize: '12.5px',
                      color: 'var(--foreground)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <span style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: activeMetricConfig.color, display: 'inline-block' }} />
                    <strong>{series[hoveredIdx].date}:</strong>
                    <span>
                      {activeMetricConfig.isCurrency
                        ? formatVnd(Number(series[hoveredIdx][chartMetric] || 0))
                        : `${Number(series[hoveredIdx][chartMetric] || 0).toLocaleString('vi-VN')}`}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 4. Breakdowns by Data Group */}
          <section
            aria-label="Phân tích theo nhóm dữ liệu"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '14px',
            }}
          >
            {showGroup('vip') && (
              <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xl)', padding: '16px' }}>
                <h3 style={{ margin: '0 0 12px', fontSize: '14.5px', fontWeight: 700 }}>Phân bố gói VIP đang hoạt động</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {stats.vipPlanDistribution.map((item) => (
                    <div key={item.key}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 600 }}>{item.label}</span>
                        <span style={{ color: 'var(--muted)' }}>{item.count} ({item.percentage}%)</span>
                      </div>
                      <div style={{ height: '6px', borderRadius: '999px', backgroundColor: 'var(--border)', overflow: 'hidden' }}>
                        <div style={{ width: `${item.percentage}%`, height: '100%', backgroundColor: '#2563eb' }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {showGroup('support') && (
              <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xl)', padding: '16px' }}>
                <h3 style={{ margin: '0 0 12px', fontSize: '14.5px', fontWeight: 700 }}>Ticket hỗ trợ theo trạng thái</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {stats.supportByStatus.map((item) => (
                    <div key={item.key}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 600 }}>{item.label}</span>
                        <span style={{ color: 'var(--muted)' }}>{item.count} ({item.percentage}%)</span>
                      </div>
                      <div style={{ height: '6px', borderRadius: '999px', backgroundColor: 'var(--border)', overflow: 'hidden' }}>
                        <div style={{ width: `${item.percentage}%`, height: '100%', backgroundColor: '#059669' }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {showGroup('ai') && (
              <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xl)', padding: '16px' }}>
                <h3 style={{ margin: '0 0 12px', fontSize: '14.5px', fontWeight: 700 }}>AI Usage theo tính năng (trong kỳ)</h3>
                {stats.aiByFeature.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>Chưa có lượt gọi AI trong khoảng thời gian này.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {stats.aiByFeature.map((f) => (
                      <div key={f.feature} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{f.feature}</div>
                          <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                            {f.avgLatencyMs}ms · {f.totalTokens.toLocaleString('vi-VN')} tokens
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 700 }}>{f.totalRequests}</div>
                          <div style={{ fontSize: '11.5px', color: f.failedRequests > 0 ? '#dc2626' : 'var(--muted)' }}>
                            {f.successRequests} OK / {f.failedRequests} lỗi
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 5. Recent Activities & Recent Users + 6. Operational Alerts */}
          <div className="dashboard-operations-row">
            <RecentUsersCard users={recentUsers} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
              <section
                aria-label="Cảnh báo vận hành"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-xl)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <h3 style={{ margin: 0, fontSize: '14.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldAlert size={16} />
                  Cảnh báo vận hành
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                  <Link
                    to="/management/admin/support-requests"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--foreground)', textDecoration: 'none', padding: '6px 8px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}
                  >
                    <span>Ticket hỗ trợ chờ xử lý: <strong>{stats.pendingSupportTickets ?? 0}</strong></span>
                    <ArrowRight size={14} />
                  </Link>
                  <Link
                    to="/management/admin/ai-management"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--foreground)', textDecoration: 'none', padding: '6px 8px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}
                  >
                    <span>Lỗi AI 24h gần nhất: <strong>{stats.recentAiFailuresCount}</strong></span>
                    <ArrowRight size={14} />
                  </Link>
                  <div
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--muted)', padding: '6px 8px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}
                  >
                    <span><Clock size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />Video nháp chờ duyệt: <strong>{stats.pendingModerationCount}</strong></span>
                  </div>
                </div>
              </section>
              <RecentActivityFeed activities={activities} />
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AdminDashboardPage;
