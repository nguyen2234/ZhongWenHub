import React, { useState, useEffect, useCallback } from 'react';
import {
  LifeBuoy,
  Search,
  Clock,
  AlertTriangle,
  Eye,
  CheckCircle,
  Inbox,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader, Pagination } from '../../shared/components';
import { supportTicketService } from '../services/support-ticket.service';
import type {
  SupportTicket,
  TicketStatus,
  TicketPriority,
  TicketCategory,
  SupportMetrics,
} from '../types/support-ticket.types';
import { TicketDetailDrawer } from '../components/TicketDetailDrawer';

const EMPTY_METRICS: SupportMetrics = {
  total: 0,
  newCount: 0,
  inProgress: 0,
  resolved: 0,
  urgent: 0,
  slaOverdue: 0,
  unassignedCount: 0,
  escalatedCount: 0,
  dueSoonCount: 0,
  avgFirstResponseHours: 0,
  avgResolutionHours: 0,
  reopenRatePercent: 0,
  satisfactionRatePercent: 0,
};

export interface SupportDashboardPageProps {
  mode?: 'dashboard' | 'all' | 'mine' | 'escalations';
}

export const SupportDashboardPage: React.FC<SupportDashboardPageProps> = ({ mode = 'dashboard' }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as (TicketStatus | 'ALL' | 'UNASSIGNED' | 'OVERDUE') | null;
  const resolvedInitialTab: TicketStatus | 'ALL' | 'UNASSIGNED' | 'OVERDUE' =
    mode === 'escalations' ? 'ESCALATED' : (mode === 'all' && tabParam ? tabParam : 'ALL');
  const [activeTab, setActiveTab] = useState<TicketStatus | 'ALL' | 'UNASSIGNED' | 'OVERDUE'>(resolvedInitialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPriority, setSelectedPriority] = useState<TicketPriority | 'ALL'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<TicketCategory | 'ALL'>('ALL');
  const [selectedRole, setSelectedRole] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notification, setNotification] = useState<string | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [metrics, setMetrics] = useState<SupportMetrics>(EMPTY_METRICS);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [prevMode, setPrevMode] = useState(mode);

  if (mode !== prevMode) {
    setPrevMode(mode);
    setPage(1);
    setActiveTab(mode === 'escalations' ? 'ESCALATED' : (mode === 'all' && tabParam ? tabParam : 'ALL'));
  }

  const loadSupportData = useCallback(async () => {
    setLoadError(null);
    try {
      const [paged, metricsData] = await Promise.all([
        supportTicketService.queryTicketsAsync({
          status: activeTab === 'UNASSIGNED' || activeTab === 'OVERDUE' ? 'ALL' : activeTab,
          unassignedOnly: activeTab === 'UNASSIGNED',
          overdueOnly: activeTab === 'OVERDUE',
          assignedToMe: mode === 'mine',
          escalatedOnly: mode === 'escalations' || activeTab === 'ESCALATED',
          priority: selectedPriority,
          category: selectedCategory,
          requesterRole: selectedRole,
          search: searchQuery,
          sortBy,
          sortDir: sortBy === 'slaDeadline' ? 'asc' : 'desc',
          page,
          pageSize,
        }),
        supportTicketService.getMetricsAsync(),
      ]);
      setTickets(paged.items);
      setTotalCount(paged.totalCount);
      setMetrics(metricsData);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải danh sách yêu cầu hỗ trợ.');
      setTickets([]);
    }
  }, [activeTab, mode, selectedPriority, selectedCategory, selectedRole, searchQuery, sortBy, page, pageSize]);

  useEffect(() => {
    void refreshKey;
    const timer = window.setTimeout(() => {
      void loadSupportData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadSupportData, refreshKey]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const handleUpdateStatus = async (id: string, newStatus: TicketStatus, note?: string) => {
    try {
      const updated = await supportTicketService.updateTicketStatusAsync(id, newStatus, 'Support Staff', note);
      setSelectedTicket(updated);
      setRefreshKey((k) => k + 1);
      setNotification(`Đã cập nhật vé [${updated.ticketCode || id}] sang trạng thái: ${newStatus}`);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể cập nhật trạng thái.');
    }
  };

  const handleClaim = async (id: string) => {
    try {
      const updated = await supportTicketService.claimTicketAsync(id);
      setSelectedTicket(updated);
      setRefreshKey((k) => k + 1);
      setNotification(`Đã tiếp nhận vé [${updated.ticketCode || id}].`);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tiếp nhận yêu cầu.');
    }
  };

  const handleAddNote = async (id: string, content: string, isInternal: boolean) => {
    try {
      const updated = await supportTicketService.addNoteAsync(id, content, 'Support Staff', isInternal);
      setSelectedTicket(updated);
      setRefreshKey((k) => k + 1);
      setNotification(`Đã lưu ${isInternal ? 'ghi chú nội bộ' : 'phản hồi tới người gửi'}.`);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể lưu ghi chú.');
      throw err;
    }
  };

  const handleEscalate = async (ticketId: string, payload: { targetRole: string; reason: string; contentIssueId?: string }) => {
    try {
      const updated = await supportTicketService.escalateTicketAsync(ticketId, payload);
      setSelectedTicket(updated);
      setRefreshKey((k) => k + 1);
      setNotification(`Đã chuyển cấp yêu cầu [${updated.ticketCode}] lên ${payload.targetRole}.`);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể chuyển cấp yêu cầu.');
    }
  };

  const pageTitle =
    mode === 'mine'
      ? 'Yêu cầu của tôi'
      : mode === 'escalations'
        ? 'Yêu cầu chuyển cấp'
        : mode === 'all'
          ? 'Tất cả yêu cầu hỗ trợ'
          : 'Dashboard Hỗ trợ';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <PageHeader
        title={pageTitle}
        subtitle="Tiếp nhận, xử lý SLA, trao đổi khách hàng và chuyển cấp liên bộ phận"
      />

      {notification && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#ecfdf5', color: '#065f46', fontSize: '13px', fontWeight: 600 }}>
          {notification}
        </div>
      )}

      {loadError && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>
          {loadError}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
        {[
          { label: 'Yêu cầu mới', value: metrics.newCount, icon: Inbox, color: '#2563eb', tab: 'NEW' as const },
          { label: 'Chưa phân công', value: metrics.unassignedCount, icon: UserCheck, color: '#0284c7', tab: 'UNASSIGNED' as const },
          { label: 'Đang xử lý', value: metrics.inProgress, icon: LifeBuoy, color: '#d97706', tab: 'IN_PROGRESS' as const },
          { label: 'Quá hạn SLA', value: metrics.slaOverdue, icon: AlertTriangle, color: '#dc2626', tab: 'OVERDUE' as const },
          { label: 'Đã chuyển cấp', value: metrics.escalatedCount, icon: ShieldAlert, color: '#7c3aed', tab: 'ESCALATED' as const },
          { label: 'Đã giải quyết', value: metrics.resolved, icon: CheckCircle, color: '#059669', tab: 'RESOLVED' as const },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => {
                setActiveTab(card.tab);
                setPage(1);
                if (mode === 'dashboard') {
                  navigate(`/management/support/tickets?tab=${card.tab}`);
                }
              }}
              style={{
                textAlign: 'left',
                padding: '14px',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                <span>{card.label}</span>
                <Icon size={16} color={card.color} />
              </div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a' }}>{card.value}</div>
            </button>
          );
        })}
      </div>

      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {(
            [
              { id: 'ALL', label: 'Tất cả' },
              { id: 'UNASSIGNED', label: 'Chưa phân công' },
              { id: 'NEW', label: 'Mới' },
              { id: 'IN_PROGRESS', label: 'Đang xử lý' },
              { id: 'WAITING_STUDENT', label: 'Chờ phản hồi' },
              { id: 'ESCALATED', label: 'Chuyển cấp' },
              { id: 'RESOLVED', label: 'Đã giải quyết' },
              { id: 'CLOSED', label: 'Đã đóng' },
              { id: 'REOPENED', label: 'Mở lại' },
              { id: 'OVERDUE', label: 'Quá hạn SLA' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id);
                setPage(1);
              }}
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: 600,
                border: '1px solid',
                borderColor: activeTab === t.id ? '#0284c7' : '#e2e8f0',
                backgroundColor: activeTab === t.id ? '#f0f9ff' : '#ffffff',
                color: activeTab === t.id ? '#0369a1' : '#475569',
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã ticket, tiêu đề, người gửi..."
              style={{ width: '100%', padding: '8px 12px 8px 32px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            />
          </div>

          <select
            value={selectedPriority}
            onChange={(e) => {
              setSelectedPriority(e.target.value as TicketPriority | 'ALL');
              setPage(1);
            }}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
          >
            <option value="ALL">Mọi mức ưu tiên</option>
            <option value="URGENT">Khẩn cấp (URGENT)</option>
            <option value="HIGH">Cao (HIGH)</option>
            <option value="MEDIUM">Bình thường (MEDIUM/NORMAL)</option>
            <option value="LOW">Thấp (LOW)</option>
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value as TicketCategory | 'ALL');
              setPage(1);
            }}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
          >
            <option value="ALL">Mọi danh mục</option>
            <option value="ACCOUNT">Tài khoản</option>
            <option value="HSK_CURRICULUM">Giáo trình HSK</option>
            <option value="HOMEWORK">Bài tập</option>
            <option value="CLASSES">Lớp học</option>
            <option value="AI">AI</option>
            <option value="BILLING">Gói dịch vụ</option>
            <option value="TECHNICAL">Lỗi kỹ thuật</option>
            <option value="CONTENT">Học liệu</option>
            <option value="OTHER">Khác</option>
          </select>

          <select
            value={selectedRole}
            onChange={(e) => {
              setSelectedRole(e.target.value);
              setPage(1);
            }}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
          >
            <option value="ALL">Mọi vai trò gửi</option>
            <option value="STUDENT">Học viên</option>
            <option value="TEACHER">Giáo viên</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
          >
            <option value="createdAt">Mới nhất</option>
            <option value="slaDeadline">Sắp hết hạn SLA</option>
            <option value="updatedAt">Cập nhật gần nhất</option>
          </select>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                <th style={{ padding: '10px 8px' }}>Mã & Tiêu đề</th>
                <th style={{ padding: '10px 8px' }}>Người gửi</th>
                <th style={{ padding: '10px 8px' }}>Danh mục</th>
                <th style={{ padding: '10px 8px' }}>Ưu tiên</th>
                <th style={{ padding: '10px 8px' }}>Trạng thái</th>
                <th style={{ padding: '10px 8px' }}>Phụ trách</th>
                <th style={{ padding: '10px 8px' }}>SLA</th>
                <th style={{ padding: '10px 8px' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                    Không có yêu cầu hỗ trợ nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 8px' }}>
                      <div style={{ fontWeight: 700, color: '#0284c7', fontSize: '12px' }}>{t.ticketCode || t.id}</div>
                      <div style={{ fontWeight: 600 }}>{t.subject}</div>
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <div>{t.studentName}</div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>{t.requesterRole || 'STUDENT'}</div>
                    </td>
                    <td style={{ padding: '10px 8px' }}>{t.category}</td>
                    <td style={{ padding: '10px 8px' }}>{t.priority}</td>
                    <td style={{ padding: '10px 8px' }}>
                      <span style={{ padding: '3px 8px', borderRadius: '999px', backgroundColor: '#f1f5f9', fontSize: '11px', fontWeight: 700 }}>
                        {t.status}
                      </span>
                    </td>
                    <td style={{ padding: '10px 8px' }}>{t.assigneeName}</td>
                    <td style={{ padding: '10px 8px', color: t.isOverdue ? '#dc2626' : t.isDueSoon ? '#d97706' : '#475569' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
                        <Clock size={12} />
                        {t.isOverdue ? 'Quá hạn' : t.isDueSoon ? 'Sắp quá hạn' : new Date(t.slaDeadline).toLocaleDateString('vi-VN')}
                      </span>
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(t)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          cursor: 'pointer',
                        }}
                      >
                        <Eye size={13} /> Chi tiết
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={totalCount}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setPage(1);
          }}
        />
      </div>

      <TicketDetailDrawer
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
        onUpdateStatus={handleUpdateStatus}
        onClaim={handleClaim}
        onAddNote={handleAddNote}
        onEscalate={handleEscalate}
        onTicketUpdated={(updated) => {
          setSelectedTicket(updated);
          setRefreshKey((k) => k + 1);
        }}
      />
    </div>
  );
};
