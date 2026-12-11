import React, { useEffect, useState } from 'react';
import { AlertCircle, BarChart3, CheckCircle2, Clock3, RefreshCw } from 'lucide-react';
import { ContentOperationsHeader } from '../components/ContentOperationsHeader';
import { ExcelImportExport } from '../components/ExcelImportExport';
import {
  qualityMetricsService,
  type ContentQualityMetrics,
  type QualityContentStatus,
  type QualityContentType,
  type QualityMetricsFilters,
} from '../services/quality-metrics.service';
import '../components/content-manager.css';

interface MetricsRequest {
  filters: QualityMetricsFilters;
  attempt: number;
}
type MetricsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: ContentQualityMetrics };

const EMPTY_FILTERS: QualityMetricsFilters = { contentType: 'ALL', status: 'ALL' };

export const ContentQualityMetricsPage: React.FC = () => {
  const [request, setRequest] = useState<MetricsRequest>({ filters: EMPTY_FILTERS, attempt: 0 });
  const [state, setState] = useState<MetricsState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    qualityMetricsService.fetch(request.filters)
      .then((data) => { if (active) setState({ status: 'ready', data }); })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Không thể tải thống kê chất lượng.' });
      });
    return () => { active = false; };
  }, [request]);

  const updateFilter = (key: keyof QualityMetricsFilters, value: QualityMetricsFilters[keyof QualityMetricsFilters]) => {
    setState({ status: 'loading' });
    setRequest((current) => ({ filters: { ...current.filters, [key]: value }, attempt: current.attempt + 1 }));
  };

  const retry = () => {
    setState({ status: 'loading' });
    setRequest((current) => ({ ...current, attempt: current.attempt + 1 }));
  };

  const data = state.status === 'ready' ? state.data : null;
  const isNoData = data?.qualityStatus === 'NO_DATA' || (data?.totalContentItems === 0);
  const issueTime = data?.avgIssueResolutionHours == null ? '—' : `${data.avgIssueResolutionHours.toLocaleString('vi-VN')} giờ`;
  const metricCards = [
    { title: 'Tổng học liệu', value: data?.totalContentItems, note: `${data?.totalCourses ?? 0} giáo trình · ${data?.totalLessons ?? 0} bài học`, tone: 'wine' },
    { title: 'Đạt kiểm tra chất lượng', value: data?.qualityPassRate == null ? '—' : `${data.qualityPassRate}%`, note: data?.formulaDescription || 'Tỷ lệ do máy chủ tổng hợp', tone: 'green' },
    { title: 'Thiếu trường bắt buộc', value: data?.missingRequiredFieldsCount, note: `${data?.incompleteCount ?? 0} mục chưa đầy đủ`, tone: 'amber' },
    { title: 'Đáp án không hợp lệ', value: data?.invalidAnswerExercisesCount, note: 'Câu hỏi cần rà soát', tone: 'neutral' },
  ];

  return (
    <div className="cm-container lcm-quality-page lcm-quality">
      <ContentOperationsHeader section="CHẤT LƯỢNG" title="Chất lượng học liệu" description="Số liệu tổng hợp theo bộ lọc, trực tiếp từ Quality Metrics API." />
      <ExcelImportExport module="quality-metrics" />

      <section className="lcm-quality-toolbar" aria-label="Bộ lọc thống kê chất lượng">
        <label>HSK
          <select value={request.filters.hskLevel ?? 'ALL'} onChange={(event) => updateFilter('hskLevel', event.target.value === 'ALL' ? undefined : Number(event.target.value))}>
            <option value="ALL">Tất cả cấp độ</option>
            {[1, 2, 3, 4, 5, 6].map((level) => <option key={level} value={level}>HSK {level}</option>)}
          </select>
        </label>
        <label>Loại học liệu
          <select value={request.filters.contentType ?? 'ALL'} onChange={(event) => updateFilter('contentType', event.target.value as QualityContentType)}>
            <option value="ALL">Tất cả loại</option><option value="COURSE">Giáo trình</option><option value="LESSON">Bài học</option>
            <option value="VOCABULARY">Từ vựng</option><option value="GRAMMAR">Ngữ pháp</option><option value="EXERCISE">Bài tập</option><option value="EXAM">Đề thi</option>
          </select>
        </label>
        <label>Trạng thái
          <select value={request.filters.status ?? 'ALL'} onChange={(event) => updateFilter('status', event.target.value as QualityContentStatus)}>
            <option value="ALL">Tất cả trạng thái</option><option value="DRAFT">Bản nháp</option><option value="PENDING_REVIEW">Chờ xử lý</option><option value="PUBLISHED">Đã xuất bản</option><option value="ARCHIVED">Đã lưu trữ</option>
          </select>
        </label>
        <label>Từ ngày
          <input type="date" value={request.filters.from?.slice(0, 10) ?? ''} onChange={(event) => updateFilter('from', event.target.value ? new Date(`${event.target.value}T00:00:00.000Z`).toISOString() : undefined)} />
        </label>
        <label>Đến ngày
          <input type="date" value={request.filters.to?.slice(0, 10) ?? ''} onChange={(event) => updateFilter('to', event.target.value ? new Date(`${event.target.value}T23:59:59.999Z`).toISOString() : undefined)} />
        </label>
        <button type="button" className="cm-btn cm-btn-outline" onClick={retry} disabled={state.status === 'loading'}>
          <RefreshCw size={15} className={state.status === 'loading' ? 'cm-spin' : ''} /> Làm mới
        </button>
      </section>

      {state.status === 'error' && (
        <div className="cm-feedback cm-feedback-error" role="alert">
          <AlertCircle size={17} /><span>{state.message}</span><button type="button" onClick={retry}>Thử lại</button>
        </div>
      )}

      {state.status === 'loading' ? (
        <div className="lcm-quality-loading" role="status" aria-live="polite"><span className="cm-spin"><RefreshCw size={17} /></span> Đang tải thống kê từ máy chủ…</div>
      ) : state.status === 'ready' && isNoData ? (
        <div className="cm-empty-state lcm-quality-empty" role="status"><span><BarChart3 size={20} /></span><strong>Chưa có dữ liệu cho bộ lọc này</strong><p>Không có mục học liệu trong phạm vi đã chọn. Thử thay đổi bộ lọc để xem số liệu khác.</p></div>
      ) : state.status === 'ready' && data ? (
        <>
          <section className="cm-metrics-grid lcm-quality-kpis" aria-label="Chỉ số chất lượng">
            {metricCards.map((metric) => (
              <article className={`cm-metric-card tone-${metric.tone}`} key={metric.title}>
                <span className="cm-metric-header">{metric.title}</span>
                <strong className="cm-metric-value">{typeof metric.value === 'number' ? metric.value.toLocaleString('vi-VN') : metric.value}</strong>
                <span className="cm-metric-meta">{metric.note}</span>
              </article>
            ))}
          </section>

          <section className="lcm-quality-grid">
            <article className="cm-card lcm-quality-card">
              <header><div><span className="cm-section-kicker">TRẠNG THÁI NỘI DUNG</span><h2 className="cm-card-title">Phân bố học liệu</h2></div><BarChart3 size={18} aria-hidden="true" /></header>
              <div className="lcm-status-breakdown">
                <MetricRow label="Đã xuất bản" value={data.publishedCount} />
                <MetricRow label="Bản nháp" value={data.draftCount} />
                <MetricRow label="Chờ xử lý" value={data.pendingReviewCount} />
                <MetricRow label="Đã lưu trữ" value={data.archivedCount} />
              </div>
              <div className="lcm-quality-formula"><strong>Cách tính</strong><p>{data.formulaDescription}</p></div>
            </article>

            <article className="cm-card lcm-quality-card">
              <header><div><span className="cm-section-kicker">HỖ TRỢ HỌC LIỆU</span><h2 className="cm-card-title">Báo cáo được chuyển tiếp</h2></div><Clock3 size={18} aria-hidden="true" /></header>
              <div className="lcm-status-breakdown">
                <MetricRow label="Đang mở" value={data.escalatedIssuesOpenCount} />
                <MetricRow label="Quá hạn" value={data.escalatedIssuesOverdueCount} />
                <MetricRow label="Đã xử lý" value={data.escalatedIssuesResolvedCount} />
                <MetricRow label="Thời gian xử lý trung bình" value={issueTime} />
              </div>
            </article>
          </section>

          <section className="cm-card lcm-quality-card lcm-hsk-quality" aria-labelledby="hsk-quality-title">
            <header><div><span className="cm-section-kicker">PHÂN BỐ THEO CẤP ĐỘ</span><h2 className="cm-card-title" id="hsk-quality-title">Tỷ lệ xuất bản theo HSK</h2><p className="cm-card-description">Tổng số và số mục đã xuất bản được máy chủ trả về theo từng cấp độ.</p></div><CheckCircle2 size={18} aria-hidden="true" /></header>
            {data.hskDistribution.length === 0 ? <p className="lcm-quality-muted">API chưa trả về phân bố theo HSK cho bộ lọc hiện tại.</p> : (
              <div className="lcm-hsk-table-wrap"><table className="lcm-hsk-table"><thead><tr><th>Cấp độ</th><th>Tổng mục</th><th>Đã xuất bản</th><th>Tỷ lệ</th></tr></thead><tbody>
                {data.hskDistribution.map((row) => <tr key={row.hskLevel}><th scope="row">HSK {row.hskLevel}</th><td>{row.totalCount.toLocaleString('vi-VN')}</td><td>{row.publishedCount.toLocaleString('vi-VN')}</td><td><div className="lcm-hsk-progress"><span>{row.verifiedPercent}%</span><div role="progressbar" aria-label={`HSK ${row.hskLevel} đã xuất bản`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0, Math.min(100, row.verifiedPercent))}><i style={{ width: `${Math.max(0, Math.min(100, row.verifiedPercent))}%` }} /></div></div></td></tr>)}
              </tbody></table></div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
};

const MetricRow: React.FC<{ label: string; value: number | string }> = ({ label, value }) => (
  <div className="lcm-quality-row"><span>{label}</span><strong>{typeof value === 'number' ? value.toLocaleString('vi-VN') : value}</strong></div>
);
