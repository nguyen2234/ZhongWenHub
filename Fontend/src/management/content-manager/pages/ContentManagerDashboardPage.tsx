import React, { useState, useMemo, useEffect } from 'react';
import {
  Activity, AlertCircle, AlertTriangle, ArrowRight, BookOpen, CheckCircle2,
  Clock3, FileCheck2, Plus, RefreshCw, ShieldCheck, Sparkles, TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { contentModerationService } from '../services/content-moderation.service';
import { contentIssuesService } from '../services/content-issues.service';
import { contentAuditService } from '../services/content-audit.service';
import { ModerationBadge } from '../components/ModerationBadge';
import { IssueStatusBadge } from '../components/IssueStatusBadge';
import { ContentPreviewDrawer } from '../components/ContentPreviewDrawer';
import { IssueDetailDrawer } from '../components/IssueDetailDrawer';
import { SelfPublishModal } from '../components/SelfPublishModal';
import type { ModerationItem, ContentIssue } from '../types/content-manager.types';
import '../components/content-manager.css';

export const ContentManagerDashboardPage: React.FC = () => {
  const [refreshKey, setRefreshKey] = useState(0);
  const [dataTick, setDataTick] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [selectedModItem, setSelectedModItem] = useState<ModerationItem | null>(null);
  const [selectedIssue, setSelectedIssue] = useState<ContentIssue | null>(null);
  const [isSelfPublishOpen, setIsSelfPublishOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(false);
    void Promise.all([
      contentAuditService.fetchAuditData(),
      contentModerationService.fetchModerationItems(),
      contentIssuesService.fetchIssues(),
    ]).then(() => {
      if (active) setDataTick((tick) => tick + 1);
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => { active = false; };
  }, [refreshKey]);

  const metrics = useMemo(() => contentAuditService.getQualityMetrics(), [refreshKey, dataTick]);
  const pendingModerationItems = useMemo(
    () => contentModerationService.getModerationItems({ status: 'PENDING_REVIEW' }).slice(0, 5),
    [refreshKey, dataTick],
  );
  const urgentIssues = useMemo(
    () => contentIssuesService.getIssues().filter((issue) => issue.status !== 'CLOSED').slice(0, 5),
    [refreshKey, dataTick],
  );

  const refresh = () => { setSuccessMessage(''); setRefreshKey((key) => key + 1); };
  const announceSuccess = (message: string) => {
    setSuccessMessage(message);
    window.setTimeout(() => setSuccessMessage(''), 4500);
    refresh();
  };
  const handleApprovePublish = async (item: ModerationItem, notes: string) => {
    await contentModerationService.approveAndPublish(item.id, notes);
    setSelectedModItem(null);
    announceSuccess('Học liệu đã được duyệt và xuất bản.');
  };
  const handleReject = async (item: ModerationItem, reason: string) => {
    await contentModerationService.rejectItem(item.id, reason);
    setSelectedModItem(null);
    announceSuccess('Đã gửi phản hồi và chuyển học liệu về bản nháp.');
  };
  const handleUnpublish = async (item: ModerationItem, reason: string) => {
    await contentModerationService.unpublishToDraft(item.id, reason);
    setSelectedModItem(null);
    announceSuccess('Học liệu đã được gỡ khỏi phát hành.');
  };
  const handleResolveIssue = async (issueId: string, notes: string, feedback: string) => {
    await contentIssuesService.resolveIssue(issueId, notes, feedback);
    setSelectedIssue(null);
    announceSuccess('Báo cáo đã được đánh dấu hoàn tất.');
  };
  const handleAssignIssue = async (issueId: string) => {
    const updated = await contentIssuesService.assignToContentManager(issueId);
    setRefreshKey((key) => key + 1);
    setSuccessMessage('Báo cáo đã được giao cho bạn.');
    if (selectedIssue) setSelectedIssue(updated);
  };

  const stats = [
    { label: 'Tổng học liệu', value: metrics.totalItems, note: 'Trong kho nội dung', icon: BookOpen, tone: 'wine' },
    { label: 'Chờ kiểm duyệt', value: metrics.pendingReviewCount, note: 'Giáo viên gửi lên', icon: Clock3, tone: 'amber' },
    { label: 'Đang phát hành', value: metrics.publishedCount, note: 'Sẵn sàng cho học viên', icon: FileCheck2, tone: 'green' },
    { label: 'Báo cáo mới', value: metrics.newIssuesCount, note: 'Được Support chuyển tiếp', icon: AlertTriangle, tone: 'blue' },
    { label: 'Đang xử lý', value: metrics.inProgressIssuesCount, note: 'Trong quy trình khắc phục', icon: Activity, tone: 'amber' },
    { label: 'Quá hạn SLA', value: metrics.overdueIssuesCount, note: 'Cần ưu tiên phản hồi', icon: AlertCircle, tone: 'rose' },
  ];

  return (
    <main className="cm-container">
      <header className="cm-hero">
        <div className="cm-hero-copy">
          <div className="cm-eyebrow"><span className="cm-eyebrow-mark"><Sparkles size={13} /></span> CONTENT OPERATIONS <span className="cm-eyebrow-divider" /> WORKSPACE</div>
          <h1 className="cm-page-title">Không gian học liệu</h1>
          <p className="cm-page-subtitle">Theo dõi chất lượng kho HSK, kiểm duyệt nội dung và phản hồi các vấn đề từ học viên.</p>
        </div>
        <div className="cm-hero-actions">
          <button type="button" className="cm-btn cm-btn-outline" onClick={refresh} disabled={isLoading}>
            <RefreshCw size={15} className={isLoading ? 'cm-spin' : ''} /> Làm mới dữ liệu
          </button>
          <button type="button" className="cm-btn cm-btn-primary" onClick={() => setIsSelfPublishOpen(true)}>
            <Plus size={16} /> Tạo học liệu
          </button>
        </div>
        <div className="cm-hero-seal" aria-hidden="true"><BookOpen size={27} /><span>中文</span></div>
      </header>

      <div className="cm-status-line" aria-live="polite">
        <span className={`cm-status-dot ${isLoading ? 'is-loading' : loadError ? 'is-error' : 'is-ready'}`} />
        <span>{isLoading ? 'Đang đồng bộ dữ liệu nội dung…' : loadError ? 'Không thể tải đầy đủ dữ liệu' : 'Dữ liệu vận hành đã được cập nhật'}</span>
        {!isLoading && !loadError && <span className="cm-status-time">Tổng quan kho nội dung · HSK 1–6</span>}
      </div>

      {successMessage && <div className="cm-feedback cm-feedback-success" role="status"><CheckCircle2 size={17} />{successMessage}</div>}
      {loadError && <div className="cm-feedback cm-feedback-error" role="alert"><AlertCircle size={17} /><span>Một số nguồn dữ liệu chưa phản hồi. Các số liệu đang hiển thị có thể chưa đầy đủ.</span><button type="button" onClick={refresh}>Thử tải lại</button></div>}

      <section className="cm-metrics-grid" aria-label="Chỉ số vận hành">
        {stats.map(({ label, value, note, icon: Icon, tone }) => (
          <article className={`cm-metric-card tone-${tone}`} key={label}>
            <div className="cm-metric-top"><span>{label}</span><span className="cm-metric-icon"><Icon size={17} /></span></div>
            <strong className="cm-metric-value">{isLoading ? <i className="cm-skeleton cm-skeleton-value" /> : value.toLocaleString('vi-VN')}</strong>
            <span className="cm-metric-meta">{note}</span>
          </article>
        ))}
      </section>

      <section className="cm-priority-banner">
        <div className="cm-priority-symbol"><ShieldCheck size={21} /></div>
        <div className="cm-priority-copy"><span className="cm-section-kicker">TRỌNG TÂM HÔM NAY</span><strong>Giữ nhịp chất lượng nội dung</strong><span>{metrics.pendingReviewCount} học liệu chờ duyệt <i /> {metrics.overdueIssuesCount} báo cáo đã quá hạn SLA</span></div>
        <div className="cm-priority-actions"><Link to="/management/content-manager/moderation" className="cm-btn cm-btn-outline">Mở hàng chờ <ArrowRight size={15} /></Link><Link to="/management/content-manager/issues" className="cm-text-link">Xử lý báo cáo <ArrowRight size={14} /></Link></div>
      </section>

      <section className="cm-workspace-grid" aria-label="Công việc cần theo dõi">
        <article className="cm-card cm-queue-card">
          <div className="cm-card-header"><div><span className="cm-section-kicker">BIÊN TẬP & KIỂM DUYỆT</span><h2 className="cm-card-title">Hàng chờ học liệu</h2><p className="cm-card-description">Thẩm định nội dung trước khi đưa đến người học.</p></div><Link to="/management/content-manager/moderation" className="cm-view-all">Tất cả <ArrowRight size={15} /></Link></div>
          <div className="cm-item-list">
            {isLoading ? <LoadingRows /> : pendingModerationItems.length === 0 ? <EmptyState title="Hàng chờ đã thông thoáng" description="Không có học liệu nào cần kiểm duyệt lúc này." /> : pendingModerationItems.map((item) => (
              <div className="cm-moderation-row" key={item.id}>
                <div className="cm-row-monogram">{item.contentType === 'CURRICULUM_LESSON' ? '课' : item.contentType === 'GRAMMAR_POINT' ? '语' : '词'}</div>
                <div className="cm-row-main"><div className="cm-row-title-line"><strong>{item.title}</strong><span className="cm-hsk-chip">HSK {item.hskLevel}</span></div><span className="cm-row-detail">{item.authorName} <i /> {item.contentType.replaceAll('_', ' ').toLowerCase()} <i /> v{item.version}</span><span className="cm-row-summary">{item.changesSummary}</span></div>
                <div className="cm-row-side"><ModerationBadge status={item.status} /><button type="button" className="cm-icon-action" aria-label={`Xem và duyệt ${item.title}`} onClick={() => setSelectedModItem(item)}><ArrowRight size={16} /></button></div>
              </div>
            ))}
          </div>
          <Link to="/management/content-manager/moderation" className="cm-mobile-footer-link">Mở toàn bộ hàng chờ <ArrowRight size={15} /></Link>
        </article>

        <article className="cm-card cm-issues-card">
          <div className="cm-card-header"><div><span className="cm-section-kicker">PHẢN HỒI HỌC VIÊN</span><h2 className="cm-card-title">Báo cáo nội dung</h2><p className="cm-card-description">Các vấn đề Support chuyển đến nhóm biên tập.</p></div><Link to="/management/content-manager/issues" className="cm-view-all">Tất cả <ArrowRight size={15} /></Link></div>
          <div className="cm-item-list cm-issue-list">
            {isLoading ? <LoadingRows /> : urgentIssues.length === 0 ? <EmptyState title="Chưa có báo cáo cần xử lý" description="Các phản ánh mới sẽ xuất hiện tại đây." /> : urgentIssues.map((issue) => (
              <button type="button" className="cm-issue-row" key={issue.id} onClick={() => setSelectedIssue(issue)}>
                <span className={`cm-priority-rail priority-${issue.priority.toLowerCase()}`} />
                <span className="cm-issue-content"><span className="cm-issue-top"><strong>{issue.id}</strong><IssueStatusBadge status={issue.status} /><span className={`cm-priority-label priority-${issue.priority.toLowerCase()}`}>{issue.priority}</span></span><strong className="cm-issue-title">{issue.title}</strong><span className="cm-issue-subtitle">{issue.targetContentTitle} <i /> {issue.reportedBy}</span></span>
                <ArrowRight className="cm-issue-arrow" size={16} />
              </button>
            ))}
          </div>
          <Link to="/management/content-manager/issues" className="cm-mobile-footer-link">Mở danh sách báo cáo <ArrowRight size={15} /></Link>
        </article>
      </section>

      <section className="cm-quality-panel">
        <div className="cm-quality-heading"><div><span className="cm-section-kicker">NỀN TẢNG HỌC THUẬT</span><h2 className="cm-card-title">Độ phủ chuẩn hóa theo cấp độ</h2><p className="cm-card-description">Phân bố nội dung và tỷ lệ đã qua kiểm định trong kho HSK.</p></div><div className="cm-quality-summary"><span><TrendingUp size={16} /> {metrics.accuracyRate}% <small>độ chuẩn xác</small></span><span className="cm-summary-divider" /><span>{metrics.avgResolutionHours}h <small>MTTR báo cáo</small></span></div></div>
        <div className="cm-hsk-grid">{metrics.hskDistribution.map((hsk) => <div className="cm-hsk-card" key={hsk.level}><div className="cm-hsk-top"><strong>HSK <b>0{hsk.level}</b></strong><span>{hsk.verifiedPercent}%</span></div><div className="cm-hsk-count">{isLoading ? <i className="cm-skeleton cm-skeleton-value" /> : hsk.count.toLocaleString('vi-VN')} <small>mục nội dung</small></div><div className="cm-progress-track"><span style={{ width: `${Math.max(0, Math.min(100, hsk.verifiedPercent))}%` }} /></div><span className="cm-hsk-caption">Đã kiểm định</span></div>)}</div>
      </section>

      <ContentPreviewDrawer item={selectedModItem} onClose={() => setSelectedModItem(null)} onApprovePublish={handleApprovePublish} onReject={handleReject} onUnpublish={handleUnpublish} />
      <IssueDetailDrawer issue={selectedIssue} onClose={() => setSelectedIssue(null)} onAssignToMe={handleAssignIssue} onResolve={handleResolveIssue}
        onReopen={async (issueId, reason) => { await contentIssuesService.reopenIssue(issueId, reason); setSelectedIssue(null); announceSuccess('Báo cáo đã được mở lại.'); }}
        onCloseIssue={async (issueId) => { await contentIssuesService.closeIssue(issueId); setSelectedIssue(null); announceSuccess('Báo cáo đã được đóng.'); }} />
      <SelfPublishModal isOpen={isSelfPublishOpen} onClose={() => setIsSelfPublishOpen(false)} onPublish={async (payload) => { await contentModerationService.selfPublish(payload); setIsSelfPublishOpen(false); announceSuccess('Học liệu đã được tạo và xuất bản.'); }} />
    </main>
  );
};

const LoadingRows: React.FC = () => <div className="cm-loading-state" aria-label="Đang tải"><i className="cm-skeleton" /><i className="cm-skeleton" /><i className="cm-skeleton" /></div>;
const EmptyState: React.FC<{ title: string; description: string }> = ({ title, description }) => <div className="cm-empty-state"><span><CheckCircle2 size={19} /></span><strong>{title}</strong><p>{description}</p></div>;
