import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Calendar,
  FileCheck2,
  LoaderCircle,
  RefreshCw,
} from 'lucide-react';
import { studentHomeworkService } from '../../homework/services/student-homework.service';
import { mockExamReadService } from '../../mock-exams/services/mock-exam.service';
import { CompetencyAssessmentSection } from '../../ai/components/CompetencyAssessmentSection';
import '../student-results-page.css';

interface ResultItem {
  id: string;
  title: string;
  subtitle?: string;
  type: 'Bài tập về nhà' | 'Thi thử HSK';
  dateLabel: string;
  sortTimestamp: number;
  score: number;
  maxScore: number;
  passed: boolean;
  detailText: string;
  actionPath?: string;
}

function formatDate(value?: string | null): string {
  if (!value) return 'Chưa rõ ngày';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return 'Chưa rõ ngày';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(parsed));
}

export const LearningResultsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'competency' ? 'competency' : 'results';
  const [items, setItems] = useState<ResultItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [homeworkRes, examRes] = await Promise.allSettled([
        studentHomeworkService.getMyAssignments(),
        mockExamReadService.getMyAttempts(1, 50),
      ]);

      if (homeworkRes.status === 'rejected' && examRes.status === 'rejected') {
        throw new Error('Không thể tải kết quả học tập từ máy chủ. Vui lòng thử lại.');
      }

      const nextItems: ResultItem[] = [];

      if (homeworkRes.status === 'fulfilled' && Array.isArray(homeworkRes.value)) {
        for (const hw of homeworkRes.value) {
          if (typeof hw.bestScore !== 'number') continue;
          const maxScore = typeof hw.totalPoints === 'number' && hw.totalPoints > 0 ? hw.totalPoints : 100;
          const passing = typeof hw.passingPoints === 'number' ? hw.passingPoints : maxScore * 0.6;
          const timestamp = hw.dueDate ? Date.parse(hw.dueDate) : 0;

          nextItems.push({
            id: `hw-${hw.assignmentId}`,
            title: hw.title,
            subtitle: hw.className,
            type: 'Bài tập về nhà',
            dateLabel: hw.dueDate ? formatDate(hw.dueDate) : `${hw.attemptsUsed} lần làm`,
            sortTimestamp: Number.isNaN(timestamp) ? 0 : timestamp,
            score: hw.bestScore,
            maxScore,
            passed: hw.bestScore >= passing,
            detailText: `Đã công bố điểm chính thức (${hw.attemptsUsed}/${hw.maxAttempts} lượt nộp).`,
            actionPath: hw.lastSubmissionId
              ? `/homework/${encodeURIComponent(hw.assignmentId)}/result/${encodeURIComponent(hw.lastSubmissionId)}`
              : `/homework/${encodeURIComponent(hw.assignmentId)}`,
          });
        }
      }

      if (examRes.status === 'fulfilled' && Array.isArray(examRes.value?.items)) {
        for (const ex of examRes.value.items) {
          if (ex.status === 'IN_PROGRESS') continue;
          const dateSource = ex.submittedAt || ex.startedAt;
          const timestamp = dateSource ? Date.parse(dateSource) : 0;
          nextItems.push({
            id: `exam-${ex.attemptId}`,
            title: ex.examTitle,
            subtitle: `HSK ${ex.hskLevel} • ${ex.examCode}`,
            type: 'Thi thử HSK',
            dateLabel: formatDate(dateSource),
            sortTimestamp: Number.isNaN(timestamp) ? 0 : timestamp,
            score: ex.score,
            maxScore: ex.maxScore > 0 ? ex.maxScore : 100,
            passed: ex.isPassed,
            detailText: `Đúng ${ex.correctCount} • Sai ${ex.incorrectCount} • Bỏ trống ${ex.unansweredCount} câu.`,
            actionPath: '/mock-exams',
          });
        }
      }

      nextItems.sort((a, b) => b.sortTimestamp - a.sortTimestamp);
      setItems(nextItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải kết quả học tập.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'results') return;
    void loadResults();
  }, [activeTab, loadResults]);

  const selectTab = (tab: 'results' | 'competency') => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (tab === 'competency') next.set('tab', tab);
      else next.delete('tab');
      return next;
    });
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, tab: 'results' | 'competency') => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const nextTab = tab === 'results' ? 'competency' : 'results';
    selectTab(nextTab);
    document.getElementById(`${nextTab}-tab`)?.focus();
  };

  const summary = useMemo(() => {
    if (items.length === 0) {
      return { averagePercent: null as number | null, passRate: null as number | null };
    }
    const percentSum = items.reduce((acc, item) => acc + (item.maxScore > 0 ? (item.score / item.maxScore) * 100 : 0), 0);
    const passedCount = items.filter((item) => item.passed).length;
    return {
      averagePercent: Math.round(percentSum / items.length),
      passRate: Math.round((passedCount / items.length) * 100),
    };
  }, [items]);

  return (
    <div className="student-results-page">
      <header className="student-results-hero">
        <div className="student-results-hero-copy">
          <span className="student-results-eyebrow">
            <Award size={14} />
            KẾT QUẢ &amp; ĐÁNH GIÁ NĂNG LỰC
          </span>
          <h1>Kết quả học tập</h1>
          <p>
            Theo dõi kết quả hoạt động học tập và đánh giá năng lực tiếng Trung của bạn.
          </p>
        </div>

        {activeTab === 'results' && <div className="student-results-kpis">
          <div className="student-results-kpi">
            <strong>{summary.averagePercent !== null ? `${summary.averagePercent}%` : '—'}</strong>
            <span>Điểm trung bình</span>
          </div>
          <div className="student-results-kpi">
            <strong>{summary.passRate !== null ? `${summary.passRate}%` : '—'}</strong>
            <span>Tỷ lệ đạt chuẩn</span>
          </div>
          <div className="student-results-kpi">
            <strong>{items.length}</strong>
            <span>Bài đã công bố</span>
          </div>
        </div>}
      </header>

      <nav className="student-results-tabs" role="tablist" aria-label="Nội dung kết quả học tập">
        <button id="results-tab" role="tab" aria-selected={activeTab === 'results'} tabIndex={activeTab === 'results' ? 0 : -1} type="button" onKeyDown={(event) => handleTabKeyDown(event, 'results')} onClick={() => selectTab('results')}>Kết quả học tập</button>
        <button id="competency-tab" role="tab" aria-selected={activeTab === 'competency'} tabIndex={activeTab === 'competency' ? 0 : -1} type="button" onKeyDown={(event) => handleTabKeyDown(event, 'competency')} onClick={() => selectTab('competency')}>Đánh giá năng lực</button>
      </nav>

      {activeTab === 'competency' ? (
        <div id="competency-panel" className="student-results-tabpanel" role="tabpanel" aria-labelledby="competency-tab">
          <CompetencyAssessmentSection />
        </div>
      ) : <div id="results-panel" className="student-results-tabpanel" role="tabpanel" aria-labelledby="results-tab">
      {loading ? (
        <div className="student-results-state" role="status">
          <LoaderCircle size={18} className="student-results-spin" />
          <span>Đang tải kết quả học tập...</span>
        </div>
      ) : error ? (
        <div className="student-results-state is-error" role="alert">
          <AlertCircle size={18} />
          <div>
            <strong>Không thể tải kết quả học tập</strong>
            <p>{error}</p>
          </div>
          <button type="button" onClick={() => void loadResults()}>
            <RefreshCw size={14} />
            Thử lại
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="student-results-state">
          <FileCheck2 size={20} />
          <div>
            <strong>Chưa có kết quả nào được công bố</strong>
            <p>Khi bạn hoàn thành bài thi thử HSK hoặc giáo viên công bố điểm bài tập về nhà, kết quả sẽ hiển thị tại đây.</p>
          </div>
          <button type="button" onClick={() => navigate('/mock-exams')}>
            Làm bài thi thử HSK
            <ArrowRight size={14} />
          </button>
        </div>
      ) : (
        <div className="student-results-list">
          {items.map((res) => (
            <article key={res.id} className="student-results-card">
              <div className="student-results-card-top">
                <div className="student-results-badges">
                  <span className="student-results-type-badge">{res.type}</span>
                  {res.subtitle && <span className="student-results-subtitle">{res.subtitle}</span>}
                  <span className="student-results-date">
                    <Calendar size={13} />
                    {res.dateLabel}
                  </span>
                </div>

                <div className="student-results-score-wrap">
                  <span className="student-results-score">
                    {res.score} <small>/ {res.maxScore}</small>
                  </span>
                  <span className={`student-results-status ${res.passed ? 'is-pass' : 'is-fail'}`}>
                    {res.passed ? 'Đạt' : 'Chưa đạt'}
                  </span>
                </div>
              </div>

              <h3>{res.title}</h3>

              <div className="student-results-detail-row">
                <p>{res.detailText}</p>
                {res.actionPath && (
                  <button
                    type="button"
                    className="student-results-link-btn"
                    onClick={() => navigate(res.actionPath!)}
                  >
                    Xem chi tiết
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      </div>}
    </div>
  );
};

export default LearningResultsPage;
