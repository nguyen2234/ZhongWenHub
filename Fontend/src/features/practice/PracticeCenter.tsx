import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, ArrowRight, AudioLines, BookOpen, Check, ChevronRight, CircleAlert, Clock3, Headphones, History, LoaderCircle, RotateCcw, SearchCheck, Shuffle, Target, Trophy, X } from 'lucide-react';
import { authTokenService } from '../../core/api/client/auth-token.service';
import { useLearningState } from '../learning';
import type { SkillCategory } from '../exercise-engine';
import { PracticeSession } from './PracticeSession';
import { PRACTICE_FORMATS, formatHskRangeSummary, getFormatAvailability, resolveDynamicHskLevels, type PracticeFormatDefinition } from './data/exerciseFormats';
import { adaptPracticeQuestionToShared, practiceQuestionBankService, type AdaptiveRecommendationsResponse, type PracticeQuestionItem, type PracticeSessionHistoryItem } from './services/practice-question-bank.service';
import type { PracticeMode } from './types';
import './practice-center.css';

const SKILLS: Array<{ id: SkillCategory; hanzi: string; title: string }> = [
  { id: 'vocabulary', hanzi: '词汇', title: 'Từ vựng' },
  { id: 'grammar', hanzi: '语法', title: 'Ngữ pháp' },
  { id: 'listening', hanzi: '听力', title: 'Nghe' },
  { id: 'reading', hanzi: '阅读', title: 'Đọc hiểu' },
  { id: 'sentence', hanzi: '句子', title: 'Cấu trúc câu' },
  { id: 'comprehensive', hanzi: '综合', title: 'Tổng hợp' },
];

const FORMAT_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  'multiple-choice': SearchCheck,
  'fill-blank': BookOpen,
  'sentence-order': Activity,
  matching: Check,
  'listen-choice': Headphones,
  'listen-fill-blank': AudioLines,
  'listen-order': AudioLines,
  'reading-cloze': BookOpen,
};

interface ActiveSessionConfig {
  mode: PracticeMode;
  title: string;
  subtitle: string;
  hskLevel: number;
  exercises: PracticeQuestionItem[];
  backendSessionId: string;
}

export const PracticeCenter: React.FC = () => {
  const { state: learningState } = useLearningState();
  const [searchParams, setSearchParams] = useSearchParams();
  const [overview, setOverview] = useState<AdaptiveRecommendationsResponse | null>(null);
  const [history, setHistory] = useState<PracticeSessionHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [activeSession, setActiveSession] = useState<ActiveSessionConfig | null>(null);
  const [hskFilter, setHskFilter] = useState<number | null>(null);
  const [skillFilter, setSkillFilter] = useState<SkillCategory | 'all'>('all');
  const [difficulty, setDifficulty] = useState<'ALL' | 'EASY' | 'MEDIUM' | 'HARD'>('ALL');
  const [questionCount, setQuestionCount] = useState(10);
  const [prioritizeWeakness, setPrioritizeWeakness] = useState(true);
  const [retrySequence, setRetrySequence] = useState(0);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setOverviewError(null);
    try {
      const [recommendations, recentHistory] = await Promise.all([
        practiceQuestionBankService.getRecommendations(),
        practiceQuestionBankService.getPracticeHistory(8),
      ]);
      setOverview(recommendations);
      setHistory(Array.isArray(recentHistory) ? recentHistory : []);
    } catch (error) {
      setOverviewError(error instanceof Error ? error.message : 'Không tải được dữ liệu luyện tập. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let authWait: ReturnType<typeof setTimeout> | undefined;
    const load = () => { if (!cancelled) void loadOverview(); };
    if (authTokenService.getAccessToken()) load();
    else authWait = setTimeout(load, 1000);
    const onSessionReady = () => {
      if (authWait) clearTimeout(authWait);
      load();
    };
    window.addEventListener('zwh_auth_session_ready', onSessionReady);
    return () => {
      cancelled = true;
      if (authWait) clearTimeout(authWait);
      window.removeEventListener('zwh_auth_session_ready', onSessionReady);
    };
  }, [loadOverview, retrySequence]);

  const hskLevels = useMemo(() => resolveDynamicHskLevels(overview), [overview]);
  const formatAvailability = useMemo(() => PRACTICE_FORMATS.map((format) => ({
    format,
    availability: getFormatAvailability(format, overview, undefined, hskFilter),
  })), [overview, hskFilter]);
  const selectedType = (searchParams.get('type') || '').toLowerCase();
  const weakArea = overview?.weakAreas?.[0];
  const mistakeCount = overview?.mistakeReviewCount ?? 0;
  const scopeHsk = hskFilter ?? learningState.selectedHskLevel ?? undefined;

  const createSession = async (config: {
    mode: PracticeMode;
    apiMode: string;
    title: string;
    subtitle: string;
    hskLevel?: number;
    skill?: string;
    difficulty?: string;
    type?: string;
    prioritizeWeakness?: boolean;
  }) => {
    if (isStarting) return;
    setIsStarting(true);
    setSessionError(null);
    try {
      const session = await practiceQuestionBankService.createPracticeSession({
        hskLevel: config.hskLevel,
        skill: config.skill,
        difficulty: config.difficulty,
        type: config.type,
        questionCount,
        mode: config.apiMode,
        prioritizeWeakness: config.prioritizeWeakness,
      });
      if (!session.questions.length) {
        setSessionError('Không có câu hỏi phù hợp trong phiên này. Hãy chọn bộ lọc khác.');
        return;
      }
      setActiveSession({
        mode: config.mode,
        title: config.title,
        subtitle: config.subtitle,
        hskLevel: session.hskLevel || config.hskLevel || hskLevels[0] || 1,
        exercises: session.questions.map(adaptPracticeQuestionToShared),
        backendSessionId: session.sessionId,
      });
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : 'Không thể tạo phiên luyện tập. Vui lòng thử lại.');
    } finally {
      setIsStarting(false);
    }
  };

  const startFormat = (format: PracticeFormatDefinition, available: boolean) => {
    const next = new URLSearchParams(searchParams);
    next.set('type', format.type);
    setSearchParams(next, { replace: true });
    if (!available) return;
    void createSession({ mode: 'hsk-filter', apiMode: 'random', type: format.type, hskLevel: hskFilter ?? undefined, title: format.title, subtitle: 'Luyện tập cá nhân · Ngân hàng câu hỏi' });
  };

  const startRandom = () => void createSession({
    mode: 'quick', apiMode: 'random', title: 'Luyện tập tổng hợp', subtitle: 'Luyện tập cá nhân · Ngân hàng câu hỏi',
    hskLevel: scopeHsk, prioritizeWeakness,
  });
  const startWeakArea = () => {
    if (!weakArea) return;
    void createSession({ mode: 'recommended', apiMode: 'weakness', title: `Củng cố ${weakArea.title}`, subtitle: 'Gợi ý từ kết quả luyện tập của bạn', hskLevel: weakArea.hskLevel, skill: weakArea.recommendedSkill, prioritizeWeakness: true });
  };
  const startMistakeReview = () => void createSession({
    mode: 'mistakes', apiMode: 'mistake-review', title: 'Ôn câu trả lời sai', subtitle: 'Ưu tiên các câu sai gần đây', prioritizeWeakness: true,
  });
  const startSkill = (skill: SkillCategory) => void createSession({
    mode: 'skill', apiMode: 'skill', title: `Luyện tập: ${SKILLS.find((item) => item.id === skill)?.title ?? skill}`,
    subtitle: 'Theo kỹ năng · Ngân hàng câu hỏi', hskLevel: hskFilter ?? undefined, skill, prioritizeWeakness,
  });
  const startCustom = () => void createSession({
    mode: 'hsk-filter', apiMode: 'hsk-filter', title: hskFilter ? `Luyện tập HSK ${hskFilter}` : 'Luyện tập theo bộ lọc',
    subtitle: skillFilter === 'all' ? 'Ngân hàng câu hỏi · Tổng hợp' : `Kỹ năng: ${SKILLS.find((item) => item.id === skillFilter)?.title}`,
    hskLevel: hskFilter ?? undefined, skill: skillFilter === 'all' ? undefined : skillFilter,
    difficulty: difficulty === 'ALL' ? undefined : difficulty, prioritizeWeakness,
  });

  if (activeSession) {
    return <PracticeSession
      mode={activeSession.mode} title={activeSession.title} subtitle={activeSession.subtitle}
      hskLevel={activeSession.hskLevel} exercises={activeSession.exercises} backendSessionId={activeSession.backendSessionId}
      onExit={() => { setActiveSession(null); void loadOverview(); }}
      onContinueRecommended={() => { setActiveSession(null); if (weakArea) startWeakArea(); }}
      onReviewMistakes={() => { setActiveSession(null); startMistakeReview(); }}
    />;
  }

  return (
    <main className="practice-workspace">
      <header className="practice-page-heading">
        <div><div className="practice-eyebrow"><Activity size={15} /> KHO CÂU HỎI XUẤT BẢN</div><h1>Luyện tập <span>练习</span></h1><p>Chọn kỹ năng, dạng câu hỏi hoặc luyện theo kết quả cá nhân của bạn.</p></div>
        <button className="practice-primary-action" type="button" onClick={startRandom} disabled={isLoading || isStarting || !overview?.totalPublishedQuestions}>
          {isStarting ? <LoaderCircle className="practice-spin" size={17} /> : <Shuffle size={16} />}
          {isStarting ? 'Đang tạo phiên…' : 'Bắt đầu luyện tập'}
        </button>
      </header>

      <nav className="practice-scope-nav" aria-label="Các khu vực học tập">
        <div className="practice-scope-current"><Target size={16} /><span>Luyện tập cá nhân</span></div>
        <span className="practice-scope-separator" aria-hidden="true" />
        <Link to="/homework"><BookOpen size={16} /><span>Bài tập được giao</span><ChevronRight size={14} /></Link>
        <Link to="/mock-exams"><Trophy size={16} /><span>Luyện thi HSK</span><ChevronRight size={14} /></Link>
      </nav>

      {overviewError ? <section className="practice-state practice-error" role="alert"><CircleAlert size={22} /><div><strong>Không tải được dữ liệu luyện tập</strong><p>{overviewError}</p></div><button type="button" onClick={() => setRetrySequence((value) => value + 1)}>Thử lại</button></section> : isLoading ? <div className="practice-state" role="status"><LoaderCircle className="practice-spin" size={22} /><span>Đang tải câu hỏi và kết quả luyện tập…</span></div> : !overview || overview.totalPublishedQuestions === 0 ? <div className="practice-state"><BookOpen size={23} /><strong>Chưa có câu hỏi được xuất bản</strong><span>Khi ngân hàng có câu hỏi phù hợp, bạn có thể luyện tại đây.</span></div> : <>
        <section className="practice-summary-row" aria-label="Tóm tắt dữ liệu luyện tập">
          <div><span>Câu hỏi khả dụng</span><strong>{overview.totalPublishedQuestions.toLocaleString('vi-VN')}</strong></div>
          <div><span>Cấp HSK có câu hỏi</span><strong>{formatHskRangeSummary(hskLevels)}</strong></div>
          <div><span>Câu sai cần xem lại</span><strong>{mistakeCount}</strong></div>
          <button type="button" disabled={!mistakeCount || isStarting} onClick={startMistakeReview}><RotateCcw size={15} /> Ôn câu sai <ArrowRight size={14} /></button>
        </section>

        {weakArea && <section className="practice-focus-row" aria-label="Gợi ý luyện tập cá nhân">
          <div className="practice-focus-mark"><Target size={18} /></div>
          <div className="practice-focus-copy"><span>GỢI Ý TỪ KẾT QUẢ CỦA BẠN · HSK {weakArea.hskLevel}</span><h2>{weakArea.title}</h2><p>{weakArea.reason} · {weakArea.accuracy}% đúng trong {weakArea.totalAttempts} lượt.</p></div>
          <button type="button" onClick={startWeakArea} disabled={isStarting}>{isStarting ? 'Đang chuẩn bị…' : 'Luyện điểm này'} <ArrowRight size={15} /></button>
        </section>}

        {sessionError && <div className="practice-inline-error" role="alert"><CircleAlert size={17} /><span>{sessionError}</span><button type="button" onClick={() => setSessionError(null)} aria-label="Đóng thông báo"><X size={16} /></button></div>}

        <section className="practice-filter-panel" aria-label="Bộ lọc và cấu hình phiên luyện tập">
          <div className="practice-panel-heading"><div><span className="practice-section-kicker">TÙY CHỌN PHIÊN</span><h2>Lọc câu hỏi</h2></div><span>Câu hỏi và kết quả được lấy từ máy chủ</span></div>
          <div className="practice-filter-controls">
            <label><span>Cấp độ HSK</span><select value={hskFilter ?? ''} onChange={(event) => setHskFilter(event.target.value ? Number(event.target.value) : null)}><option value="">Tất cả cấp độ</option>{hskLevels.map((level) => <option value={level} key={level}>HSK {level} · {overview.publishedByHsk[level] ?? 0} câu</option>)}</select></label>
            <label><span>Kỹ năng</span><select value={skillFilter} onChange={(event) => setSkillFilter(event.target.value as SkillCategory | 'all')}><option value="all">Tất cả kỹ năng</option>{SKILLS.filter((skill) => (overview.publishedBySkill[skill.id] ?? 0) > 0).map((skill) => <option value={skill.id} key={skill.id}>{skill.title} · {overview.publishedBySkill[skill.id]}</option>)}</select></label>
            <label><span>Độ khó</span><select value={difficulty} onChange={(event) => setDifficulty(event.target.value as typeof difficulty)}><option value="ALL">Mọi độ khó</option><option value="EASY">Dễ</option><option value="MEDIUM">Trung bình</option><option value="HARD">Khó</option></select></label>
            <label><span>Số câu</span><select value={questionCount} onChange={(event) => setQuestionCount(Number(event.target.value))}>{[5, 10, 15, 20].map((count) => <option value={count} key={count}>{count} câu</option>)}</select></label>
          </div>
          <div className="practice-filter-actions"><label className="practice-priority-toggle"><input type="checkbox" checked={prioritizeWeakness} onChange={(event) => setPrioritizeWeakness(event.target.checked)} /><span>Ưu tiên kỹ năng còn yếu theo dữ liệu làm bài</span></label><button type="button" onClick={startCustom} disabled={isStarting}>{isStarting ? 'Đang tạo phiên…' : 'Luyện theo bộ lọc'} <ArrowRight size={15} /></button></div>
        </section>

        <section className="practice-format-section" aria-labelledby="practice-formats-title">
          <div className="practice-section-heading"><div><span className="practice-section-kicker">NGÂN HÀNG CÂU HỎI</span><h2 id="practice-formats-title">Chọn dạng bài</h2></div><span>Trạng thái và số lượng cập nhật theo HSK đã chọn</span></div>
          <div className="practice-format-list">{formatAvailability.map(({ format, availability }) => {
            const Icon = FORMAT_ICONS[format.type] ?? BookOpen;
            const active = format.type === selectedType;
            return <article key={format.type} className={`practice-format-row ${availability.isAvailable ? '' : 'is-unavailable'} ${active ? 'is-selected' : ''}`} data-format-type={format.type} data-available={availability.isAvailable}>
              <span className="practice-format-icon"><Icon size={18} /></span><div className="practice-format-copy"><h3>{format.title}</h3><p>{format.description}</p></div><div className="practice-format-availability"><strong>{availability.count}</strong><span>{availability.isAvailable ? `câu · HSK ${hskFilter ?? availability.availableHskLevels.join(', ')}` : availability.statusLabel}</span></div>
              <button type="button" aria-label={availability.isAvailable ? `Bắt đầu: ${format.title}` : `${format.title}: ${availability.statusLabel}`} disabled={!availability.isAvailable || isStarting} onClick={() => startFormat(format, availability.isAvailable)}>{availability.isAvailable ? <><span>Bắt đầu</span><ArrowRight size={15} /></> : <span>Chưa khả dụng</span>}</button>
            </article>;
          })}</div>
        </section>

        <section className="practice-skills-section" aria-labelledby="practice-skills-title"><div className="practice-section-heading"><div><span className="practice-section-kicker">LUYỆN THEO CHỦ ĐIỂM</span><h2 id="practice-skills-title">Kỹ năng</h2></div><span>Chỉ hiện kỹ năng có câu hỏi xuất bản</span></div><div className="practice-skill-list">{SKILLS.filter((skill) => (overview.publishedBySkill[skill.id] ?? 0) > 0).map((skill) => <button key={skill.id} type="button" onClick={() => startSkill(skill.id)} disabled={isStarting}><span lang="zh">{skill.hanzi}</span><strong>{skill.title}</strong><small>{overview.publishedBySkill[skill.id]} câu</small><ArrowRight size={15} /></button>)}</div></section>

        {((overview.skillStats?.length ?? 0) > 0 || (overview.hskStats?.length ?? 0) > 0 || (overview.grammarStats?.length ?? 0) > 0) && <section className="practice-analytics" aria-labelledby="practice-analytics-title"><div className="practice-section-heading"><div><span className="practice-section-kicker">THỐNG KÊ CÁ NHÂN</span><h2 id="practice-analytics-title">Kết quả theo kỹ năng và cấp độ</h2></div><span>Từ các lượt làm bài đã ghi nhận</span></div><div className="practice-analytics-grid">{[{ title: 'Kỹ năng', items: overview.skillStats ?? [] }, { title: 'HSK', items: overview.hskStats ?? [] }, { title: 'Ngữ pháp', items: overview.grammarStats ?? [] }].filter((group) => group.items.length > 0).map((group) => <div className="practice-analytics-group" key={group.title}><h3>{group.title}</h3>{group.items.slice(0, 5).map((bucket) => <div className="practice-analytics-item" key={bucket.key}><div><span>{bucket.label}</span><strong>{Math.round(bucket.accuracy)}%</strong></div><small>{bucket.correctCount} / {bucket.totalAttempts} câu đúng</small><span className="practice-accuracy-track"><i style={{ width: `${Math.min(100, Math.max(0, bucket.accuracy))}%` }} /></span></div>)}</div>)}</div></section>}

        <section className="practice-history-section" aria-labelledby="practice-history-title"><div className="practice-section-heading"><div><span className="practice-section-kicker">DỮ LIỆU CÁ NHÂN</span><h2 id="practice-history-title"><History size={17} /> Lịch sử luyện tập</h2></div><span>8 phiên gần nhất</span></div>{history.length ? <div className="practice-history-list">{history.map((item) => <article key={item.sessionId}><span className={`practice-history-status ${item.status === 'COMPLETED' ? 'is-complete' : ''}`}>{item.status === 'COMPLETED' ? <Check size={14} /> : <Clock3 size={14} />}</span><div className="practice-history-main"><strong>{item.hskLevel ? `HSK ${item.hskLevel}` : 'Tổng hợp'} · {item.skill ? SKILLS.find((skill) => skill.id === item.skill)?.title ?? item.skill : 'Nhiều kỹ năng'}</strong><span>{new Date(item.startedAt).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' })}</span></div><div className="practice-history-score"><strong>{item.status === 'COMPLETED' ? `${Math.round(item.accuracy)}%` : 'Đang làm'}</strong><span>{item.status === 'COMPLETED' ? `${item.correctCount}/${item.totalQuestions} câu` : `${item.totalQuestions} câu`}</span></div><div className="practice-history-xp">{item.status === 'COMPLETED' ? `+${item.xpAwarded} XP` : 'Chưa nộp'}</div></article>)}</div> : <div className="practice-history-empty"><History size={21} /><span>Bạn chưa có phiên luyện tập nào được ghi nhận.</span></div>}</section>
      </>}
    </main>
  );
};
