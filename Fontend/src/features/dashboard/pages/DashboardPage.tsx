import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  Languages,
  Clock,
  Flame,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Volume2,
  CheckCircle2,
  Bookmark,
  Sparkles,
} from 'lucide-react';
import { useLearningState, HSK_CURRICULUM } from '../../learning';
import { learningApiService } from '../../learning/services/learning-api.service';
import { HSKLevel, ProgressBar } from '../../../design-system';
import { useCurrentStudent } from '../../auth/services/student-identity.adapter';
import { useAuthContext } from '../../auth/context/AuthContext';
import { getDashboardDecorationUrls } from '../dashboard-assets';
import { learningCompanionService, safeCompanionRoute, type LearningCompanionResponse } from '../learning-companion.service';
import '../dashboard.css';

export interface DashboardProps {
  onStartReviewSession?: () => void;
  onOpenVocabulary?: () => void;
  onOpenLesson?: (lessonId?: string | number) => void;
  onOpenAITutor?: (mode?: 'chat' | 'live') => void;
}

export const DashboardPage: React.FC<DashboardProps> = ({
  onStartReviewSession,
  onOpenVocabulary,
  onOpenLesson,
}) => {
  const navigate = useNavigate();
  const currentStudent = useCurrentStudent();
  const { user, isAuthenticated } = useAuthContext();
  const studentName = (isAuthenticated && user?.fullName) || currentStudent?.studentName || currentStudent?.student?.fullName || 'Học viên';

  const {
    currentHskLevel,
    currentLesson,
    xpTotal,
    streakDays,
    dueVocabCount,
    dailyGoal,
    startLesson,
    state: learningState,
  } = useLearningState();

  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [dailyVocabSlides, setDailyVocabSlides] = useState<
    Array<{
      id: string;
      hanzi: string;
      pinyin: string;
      meaning: string;
      hskLevel: number;
      example?: string | null;
      exampleMeaning?: string | null;
    }>
  >([]);
  const [vocabSlideIndex, setVocabSlideIndex] = useState(0);
  const [isVocabLoading, setIsVocabLoading] = useState(true);
  const [vocabError, setVocabError] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [checkInMessage, setCheckInMessage] = useState<string | null>(null);
  const [checkedInOverride, setCheckedInOverride] = useState(false);
  const [companion, setCompanion] = useState<LearningCompanionResponse | null>(null);
  const [companionLoading, setCompanionLoading] = useState(true);
  const [companionError, setCompanionError] = useState<string | null>(null);
  const [companionRetry, setCompanionRetry] = useState(0);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setCompanion(null); setCompanionLoading(false); setCompanionError(null);
      return;
    }
    const controller = new AbortController();
    setCompanion(null); setCompanionLoading(true); setCompanionError(null);
    learningCompanionService.getRecommendations(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        const recommendations = (Array.isArray(response.recommendations) ? response.recommendations : [])
          .filter((item) => item && typeof item.title === 'string' && typeof item.reason === 'string')
          .map((item) => ({ ...item, targetRoute: safeCompanionRoute(item.targetRoute) }))
          .filter((item): item is typeof item & { targetRoute: string } => Boolean(item.targetRoute))
          .sort((a, b) => a.priority - b.priority)
          .slice(0, 3);
        setCompanion({ ...response, recommendations });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setCompanionError(error instanceof Error ? error.message : 'Không tải được gợi ý học tập.');
      })
      .finally(() => { if (!controller.signal.aborted) setCompanionLoading(false); });
    return () => controller.abort();
  }, [companionRetry, isAuthenticated, user?.id]);

  useEffect(() => {
    let active = true;
    void learningApiService.getRandomDailyVocabularies(5)
      .then((items) => {
        if (!active) return;
        setDailyVocabSlides(items);
        setVocabSlideIndex(0);
        setVocabError(false);
      })
      .catch(() => {
        if (active) setVocabError(true);
      })
      .finally(() => {
        if (active) setIsVocabLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const [todayVietnamStr] = useState(() => {
    const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
    return vn.toISOString().slice(0, 10);
  });

  const isCheckedInToday = checkedInOverride || (learningState.rewardedEventIds ?? []).includes(`CHECK_IN_${todayVietnamStr}`);

  const handleDailyCheckIn = async () => {
    if (isCheckingIn || isCheckedInToday) return;
    setIsCheckingIn(true);
    setCheckInMessage(null);
    const res = await learningApiService.checkInToday();
    setIsCheckingIn(false);
    if (res) {
      setCheckedInOverride(true);
      setCheckInMessage(
        res.alreadyCheckedIn
          ? 'Bạn đã điểm danh hôm nay rồi!'
          : `Điểm danh thành công! +${res.xpAwarded} XP (Chuỗi ${res.streakDays} ngày)`
      );
    } else {
      setCheckInMessage('Chưa thể điểm danh lúc này. Vui lòng thử lại sau.');
    }
  };

  // 1. Continue Learning Handler
  const handleContinueLesson = () => {
    if (!currentLesson) {
      navigate('/learning-path?mode=hsk');
      return;
    }
    startLesson(currentLesson.id);
    if (onOpenLesson) onOpenLesson(currentLesson.id);
    else navigate(`/lesson?id=${currentLesson.id}`);
  };

  // 2. SRS Vocabulary Review Handler
  const handleStartReview = () => {
    if (onStartReviewSession) {
      onStartReviewSession();
    } else if (onOpenVocabulary) {
      onOpenVocabulary();
    } else {
      navigate('/vocabulary?mode=flashcard');
    }
  };

  // 3. Pronounce Today's Word
  const handlePlayVocabAudio = (text: string) => {
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-CN';
        utterance.rate = 0.85;
        utterance.onstart = () => setIsPlayingAudio(true);
        utterance.onend = () => setIsPlayingAudio(false);
        utterance.onerror = () => setIsPlayingAudio(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsPlayingAudio(false);
      }
    }
  };

  // Lesson step progress from real state
  const lessonProgressRecord = currentLesson ? learningState.lessonProgress[currentLesson.id] : undefined;

  const currentStep = lessonProgressRecord?.currentStepIndex ?? 0;
  const isCompleted = lessonProgressRecord?.status === 'COMPLETED';
  const totalSteps = currentLesson ? 6 : 0;
  const progressPercent = isCompleted
    ? 100
    : totalSteps > 0 ? Math.min(100, Math.round(((currentStep + 1) / totalSteps) * 100)) : 0;

  // Real HSK progress computed from live SQL hskProgress (or curriculum/lessonProgress fallback)
  const hskProgressMap = useMemo(() => {
    const map: Record<number, { completedCount: number; totalCount: number; percent: number; isComingSoon?: boolean }> = {};
    const serverByLevel = new Map<number, (typeof learningState.hskProgress extends Array<infer T> | undefined ? T : never)>();
    if (Array.isArray(learningState.hskProgress)) {
      learningState.hskProgress.forEach((item) => {
        if (item && typeof item.hskLevel === 'number') {
          serverByLevel.set(item.hskLevel, item);
        }
      });
    }

    const completedSet = new Set(
      (learningState.completedLessonIds || []).map((id) => id.toLowerCase())
    );
    Object.entries(learningState.lessonProgress || {}).forEach(([k, v]) => {
      if (v?.status === 'COMPLETED') {
        completedSet.add(k.toLowerCase());
      }
    });

    [1, 2, 3, 4, 5, 6].forEach((lvl) => {
      const serverEntry = serverByLevel.get(lvl);
      const curLevel = HSK_CURRICULUM[lvl];

      if (serverEntry && serverEntry.totalLessons > 0) {
        map[lvl] = {
          completedCount: serverEntry.completedLessons,
          totalCount: serverEntry.totalLessons,
          percent: serverEntry.percent,
          isComingSoon: serverEntry.isComingSoon,
        };
        return;
      }

      if (!curLevel) {
        map[lvl] = { completedCount: 0, totalCount: 0, percent: 0 };
        return;
      }
      const lessons = curLevel.units.flatMap((u) => u.lessons);
      const completedCount = lessons.filter((l) => {
        return completedSet.has(l.id.toLowerCase()) || Boolean(l.dbId && completedSet.has(l.dbId.toLowerCase()));
      }).length;
      const totalCount = curLevel.totalLessons || lessons.length;
      const percent = totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;
      map[lvl] = { completedCount, totalCount, percent, isComingSoon: curLevel.isComingSoon };
    });
    return map;
  }, [learningState.hskProgress, learningState.lessonProgress, learningState.completedLessonIds]);

  const activeVocabSlide = dailyVocabSlides[vocabSlideIndex] ?? null;
  const decorationUrls = getDashboardDecorationUrls(import.meta.env.BASE_URL || '/');

  return (
    <main
      className="student-dashboard-page student-dashboard-v2"
      style={{
        '--bg-hero-landscape': decorationUrls.hero,
        '--bg-sidebar-landscape': decorationUrls.sidebar,
      } as React.CSSProperties}
    >
      <header className="dashboard-welcome">
        <div>
          <p className="dashboard-eyebrow">TỔNG QUAN HỌC TẬP · HSK {currentHskLevel}</p>
          <h1>Chào {studentName}</h1>
          <p className="dashboard-welcome-copy">Tiếp tục từ nơi bạn đã dừng lại.</p>
        </div>
        <button type="button" className="dashboard-primary-action" onClick={handleContinueLesson}>
          <Play size={16} />
          {currentLesson ? `Tiếp tục bài ${currentLesson.lessonNumber}` : 'Chọn lộ trình học'}
          <ArrowRight size={16} />
        </button>
      </header>
      <section className="dashboard-summary" aria-label="Tóm tắt học tập">
        <article className="dashboard-summary-item"><span className="dashboard-summary-icon"><Flame size={18} /></span><div><span className="dashboard-summary-label">Chuỗi ngày học</span><strong>{streakDays} ngày</strong></div></article>
        <article className="dashboard-summary-item"><span className="dashboard-summary-icon"><Bookmark size={18} /></span><div><span className="dashboard-summary-label">Từ cần ôn</span><strong>{dueVocabCount}</strong></div><button type="button" className="dashboard-text-action" onClick={handleStartReview}>Ôn tập <ArrowRight size={14} /></button></article>
        <article className="dashboard-summary-item"><span className="dashboard-summary-icon"><Clock size={18} /></span><div><span className="dashboard-summary-label">Mục tiêu hôm nay</span><strong>{dailyGoal.currentMinutes}/{dailyGoal.targetMinutes} phút</strong></div></article>
        <article className="dashboard-summary-item"><span className="dashboard-summary-icon"><Languages size={18} /></span><div><span className="dashboard-summary-label">Kinh nghiệm</span><strong>{xpTotal} XP</strong></div></article>
      </section>
      <section className="dashboard-companion" aria-labelledby="dashboard-companion-title">
        <div className="dashboard-companion-heading">
          <span className="dashboard-companion-mark" aria-hidden="true"><Sparkles size={17} /></span>
          <div>
            <p className="dashboard-eyebrow">GỢI Ý THEO TIẾN ĐỘ CỦA BẠN</p>
            <h2 id="dashboard-companion-title">Bước học tiếp theo</h2>
          </div>
          <button type="button" className="dashboard-text-action" onClick={() => navigate('/ai-tutor')}>
            Hỏi trợ giảng <ArrowRight size={14} />
          </button>
        </div>
        {companionLoading ? <p className="dashboard-companion-empty" role="status">Đang tải gợi ý từ tiến độ học tập…</p> : companionError ? <div className="dashboard-companion-error" role="alert"><span>{companionError}</span><button type="button" onClick={() => setCompanionRetry(value => value + 1)}>Thử lại</button></div> : companion?.recommendations.length ? (
          <>
          <div className="dashboard-companion-summary"><strong>{companion.greeting}</strong><p>{companion.adviceSummary}</p><small>{companion.source === 'RULE_BASED' ? 'Gợi ý dựa trên tiến độ học tập của bạn.' : companion.aiEnhanced ? 'Trợ lý đã diễn đạt gợi ý từ dữ liệu học tập của bạn.' : 'Gợi ý dựa trên dữ liệu học tập.'}</small></div>
          <ol className="dashboard-companion-list">
            {companion.recommendations.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => navigate(item.targetRoute)}>
                  <span className="dashboard-companion-copy">
                    <strong>{item.title}</strong>
                    <span>{item.reason}</span>
                  </span>
                  <span className="dashboard-companion-action">Mở <ArrowRight size={13} /></span>
                </button>
              </li>
            ))}
          </ol>
          </>
        ) : <div className="dashboard-companion-summary"><strong>{companion?.greeting || 'Chưa có gợi ý học tập'}</strong><p>{companion?.adviceSummary || 'Tiếp tục học theo lộ trình của bạn.'}</p><small>{companion?.source === 'RULE_BASED' ? 'Gợi ý dựa trên tiến độ học tập của bạn.' : ''}</small></div>}
      </section>
      <div className="dashboard-content-grid">
        <div className="dashboard-main-column">
          <section className="dashboard-panel dashboard-current-lesson" aria-labelledby="dashboard-current-title">
            <div className="dashboard-panel-heading"><div><p className="dashboard-eyebrow">LỘ TRÌNH CỦA BẠN</p><h2 id="dashboard-current-title">{currentLesson ? 'Bài học đang tiếp tục' : 'Bắt đầu hành trình học'}</h2></div><button type="button" className="dashboard-text-action" onClick={() => navigate('/learning-path?mode=hsk')}>Xem lộ trình <ArrowRight size={14} /></button></div>
            {currentLesson ? (
              <div className="dashboard-lesson-row">
                <div className="dashboard-lesson-hanzi" lang="zh">{currentLesson.hanzi.slice(0, 1)}</div>
                <div className="dashboard-lesson-info"><div className="dashboard-lesson-meta">HSK {currentLesson.hskLevel} <span>·</span> Bài {currentLesson.lessonNumber}</div><h3 lang="zh">{currentLesson.hanzi}</h3><p>{currentLesson.pinyin} <span>·</span> {currentLesson.meaning}</p><div className="dashboard-progress-line"><ProgressBar value={progressPercent} showPercentage={false} /></div></div>
                <span className="dashboard-progress-label">{isCompleted ? 'Hoàn thành' : `${progressPercent}%`}</span>
              </div>
            ) : (
              <div className="dashboard-empty-inline"><BookOpen size={20} /><p>Chưa có bài học đang thực hiện. Chọn cấp độ để xem các bài học khả dụng.</p><button type="button" className="dashboard-secondary-action" onClick={() => navigate('/learning-path?mode=hsk')}>Khám phá lộ trình</button></div>
            )}
          </section>
          <section className="dashboard-panel" aria-labelledby="dashboard-hsk-title">
            <div className="dashboard-panel-heading"><div><p className="dashboard-eyebrow">GIÁO TRÌNH</p><h2 id="dashboard-hsk-title">Tiến độ HSK</h2></div><button type="button" className="dashboard-text-action" onClick={() => navigate('/learning-path?mode=hsk')}>Tất cả cấp độ <ArrowRight size={14} /></button></div>
            <div className="dashboard-hsk-list">
              {[1, 2, 3, 4, 5, 6].map((level) => {
                const progress = hskProgressMap[level];
                const course = HSK_CURRICULUM[level];
                const upcoming = Boolean(progress?.isComingSoon ?? course?.isComingSoon ?? level >= 5);
                return <button key={level} type="button" className={`dashboard-hsk-row ${level === currentHskLevel ? 'is-current' : ''}`} onClick={() => navigate(`/learning-path?mode=hsk&level=${level}`)}><span className="dashboard-hsk-level"><HSKLevel level={level as 1 | 2 | 3 | 4 | 5 | 6} /></span><span className="dashboard-hsk-name">{course?.vietnameseName ?? `HSK ${level}`}</span><span className="dashboard-hsk-track"><span style={{ width: `${progress?.percent ?? 0}%` }} /></span><span className="dashboard-hsk-count">{upcoming ? 'Sắp ra mắt' : `${progress?.completedCount ?? 0}/${progress?.totalCount ?? 0} bài`}</span><ChevronRight size={16} aria-hidden="true" /></button>;
              })}
            </div>
          </section>
        </div>
        <aside className="dashboard-side-column" aria-label="Học tập hôm nay">
          <section className="dashboard-panel dashboard-goal-panel" aria-labelledby="dashboard-goal-title">
            <div className="dashboard-panel-heading compact"><div><p className="dashboard-eyebrow">HÔM NAY</p><h2 id="dashboard-goal-title">Mục tiêu học tập</h2></div>{dailyGoal.isGoalMet && <CheckCircle2 size={18} aria-label="Đã hoàn thành mục tiêu" />}</div>
            <div className="dashboard-goal-value"><strong>{dailyGoal.currentMinutes}</strong><span> / {dailyGoal.targetMinutes} phút</span></div>
            <ProgressBar value={dailyGoal.minutesPercent} showPercentage={false} />
            <p className="dashboard-muted-copy">{dailyGoal.isGoalMet ? 'Bạn đã hoàn thành mục tiêu hôm nay.' : `Còn ${Math.max(0, dailyGoal.targetMinutes - dailyGoal.currentMinutes)} phút để đạt mục tiêu.`}</p>
            <button type="button" className="dashboard-checkin-action" disabled={isCheckedInToday || isCheckingIn} onClick={() => void handleDailyCheckIn()}>{isCheckedInToday ? 'Đã điểm danh hôm nay' : isCheckingIn ? 'Đang điểm danh…' : 'Điểm danh hôm nay'}</button>
            {checkInMessage && <p className="dashboard-feedback" role="status">{checkInMessage}</p>}
          </section>
          <section className="dashboard-panel dashboard-vocabulary-panel" aria-labelledby="dashboard-vocab-title" data-testid="dashboard-vocab-slideshow">
            <div className="dashboard-panel-heading compact"><div><p className="dashboard-eyebrow">MỖI NGÀY MỘT TỪ</p><h2 id="dashboard-vocab-title">Từ vựng</h2></div><div className="dashboard-vocab-controls">{dailyVocabSlides.length > 1 && <><button type="button" aria-label="Từ trước" onClick={() => setVocabSlideIndex((index) => (index - 1 + dailyVocabSlides.length) % dailyVocabSlides.length)}><ChevronLeft size={16} /></button><button type="button" aria-label="Từ tiếp theo" onClick={() => setVocabSlideIndex((index) => (index + 1) % dailyVocabSlides.length)}><ChevronRight size={16} /></button></>}<Volume2 size={17} aria-hidden="true" /></div></div>
            {isVocabLoading ? <div className="dashboard-vocab-state" role="status">Đang tải từ vựng…</div> : vocabError ? <div className="dashboard-vocab-state" role="alert">Không tải được từ vựng. Bạn có thể thử lại trong Sổ từ vựng.</div> : activeVocabSlide ? <div className="dashboard-vocab-entry"><span className="dashboard-vocab-hanzi" lang="zh">{activeVocabSlide.hanzi}</span><span className="dashboard-vocab-pinyin">{activeVocabSlide.pinyin}</span><span className="dashboard-vocab-meaning">{activeVocabSlide.meaning}</span><button type="button" className="dashboard-speech-action" onClick={() => handlePlayVocabAudio(activeVocabSlide.hanzi)} aria-label="Nghe phát âm từ vựng"><Volume2 size={15} />{isPlayingAudio ? 'Đang phát' : 'Nghe phát âm'}</button></div> : <div className="dashboard-vocab-state">Chưa có từ vựng để hiển thị.</div>}
            <button type="button" className="dashboard-secondary-action full-width" onClick={handleStartReview}>Mở sổ từ vựng <ArrowRight size={14} /></button>
          </section>
        </aside>
      </div>
    </main>
  );
};

export default DashboardPage;

