import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  RefreshCw,
  RotateCcw,
  ArrowRight,
} from 'lucide-react';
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
import '../components/admin-dashboard.css';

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
  const requestId = useRef(0);
  const customRangeError = useMemo(() => {
    if (filter.range !== 'custom') return null;
    if (!filter.startDate || !filter.endDate) return 'Vui lòng chọn đủ ngày bắt đầu và kết thúc.';
    const days = (Date.parse(filter.endDate) - Date.parse(filter.startDate)) / 86400000;
    if (!Number.isFinite(days) || days < 0 || days > 364) return 'Khoảng thời gian phải từ 1 đến 365 ngày.';
    return null;
  }, [filter.range, filter.startDate, filter.endDate]);

  const loadData = useCallback(async () => {
    const currentRequest = ++requestId.current;
    if (customRangeError) {
      setStats(null); setRecentUsers([]); setIsLoading(false); setErrorMessage(null);
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [statsRes, usersRes] = await Promise.all([
        adminDashboardService.fetchDashboardStats(filter),
        adminDashboardService.fetchRecentUsers(5).catch(() => [] as RecentUser[]),
      ]);
      if (currentRequest !== requestId.current) return;
      setStats(statsRes);
      setRecentUsers(usersRes);
    } catch (err) {
      if (currentRequest !== requestId.current) return;
      setStats(null);
      setErrorMessage(err instanceof Error ? err.message : 'Không thể kết nối máy chủ thống kê.');
    } finally {
      if (currentRequest === requestId.current) setIsLoading(false);
    }
  }, [filter, customRangeError]);

  useEffect(() => {
    void loadData();
    return () => { requestId.current++; };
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
      },
      {
        id: 'teachers',
        group: 'users' as DashboardMetricGroup,
        title: 'Tổng giáo viên',
        total: stats.totalTeachers.toLocaleString('vi-VN'),
        sub: `${stats.activeTeachersInRange.toLocaleString('vi-VN')} đang hoạt động · ${stats.totalStaff} nhân sự`,
      },
      {
        id: 'classes',
        group: 'classes' as DashboardMetricGroup,
        title: 'Lớp học đang hoạt động',
        total: stats.activeClassesCount.toLocaleString('vi-VN'),
        sub: `Tổng ${stats.totalClasses ?? 0} lớp · ${stats.totalAssignmentSubmissionsInRange} lượt nộp bài trong kỳ`,
      },
      {
        id: 'vip',
        group: 'vip' as DashboardMetricGroup,
        title: 'Gói VIP đang sử dụng',
        total: stats.activeVipSubscriptions.toLocaleString('vi-VN'),
        sub: `+${stats.newVipSubscriptionsInRange} đăng ký mới trong kỳ`,
      },
      {
        id: 'teaching-packages',
        group: 'teaching' as DashboardMetricGroup,
        title: 'Đăng ký gói dạy học',
        total: stats.totalPackageEnrollments.toLocaleString('vi-VN'),
        sub: `+${stats.newPackageEnrollmentsInRange} lượt đăng ký trong kỳ`,
      },
      {
        id: 'support',
        group: 'support' as DashboardMetricGroup,
        title: 'Hỗ trợ chưa xử lý',
        total: (stats.pendingSupportTickets ?? 0).toLocaleString('vi-VN'),
        sub: `${stats.openSupportTickets} mới · ${stats.inProgressSupportTickets} đang xử lý`,
      },
      {
        id: 'ai',
        group: 'ai' as DashboardMetricGroup,
        title: 'Lượt sử dụng AI (trong kỳ)',
        total: stats.totalAiRequestsInRange.toLocaleString('vi-VN'),
        sub: `${stats.aiSuccessRequestsInRange} thành công · ${stats.aiFailedRequestsInRange} thất bại`,
      },
      {
        id: 'revenue',
        group: 'revenue' as DashboardMetricGroup,
        title: 'Doanh thu đã xác nhận',
        total: formatVnd(stats.confirmedRevenueVndInRange),
        sub: `${stats.confirmedTransactionsInRange} giao dịch xác nhận trong kỳ`,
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
      <header className="a01-heading">
        <div><p className="a01-eyebrow">BÁO CÁO VẬN HÀNH</p><h1>Tổng quan quản trị</h1></div>
        <button type="button" className="a01-action" onClick={() => void loadData()} disabled={isLoading}><RefreshCw size={16} />Làm mới</button>
      </header>

      <section className="a01-filters" aria-label="Bộ lọc thống kê Dashboard">
        <div className="a01-filter-top">
          <div className="a01-range" role="group" aria-label="Khoảng thời gian">
            {RANGE_OPTIONS.map(option => <button key={option.value} type="button" aria-pressed={filter.range === option.value} className={filter.range === option.value ? 'selected' : ''} onClick={() => setFilter(previous => {
              if (option.value !== 'custom') return { ...previous, range: option.value };
              const today = new Date();
              const start = new Date(today.getTime() - 29 * 86400000);
              return { ...previous, range: option.value, startDate: previous.startDate || start.toISOString().slice(0, 10), endDate: previous.endDate || today.toISOString().slice(0, 10) };
            })}>{option.label}</button>)}
          </div>
          <button type="button" className="a01-reset" onClick={handleResetFilters}><RotateCcw size={15} /> Đặt lại bộ lọc</button>
        </div>
        {filter.range === 'custom' && <div className="a01-dates"><label>Từ ngày<input type="date" value={filter.startDate || ''} onChange={event => setFilter(previous => ({ ...previous, startDate: event.target.value }))} /></label><label>Đến ngày<input type="date" value={filter.endDate || ''} onChange={event => setFilter(previous => ({ ...previous, endDate: event.target.value }))} /></label></div>}
        {customRangeError && <p role="alert">{customRangeError}</p>}
        <div className="a01-selects">
          <label>Nhóm chỉ số<select value={filter.category || 'all'} onChange={event => setFilter(previous => ({ ...previous, category: event.target.value as DashboardMetricGroup }))}>{METRIC_GROUP_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label>Vai trò<select value={filter.role || 'ALL'} onChange={event => setFilter(previous => ({ ...previous, role: event.target.value }))}><option value="ALL">Tất cả vai trò</option><option value="STUDENT">Học viên</option><option value="TEACHER">Giáo viên</option><option value="SUPPORT">Nhân viên hỗ trợ</option><option value="CONTENT_MANAGER">Quản lý nội dung</option><option value="ADMIN">Quản trị viên</option></select></label>
          <label>Gói VIP<select value={filter.vipPlan || 'ALL'} onChange={event => setFilter(previous => ({ ...previous, vipPlan: event.target.value }))}><option value="ALL">Tất cả gói VIP</option><option value="FREE">Free</option><option value="BASIC">Basic</option><option value="PREMIUM">Premium</option></select></label>
          <label>Trạng thái<select value={filter.status || 'ALL'} onChange={event => setFilter(previous => ({ ...previous, status: event.target.value }))}><option value="ALL">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="LOCKED">Bị khóa</option><option value="PENDING">Chờ duyệt</option></select></label>
          <label>Giáo viên<select value={filter.teacherId || ''} onChange={event => setFilter(previous => ({ ...previous, teacherId: event.target.value, classId: '' }))}><option value="">Tất cả giáo viên</option>{(stats?.teacherOptions ?? []).map(teacher => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></label>
          <label>Lớp học<select value={filter.classId || ''} onChange={event => setFilter(previous => ({ ...previous, classId: event.target.value }))}><option value="">Tất cả lớp học</option>{filteredClassOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        </div>
      </section>

      {errorMessage && <div className="a01-error" role="alert"><AlertTriangle size={20} /><span><strong>Không thể tải dữ liệu thống kê</strong><br />{errorMessage}</span><button type="button" onClick={() => void loadData()}>Thử lại</button></div>}
      {isLoading && !stats && <div className="a01-loading" role="status">Đang tổng hợp dữ liệu từ hệ thống…</div>}

      {stats && <>
        {kpiCards.length > 0 && <section className={`a01-overview ${!showGroup('revenue') ? 'a01-overview--metrics-only' : ''}`} aria-label="Chỉ số tổng quan">
          {showGroup('revenue') && <div className="a01-lead-metric"><span>Doanh thu đã xác nhận</span><strong>{formatVnd(stats.confirmedRevenueVndInRange)}</strong><small>{stats.confirmedTransactionsInRange.toLocaleString('vi-VN')} giao dịch trong kỳ</small></div>}
          {kpiCards.some(card => card.id !== 'revenue') && <div className="a01-metric-list">{kpiCards.filter(card => card.id !== 'revenue').map(card => <div className="a01-metric" key={card.id}><span>{card.title}</span><strong>{card.total}</strong><small>{card.sub}</small></div>)}</div>}
        </section>}

        <div className="a01-analysis">
          <section className="a01-panel a01-chart" aria-label="Biểu đồ theo thời gian">
            <div className="a01-panel-head"><div><p className="a01-eyebrow">XU HƯỚNG</p><h2>{activeMetricConfig.label}</h2></div><label className="a01-chart-picker">Chỉ số<select value={chartMetric} onChange={event => setChartMetric(event.target.value as ChartMetricKey)}>{CHART_METRICS.map(metric => <option key={metric.key} value={metric.key}>{metric.label}</option>)}</select></label></div>
            {series.length === 0 || !hasAnyChartValue ? <p className="a01-empty">Chưa có dữ liệu cho chỉ số này trong khoảng thời gian đã chọn.</p> : <>
              <div className="a01-chart-scroll"><svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} role="img" aria-label={`Biểu đồ ${activeMetricConfig.label} theo ngày`}>
                {[0,1,2,3,4].map(step => { const y = padTop + plotH * (4-step)/4; const value = Math.round(maxChartVal*step/4); return <g key={step}><line x1={padLeft} y1={y} x2={svgWidth-padRight} y2={y} stroke="#e8e2e4" /><text x={padLeft-8} y={y+4} textAnchor="end" fontSize="10" fill="#71666a">{activeMetricConfig.isCurrency ? `${Math.round(value/1000)}k` : value}</text></g>; })}
                {series.map((point,index) => { const slot = plotW/series.length; const width = Math.min(28,Math.max(6,slot*.6)); const value = Number(point[chartMetric] || 0); const height = maxChartVal > 0 ? value/maxChartVal*plotH : 0; const x = padLeft+index*slot+(slot-width)/2; const show = series.length <= 14 || index % Math.ceil(series.length/10) === 0 || index === series.length-1; return <g key={point.date} onMouseEnter={() => setHoveredIdx(index)} onMouseLeave={() => setHoveredIdx(null)}><rect x={x} y={padTop+plotH-height} width={width} height={Math.max(value>0?2:0,height)} rx={2} fill={hoveredIdx===index?'#641c2b':'#a86c7c'}><title>{point.date}: {activeMetricConfig.isCurrency ? formatVnd(value) : value.toLocaleString('vi-VN')}</title></rect>{show && <text x={x+width/2} y={svgHeight-10} textAnchor="middle" fontSize="10" fill="#71666a">{point.label}</text>}</g>; })}
              </svg></div>
              <div className="a01-chart-detail" aria-live="polite">{hoveredIdx !== null && series[hoveredIdx] ? `${series[hoveredIdx].date} · ${activeMetricConfig.isCurrency ? formatVnd(Number(series[hoveredIdx][chartMetric] || 0)) : Number(series[hoveredIdx][chartMetric] || 0).toLocaleString('vi-VN')}` : 'Rê chuột lên cột để xem giá trị từng ngày'}</div>
            </>}
          </section>
          <section className="a01-panel a01-attention" aria-label="Cảnh báo vận hành"><div className="a01-panel-head"><div><p className="a01-eyebrow">CẦN THEO DÕI</p><h2>Vận hành</h2></div></div><Link to="/management/admin/support-requests" className="a01-attention-row"><span>Ticket chờ xử lý</span><strong>{stats.pendingSupportTickets ?? 0}</strong><ArrowRight size={16} /></Link><Link to="/management/admin/ai-management" className="a01-attention-row"><span>Lỗi AI trong 24 giờ</span><strong>{stats.recentAiFailuresCount}</strong><ArrowRight size={16} /></Link><div className="a01-attention-row"><span>Video nháp chờ duyệt</span><strong>{stats.pendingModerationCount}</strong></div></section>
        </div>

        {(showGroup('vip') || showGroup('support') || showGroup('ai')) && <section className="a01-breakdowns" aria-label="Phân tích theo nhóm dữ liệu">
          {showGroup('vip') && <div className="a01-panel"><h2>Gói VIP đang hoạt động</h2>{stats.vipPlanDistribution.length === 0 ? <p className="a01-empty">Chưa có đăng ký VIP.</p> : stats.vipPlanDistribution.map(item => <div className="a01-progress" key={item.key}><div><span>{item.label}</span><strong>{item.count.toLocaleString('vi-VN')} · {item.percentage}%</strong></div><div className="a01-track"><span style={{width:`${item.percentage}%`}} /></div></div>)}</div>}
          {showGroup('support') && <div className="a01-panel"><h2>Ticket theo trạng thái</h2>{stats.supportByStatus.length === 0 ? <p className="a01-empty">Chưa có ticket hỗ trợ.</p> : stats.supportByStatus.map(item => <div className="a01-progress" key={item.key}><div><span>{item.label}</span><strong>{item.count.toLocaleString('vi-VN')} · {item.percentage}%</strong></div><div className="a01-track"><span style={{width:`${item.percentage}%`}} /></div></div>)}</div>}
          {showGroup('ai') && <div className="a01-panel"><h2>AI theo tính năng</h2>{stats.aiByFeature.length === 0 ? <p className="a01-empty">Chưa có lượt gọi AI trong kỳ.</p> : stats.aiByFeature.map(item => <div className="a01-ai-row" key={item.feature}><div><strong>{item.feature}</strong><small>{item.avgLatencyMs}ms · {item.totalTokens.toLocaleString('vi-VN')} tokens</small></div><div><strong>{item.totalRequests.toLocaleString('vi-VN')}</strong><small>{item.successRequests} thành công · {item.failedRequests} lỗi</small></div></div>)}</div>}
        </section>}
        <div className="a01-recent"><RecentUsersCard users={recentUsers} /><RecentActivityFeed activities={activities} /></div>
      </>}
    </div>
  );
};

export default AdminDashboardPage;
