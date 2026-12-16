import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Flame,
  GraduationCap,
  Languages,
  LoaderCircle,
  RefreshCw,
  Target,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { StudentLearningState, HskCourseProgressDTO } from '../../learning/types/learning-state.types';
import type { PersonalizedLearningPath } from '../../learning-path/services/learning-path.service';
import type { PracticeSessionHistoryItem } from '../../practice/services/practice-question-bank.service';
import {
  formatDateOnly,
  getCompletedLessonCount,
  getHskProgressDisplay,
  getHskProgressRows,
  getKnowledgeHighlights,
  getOfficialPracticeSessions,
  getRecentActivities,
  STUDENT_PROGRESS_ROUTES,
  summarizeHomework,
  summarizeVocabulary,
} from '../services/progress-view-model';
import {
  initialProgressSources,
  loadStudentProgressSources,
  type ProgressResource,
  type ProgressHomeworkItem,
  type StudentProgressSources,
} from '../services/student-progress.service';
import './progress-page.css';
import { useLearningTracking } from '../../learning/hooks/useLearningTracking';
import { learningEventService } from '../../learning/services/learning-event.service';
import { useAuthContext } from '../../auth/context/AuthContext';

function hasData<T>(resource: ProgressResource<T>): resource is Extract<ProgressResource<T>, { status: 'success' }> {
  return resource.status === 'success';
}

function ResourceError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="progress-error" role="alert">
      <span>{message}</span>
      <button type="button" onClick={onRetry} aria-label="Thử tải lại dữ liệu này"><RefreshCw size={15} /> Thử lại</button>
    </div>
  );
}

function SectionLoading({ label }: { label: string }) {
  return <div className="progress-loading" role="status"><LoaderCircle size={17} className="progress-spin" /> Đang tải {label}…</div>;
}

function HskProgressRow({ course }: { course: HskCourseProgressDTO }) {
  const { percent, activityLabel } = getHskProgressDisplay(course);
  return (
    <div className="hsk-progress-row">
      <div className="hsk-progress-level">HSK {course.hskLevel}</div>
      <div className="hsk-progress-main">
        <div className="hsk-progress-heading"><strong>{course.title || `Giáo trình HSK ${course.hskLevel}`}</strong><span>{activityLabel}</span></div>
        {percent === null ? <div className="hsk-progress-track is-coming" aria-label={`HSK ${course.hskLevel}, chưa mở nội dung`} /> : (
          <div className="hsk-progress-track" role="progressbar" aria-label={`Tiến độ HSK ${course.hskLevel}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>
      <strong className="hsk-progress-percent">{percent === null ? '—' : `${percent}%`}</strong>
    </div>
  );
}

function ActivityChart({ history }: { history: Record<string, StudentLearningState['dailyActivityHistory'][string]> }) {
  const rows = getRecentActivities(history, 14);
  if (rows.length === 0) return <div className="progress-empty"><CalendarDays size={19} /><strong>Chưa có ngày học được ghi nhận</strong><span>Khi hoạt động học tập được lưu trên máy chủ, biểu đồ sẽ xuất hiện tại đây.</span></div>;
  const maxMinutes = Math.max(...rows.map((row) => row.minutes));
  return (
    <>
      <div className="activity-chart" role="img" aria-label="Số phút học của các ngày có dữ liệu gần nhất">
        {rows.map((row) => {
          const height = maxMinutes > 0 ? (Math.max(0, row.minutes) / maxMinutes) * 100 : 0;
          return (
            <div className="activity-column" key={row.date} title={`${formatDateOnly(row.date)}: ${row.minutes} phút`}>
              <span className="activity-value">{row.minutes}</span>
              <div className="activity-bar-track"><span className={row.minutes === 0 ? 'is-zero' : ''} style={{ height: `${height}%` }} /></div>
              <span className="activity-date">{formatDateOnly(row.date)}</span>
            </div>
          );
        })}
      </div>
      <div className="activity-legend"><span><i /> Phút học trong ngày</span><span>{rows.length} ngày có bản ghi</span></div>
      <p className="progress-source-note">Dữ liệu theo ngày Việt Nam do máy chủ ghi nhận; ngày không có bản ghi không được tự tạo thành số liệu.</p>
    </>
  );
}

function PracticeHistory({ sessions, onNavigate }: { sessions: PracticeSessionHistoryItem[]; onNavigate: () => void }) {
  const items = getOfficialPracticeSessions(sessions).slice(0, 5);
  if (!items.length) return <div className="progress-empty compact"><Activity size={18} /><strong>Chưa có phiên luyện tập được lưu</strong><span>Kết quả thi thử trên thiết bị không được tính vào lịch sử chính thức.</span></div>;
  return (
    <div className="progress-session-list">
      {items.map((item) => {
        const completed = item.status.toUpperCase() === 'COMPLETED';
        return (
          <article className="progress-session-row" key={item.sessionId}>
            <span className={`session-mark ${completed ? 'is-complete' : ''}`}>{completed ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}</span>
            <div className="session-detail"><strong>{item.hskLevel ? `HSK ${item.hskLevel}` : 'Luyện tập tổng hợp'}{item.skill ? ` · ${item.skill}` : ''}</strong><span>{new Date(item.startedAt).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
            <div className="session-result"><strong>{completed ? `${Math.round(item.accuracy)}%` : 'Đang làm'}</strong><span>{completed ? `${item.correctCount}/${item.totalQuestions} câu đúng` : `${item.totalQuestions} câu`}</span></div>
          </article>
        );
      })}
      <button className="progress-text-link" type="button" onClick={onNavigate}>Mở trung tâm luyện tập <ArrowUpRight size={15} /></button>
    </div>
  );
}

function LearningBehaviorPanel() {
  const [refreshKey, setRefreshKey] = useState(0);
  const { user } = useAuthContext();
  const { isConsentGranted, updateConsent, clearAnalytics, getBehaviorSummary, getEvents } = useLearningTracking();
  useEffect(() => { learningEventService.setStudentId(user?.id || 'student-local-anon'); }, [user?.id]);
  const events = useMemo(() => getEvents(user?.id || 'student-local-anon'), [getEvents, user?.id, isConsentGranted, refreshKey]);
  const summary = getBehaviorSummary(user?.id || 'student-local-anon');
  const sectionCounts = Object.entries(summary.sectionCounts).sort((a, b) => b[1] - a[1]);
  const levelCounts = events.reduce<Record<number, number>>((acc, event) => {
    acc[event.hskLevel] = (acc[event.hskLevel] || 0) + 1;
    return acc;
  }, {});
  const consentId = 'learning-analytics-consent';

  return (
    <section className="progress-panel behavior-panel" aria-labelledby="behavior-panel-title">
      <div className="progress-panel-heading"><div><span className="section-eyebrow">DỮ LIỆU CÁ NHÂN HÓA AI</span><h2 id="behavior-panel-title">Hoạt động học hệ thống ghi nhận</h2></div><Activity size={19} /></div>
      <p className="progress-source-note">AI dùng thống kê tổng hợp để điều chỉnh gợi ý học. Nhật ký này lưu trên trình duyệt của bạn; khi hỏi Trợ giảng AI trong bài HSK, chỉ các con số tổng hợp được gửi kèm ngữ cảnh.</p>
      <div className="behavior-metrics">
        <article><span>Lượt trả lời</span><strong>{summary.totalAttempts}</strong><small>{summary.totalAttempts > 0 ? `Đúng ${summary.correctAttempts} · chính xác ${Math.round((summary.accuracyRate ?? 0) * 100)}%` : 'Chưa có dữ liệu độ chính xác'}</small></article>
        <article><span>Thời gian học chủ động</span><strong>{Math.round(summary.activeLearningTimeMs / 60000)} <small>phút</small></strong><small>Tính từ bước luyện tập đã hoàn tất</small></article>
        <article><span>Hoạt động giáo trình</span><strong>{summary.textbookSectionViews + summary.textbookAudioPlays}</strong><small>{summary.textbookSectionViews} lượt xem phần · {summary.textbookAudioPlays} lượt phát audio</small></article>
        <article><span>Từ vựng đã lưu</span><strong>{summary.vocabularySaves}</strong><small>Thao tác lưu từ trong giáo trình</small></article>
      </div>
      <div className="behavior-breakdown">
        <div><strong>Phân bố theo cấp HSK</strong><span>{Object.entries(levelCounts).length ? Object.entries(levelCounts).sort(([a], [b]) => Number(a) - Number(b)).map(([level, count]) => `HSK ${level}: ${count}`).join(' · ') : 'Chưa có dữ liệu'}</span></div>
        <div><strong>Các phần được xem nhiều</strong><span>{sectionCounts.length ? sectionCounts.slice(0, 5).map(([section, count]) => `${section}: ${count}`).join(' · ') : 'Chưa có dữ liệu'}</span></div>
      </div>
      <div className="behavior-controls">
        <label htmlFor={consentId}><input id={consentId} type="checkbox" checked={isConsentGranted} onChange={(event) => updateConsent(event.target.checked)} /> Cho phép lưu thống kê hành vi học trên thiết bị này</label>
        <button type="button" onClick={() => { clearAnalytics(); setRefreshKey((value) => value + 1); }} disabled={events.length === 0}><Trash2 size={14} /> Xóa thống kê trên thiết bị</button>
      </div>
      <small className="progress-source-note">Đang lưu {events.length} sự kiện gần nhất (tối đa 500). Đây là dữ liệu cục bộ, không đại diện cho toàn bộ lịch sử máy chủ.</small>
    </section>
  );
}

function PathOverview({ path, progress, goal, onNavigate, onRetry }: {
  path: PersonalizedLearningPath | null;
  progress: StudentProgressSources['pathProgress'];
  goal: StudentProgressSources['goal'];
  onNavigate: () => void;
  onRetry: () => void;
}) {
  const savedGoal = hasData(goal) && Boolean(goal.data.updatedAt) ? goal.data : null;
  if (!path) {
    return (
      <div className="path-empty">
        <div className="path-empty-icon"><Target size={21} /></div>
        <div><span className="section-eyebrow">LỘ TRÌNH CÁ NHÂN</span><h3>Chưa có lộ trình đang hoạt động</h3><p>Tiến độ lộ trình sẽ hiện ở đây sau khi bạn tạo lộ trình học trong khu vực Học HSK.{savedGoal ? ` Mục tiêu bạn đã lưu: HSK ${savedGoal.targetHskLevel}, ${savedGoal.dailyStudyMinutes} phút/ngày.` : ''}</p><button type="button" className="progress-primary-link" onClick={onNavigate}>Mở khu vực Học HSK <ArrowRight size={16} /></button></div>
      </div>
    );
  }

  if (progress.status === 'error') return <ResourceError message={progress.error} onRetry={onRetry} />;
  if (progress.status === 'loading') return <SectionLoading label="tiến độ lộ trình" />;
  const percent = Math.max(0, Math.min(100, Number(progress.data.pathProgressPercent) || 0));
  const explicitGoal = savedGoal;
  return (
    <div className="path-overview">
      <div className="path-overview-top"><span className="path-tag">{path.status === 'COMPLETED' ? 'ĐÃ HOÀN TẤT' : 'ĐANG THEO HỌC'}</span><span>{path.totalEstimatedWeeks > 0 ? `${path.totalEstimatedWeeks} tuần dự kiến` : 'Lộ trình cá nhân'}</span></div>
      <h3>{path.title}</h3>
      <div className="path-progress-line"><div className="path-progress-track" role="progressbar" aria-label="Tiến độ lộ trình cá nhân" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div><strong>{percent}%</strong></div>
      <div className="path-meta"><span><BookOpenCheck size={15} /> {path.completedLessonsCount} / {path.totalLessonsCount} bài trong lộ trình</span><span><Target size={15} /> {progress.data.completedMilestones} / {progress.data.totalMilestones} chặng</span></div>
      <div className="path-foot"><span>{explicitGoal ? `Mục tiêu HSK ${explicitGoal.targetHskLevel} · ${explicitGoal.dailyStudyMinutes} phút/ngày` : goal.status === 'error' ? 'Không tải được mục tiêu đã lưu' : 'Chưa lưu mục tiêu học tập riêng'}</span><button type="button" onClick={onNavigate}>Xem lộ trình <ArrowRight size={15} /></button></div>
    </div>
  );
}

function VocabularyPanel({ state }: { state: StudentLearningState }) {
  const summary = summarizeVocabulary(state);
  const entries = Object.entries(summary.byStatus).sort((a, b) => {
    const order = ['new', 'learning', 'reviewing', 'mastered'];
    return order.indexOf(a[0]) - order.indexOf(b[0]);
  });
  if (!summary.total) return <div className="progress-empty compact"><Languages size={18} /><strong>Chưa có từ vựng trong SRS</strong><span>Từ được đưa vào ôn tập sẽ được tổng hợp từ dữ liệu tài khoản.</span></div>;
  return (
    <>
      <div className="vocab-summary"><div><strong>{summary.total}</strong><span>từ đã lưu</span></div><div><strong>{summary.due}</strong><span>đến hạn ôn</span></div><div><strong>{summary.mastered}</strong><span>đã thuộc vững</span></div></div>
      <div className="vocab-progress-track" role="progressbar" aria-label="Tỷ lệ từ đã thuộc vững trong số từ đã lưu" aria-valuemin={0} aria-valuemax={100} aria-valuenow={summary.masteryPercent ?? 0}><span style={{ width: `${summary.masteryPercent ?? 0}%` }} /></div>
      <div className="vocab-status-list">{entries.map(([status, count]) => <span key={status}><i className={`status-dot status-${status}`} />{status === 'new' ? 'Mới' : status === 'learning' ? 'Đang học' : status === 'reviewing' ? 'Đang ôn' : status === 'mastered' ? 'Đã vững' : 'Khác'} <b>{count}</b></span>)}</div>
    </>
  );
}

function HomeworkPanel({ items, onNavigate }: { items: ProgressHomeworkItem[]; onNavigate: () => void }) {
  const summary = summarizeHomework(items);
  if (!summary.uniqueAssignments) return <div className="progress-empty compact"><GraduationCap size={18} /><strong>Chưa có bài tập được giao</strong><span>Khi lớp giao bài, trạng thái và kết quả sẽ được cập nhật tại đây.</span></div>;
  return (
    <>
      <div className="homework-summary"><div><strong>{summary.uniqueAssignments}</strong><span>bài tập trong danh sách hiện tại</span></div><div><strong>{summary.gradedCount}</strong><span>đã được giáo viên chấm</span></div></div>
      {summary.averageBestScore !== null && <div className="homework-grade"><span>Điểm tốt nhất trung bình của bài đã chấm</span><strong>{summary.averageBestScore}<small> điểm</small></strong></div>}
      <button className="progress-text-link" type="button" onClick={onNavigate}>Xem bài tập và nhận xét <ArrowUpRight size={15} /></button>
      <p className="progress-source-note">Mỗi bài tập chỉ tính một lần; điểm lấy từ bestScore do máy chủ trả về. Bài chưa chấm không được tính điểm.</p>
    </>
  );
}

function KnowledgeInsightsPanel({ state, onNavigate }: { state: StudentLearningState; onNavigate: () => void }) {
  const insights = getKnowledgeHighlights(state.weakKnowledgePoints ?? []);
  const renderRecord = (record: StudentLearningState['weakKnowledgePoints'][number]) => (
    <article className="knowledge-record" key={record.id}>
      <div><strong>{record.topicTitle}</strong><span>HSK {record.hskLevel} · {record.category}</span></div>
      <div className="knowledge-record-value"><strong>{Math.round(record.accuracy)}%</strong><span>{record.correctAttempts}/{record.totalAttempts} câu đúng</span></div>
    </article>
  );
  return (
    <section className="progress-panel knowledge-panel">
      <div className="progress-panel-heading"><div><span className="section-eyebrow">PHÂN TÍCH TỪ BÀI LUYỆN ĐÃ LƯU</span><h2>Điểm mạnh và nội dung cần củng cố</h2></div><Target size={19} /></div>
      {insights.strengths.length || insights.needsPractice.length ? (
        <div className="knowledge-columns">
          <div className="knowledge-group"><h3>Cần luyện thêm <span>{insights.needsPractice.length}</span></h3>{insights.needsPractice.length ? insights.needsPractice.slice(0, 4).map(renderRecord) : <p className="knowledge-empty">Chưa có nội dung cần củng cố được Backend đánh dấu.</p>}</div>
          <div className="knowledge-group"><h3>Đã vững <span>{insights.strengths.length}</span></h3>{insights.strengths.length ? insights.strengths.slice(0, 4).map(renderRecord) : <p className="knowledge-empty">Chưa có điểm mạnh được Backend đánh dấu.</p>}</div>
        </div>
      ) : (
        <div className="progress-empty compact"><Activity size={18} /><strong>Chưa đủ dữ liệu để phân tích kiến thức</strong><span>Kết quả luyện tập cần được Backend ghi nhận trước khi đánh giá điểm mạnh hoặc nội dung cần ôn.</span></div>
      )}
      {insights.insufficient.length > 0 && <p className="progress-source-note">Còn {insights.insufficient.length} mục đang chờ thêm lượt làm để phân loại.</p>}
      <button className="progress-text-link" type="button" onClick={onNavigate}>Mở trung tâm luyện tập <ArrowUpRight size={15} /></button>
    </section>
  );
}

export const ProgressPage: React.FC = () => {
  const navigate = useNavigate();
  const [sources, setSources] = useState<StudentProgressSources>(initialProgressSources);
  const loadRequestId = useRef(0);

  useEffect(() => {
    const requestId = ++loadRequestId.current;
    loadStudentProgressSources().then((result) => {
      if (loadRequestId.current === requestId) setSources(result);
    });
    return () => { loadRequestId.current += 1; };
  }, []);

  const reload = useCallback(() => {
    setSources(initialProgressSources());
    const requestId = ++loadRequestId.current;
    loadStudentProgressSources().then((result) => {
      if (loadRequestId.current === requestId) setSources(result);
    });
  }, []);
  const loading = Object.values(sources).some((resource) => resource.status === 'loading');

  const learning = hasData(sources.learning) ? sources.learning.data : null;
  const hskRows = useMemo(() => learning ? getHskProgressRows(learning) : [], [learning]);
  const path = hasData(sources.currentPath) ? sources.currentPath.data : null;
  const homeworks = hasData(sources.homework) ? sources.homework.data : [];

  return (
    <main className="student-progress-page">
      <header className="progress-page-header">
        <div><span className="section-eyebrow">HỌC TẬP CỦA BẠN</span><h1>Tiến độ học tập</h1><p>Tổng hợp những gì đã được lưu trên tài khoản của bạn.</p></div>
        <button className="progress-refresh" type="button" onClick={reload} disabled={loading} aria-label="Làm mới dữ liệu tiến độ"><RefreshCw size={16} className={loading ? 'progress-spin' : ''} /> Làm mới</button>
      </header>

      {sources.learning.status === 'error' ? (
        <section className="progress-primary-error"><div><Activity size={21} /><h2>Không tải được tiến độ học tập</h2><p>{sources.learning.error}</p></div><button type="button" onClick={reload}>Thử tải lại <RefreshCw size={15} /></button></section>
      ) : sources.learning.status === 'loading' ? (
        <div className="progress-summary-skeleton" role="status"><LoaderCircle size={18} className="progress-spin" /> Đang tải dữ liệu học tập…</div>
      ) : (
        <>
          <section className="progress-metrics" aria-label="Tổng quan dữ liệu học tập đã ghi nhận">
            <article><span><BookOpenCheck size={16} /> Bài đã hoàn thành</span><strong>{getCompletedLessonCount(sources.learning.data)}</strong><small>Từ hồ sơ học tập máy chủ</small></article>
            <article><span><Languages size={16} /> Từ trong SRS</span><strong>{Object.keys(sources.learning.data.userVocabStates ?? {}).length}</strong><small>Được lưu cho tài khoản này</small></article>
            <article><span><Zap size={16} /> Kinh nghiệm</span><strong>{(sources.learning.data.xpTotal ?? 0).toLocaleString('vi-VN')} <small>XP</small></strong><small>Điểm do máy chủ ghi nhận</small></article>
            <article><span><Flame size={16} /> Chuỗi học</span><strong>{sources.learning.data.streakDays ?? 0} <small>ngày</small></strong><small>Chuỗi hiện tại từ hồ sơ</small></article>
          </section>

          <div className="progress-primary-grid">
            <section className="progress-panel path-panel">
              <div className="progress-panel-heading"><div><span className="section-eyebrow">KẾ HOẠCH CÁ NHÂN</span><h2>Lộ trình học</h2></div><Target size={19} /></div>
              {sources.currentPath.status === 'loading' ? <SectionLoading label="lộ trình" />
                : sources.currentPath.status === 'error' ? <ResourceError message={sources.currentPath.error} onRetry={() => void reload()} />
                  : <PathOverview path={path} progress={sources.pathProgress} goal={sources.goal} onNavigate={() => navigate(STUDENT_PROGRESS_ROUTES.learningPath)} onRetry={reload} />}
            </section>

            <section className="progress-panel activity-panel">
              <div className="progress-panel-heading"><div><span className="section-eyebrow">NHỊP HỌC GẦN ĐÂY</span><h2>Thời gian học</h2></div><Activity size={19} /></div>
              <ActivityChart history={sources.learning.data.dailyActivityHistory ?? {}} />
            </section>
          </div>

          <div className="progress-secondary-grid">
            <section className="progress-panel hsk-panel">
              <div className="progress-panel-heading"><div><span className="section-eyebrow">GIÁO TRÌNH</span><h2>Tiến độ theo cấp độ HSK</h2></div><GraduationCap size={19} /></div>
              {hskRows.length ? <div className="hsk-progress-list">{hskRows.map((course) => <HskProgressRow key={course.courseId} course={course} />)}</div>
                : <div className="progress-empty compact"><BookOpenCheck size={18} /><strong>Chưa có tiến độ giáo trình</strong><span>Máy chủ chưa trả về khóa học có dữ liệu tiến độ.</span></div>}
              {sources.learning.status === 'success' && sources.learning.data.hskProgress === undefined && <p className="progress-source-note">Dữ liệu cấp độ chưa được cung cấp trong phản hồi máy chủ.</p>}
            </section>

            <section className="progress-panel vocabulary-panel">
              <div className="progress-panel-heading"><div><span className="section-eyebrow">ÔN TẬP CÁ NHÂN</span><h2>Trạng thái từ vựng</h2></div><Languages size={19} /></div>
              <VocabularyPanel state={sources.learning.data} />
              <button className="progress-text-link" type="button" onClick={() => navigate(STUDENT_PROGRESS_ROUTES.vocabulary)}>Mở kho từ vựng <ArrowUpRight size={15} /></button>
            </section>
          </div>

          <div className="progress-secondary-grid lower-grid">
            <section className="progress-panel practice-panel">
              <div className="progress-panel-heading"><div><span className="section-eyebrow">LUYỆN TẬP CÁ NHÂN</span><h2>Lịch sử luyện tập</h2></div><Trophy size={19} /></div>
              {sources.practiceHistory.status === 'loading' ? <SectionLoading label="lịch sử luyện tập" />
                : sources.practiceHistory.status === 'error' ? <ResourceError message={sources.practiceHistory.error} onRetry={reload} />
                  : <PracticeHistory sessions={sources.practiceHistory.data} onNavigate={() => navigate(STUDENT_PROGRESS_ROUTES.practice)} />}
              <p className="progress-source-note">Chỉ gồm phiên luyện tập do API Question Bank lưu; không gồm kết quả thi thử tính trên thiết bị.</p>
            </section>

            <section className="progress-panel homework-panel">
              <div className="progress-panel-heading"><div><span className="section-eyebrow">LỚP HỌC</span><h2>Bài tập được giao</h2></div><GraduationCap size={19} /></div>
              {sources.homework.status === 'loading' ? <SectionLoading label="bài tập" />
                : sources.homework.status === 'error' ? <ResourceError message={sources.homework.error} onRetry={reload} />
                  : <HomeworkPanel items={homeworks} onNavigate={() => navigate(STUDENT_PROGRESS_ROUTES.homework)} />}
            </section>
          </div>

          <KnowledgeInsightsPanel state={sources.learning.data} onNavigate={() => navigate(STUDENT_PROGRESS_ROUTES.practice)} />
          <LearningBehaviorPanel />

        </>
      )}
    </main>
  );
};

export default ProgressPage;
