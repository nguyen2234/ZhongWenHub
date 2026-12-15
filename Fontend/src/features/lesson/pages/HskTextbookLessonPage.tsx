import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Award, BookOpen, BookText, Bookmark, BookmarkCheck,
  Check, CheckCircle2, Clock3, Eye, EyeOff, Languages, LoaderCircle,
  MessageCircle, Play, RotateCcw, Volume2,
} from 'lucide-react';
import {
  hskTextbookService,
  type HskTextbookData,
  type TextbookVocabulary,
} from '../services/hsk-textbook.service';
import { LessonPracticeModal } from '../components/LessonPracticeModal';
import { ReadingPassageCard } from '../components/ReadingPassageCard';
import { useLearningState } from '../../learning';
import { learningEventService } from '../../learning/services/learning-event.service';
import { useAuthContext } from '../../auth/context/AuthContext';
import { useAITutor } from '../../ai-tutor/context/AITutorContext';
import { Button } from '../../../design-system';
import { pronunciationPlayback } from '../audio-playback';
import { getPublishedCurriculum, type CurriculumTopicData } from '../../learning-path/services/published-curriculum.service';
import { getPublishedLessonNeighbors } from '../services/published-lesson-navigation';
import './student-lesson-studio.css';

const playChineseTTS = (text: string, audioUrl?: string): Promise<void> => new Promise((resolve) =>
  pronunciationPlayback.play({ key: `hsk-textbook:${text}:${audioUrl ?? ''}`, text, audioUrl, onFinished: resolve })
);

const LessonSectionTitle = ({ number, title, detail }: { number: string; title: string; detail?: string }) => (
  <header className="lesson-studio-section-title">
    <span>{number}</span>
    <div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>
  </header>
);

export const HskTextbookLessonPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { lessonId: routeLessonId } = useParams<{ lessonId?: string }>();
  const requestedId = routeLessonId || new URLSearchParams(location.search).get('id');
  const {
    state: learningState, startLesson, completeLesson, completedLessonIds,
    addVocabularyWord, isVocabularySaved, streakDays,
  } = useLearningState();
  const { setContext, clearContext } = useAITutor();
  const { user } = useAuthContext();
  const activeLessonId = requestedId || learningState.currentLessonId || '';
  const [data, setData] = useState<HskTextbookData | null>(null);
  const [navigation, setNavigation] = useState<{ level: number; topics: CurriculumTopicData[] } | null>(null);
  const [navigationError, setNavigationError] = useState(false);
  const [navigationRetry, setNavigationRetry] = useState(0);
  const currentLevel = data?.hskLevel;
  useEffect(() => {
    if (!currentLevel) return;
    const controller = new AbortController();
    setNavigationError(false);
    void getPublishedCurriculum(currentLevel, controller.signal).then((topics) => {
      if (!controller.signal.aborted) setNavigation({ level: currentLevel, topics });
    }).catch(() => { if (!controller.signal.aborted) setNavigationError(true); });
    return () => controller.abort();
  }, [currentLevel, navigationRetry]);
  const neighbors = navigation && navigation.level === currentLevel && data
    ? getPublishedLessonNeighbors(navigation.topics, data.sourceLessonId || activeLessonId)
    : null;
  const [error, setError] = useState<{ lessonId: string; message: string } | null>(null);
  const errorMessage = error?.lessonId === activeLessonId ? error.message : null;
  const loading = Boolean(activeLessonId && data?.lessonId !== activeLessonId && !errorMessage);
  const [activeSection, setActiveSection] = useState('overview');
  useEffect(() => () => pronunciationPlayback.stop(), []);
  const [readingProgress, setReadingProgress] = useState(0);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [practiceStep, setPracticeStep] = useState(0);
  const [savedWords, setSavedWords] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);
  const practiceTrigger = useRef<HTMLButtonElement>(null);
  const trackedSections = useRef(new Set<string>());
  const [behaviorRevision, setBehaviorRevision] = useState(0);
  useLayoutEffect(() => {
    const pane = document.querySelector<HTMLElement>('.student-main-scroll');
    if (pane) pane.scrollTop = 0;
    else window.scrollTo(0, 0);
    pronunciationPlayback.stop();
    setActiveSection('overview');
    setReadingProgress(0);
    setPracticeOpen(false);
  }, [activeLessonId]);
  const learningBehavior = useMemo(() => {
    const behavior = learningEventService.generateBehaviorSummary(undefined, user?.id);
    return {
      totalAttempts: behavior.totalAttempts,
      ...(behavior.accuracyRate === null ? {} : { accuracyPercent: Math.round(behavior.accuracyRate * 100) }),
      hintUsageCount: behavior.hintUsageCount,
      activeLearningMinutes: Math.round(behavior.activeLearningTimeMs / 60000),
      textbookSectionViews: behavior.textbookSectionViews,
      textbookAudioPlays: behavior.textbookAudioPlays,
      vocabularySaves: behavior.vocabularySaves,
    };
  }, [behaviorRevision, user?.id]);
  const refreshBehaviorContext = useCallback(() => setBehaviorRevision((revision) => revision + 1), []);
  useEffect(() => { if (user?.id) learningEventService.setStudentId(user.id); }, [user?.id]);

  useEffect(() => {
    let cancelled = false;
    if (!activeLessonId) return () => { cancelled = true; };
    hskTextbookService.getTextbookLesson(activeLessonId).then((result) => {
      if (cancelled) return;
      setData(result);
      startLesson(activeLessonId);
    }).catch((reason: unknown) => {
      if (!cancelled) setError({
        lessonId: activeLessonId,
        message: reason instanceof Error ? reason.message : 'Không thể tải nội dung bài học.',
      });
    });
    return () => { cancelled = true; };
  }, [activeLessonId, startLesson]);

  useEffect(() => {
    if (!data) return;
    learningEventService.setStudentId(user?.id || 'student-local-anon');
    learningEventService.startSession(data.lessonId, data.hskLevel);
    trackedSections.current.clear();
    return () => learningEventService.pauseSession('lesson_closed');
  }, [data, user?.id]);

  useEffect(() => {
    if (!data || practiceOpen) return;
    setContext({
      source: 'lesson', hskLevel: data.hskLevel, lessonId: data.lessonId,
      lessonTitle: `${data.titleZh} (${data.titleVi})`, currentStep: activeSection,
      grammarPoints: data.grammars.map((item) => item.title).filter(Boolean).slice(0, 5),
      vocabularyIds: data.vocabularies.map((item) => String(item.id)).slice(0, 8),
      learningBehavior,
    });
    return () => clearContext();
  }, [data, activeSection, practiceOpen, learningBehavior, setContext, clearContext]);

  const isCompleted = completedLessonIds.includes(activeLessonId);
  const sections = useMemo(() => [
    { id: 'overview', label: 'Tổng quan' },
    ...(data?.vocabularies.length ? [{ id: 'vocabulary', label: 'Từ vựng' }] : []),
    ...(data?.grammars.length ? [{ id: 'grammar', label: 'Ngữ pháp' }] : []),
    ...(data?.dialogue.lines.length ? [{ id: 'dialogue', label: 'Hội thoại' }] : []),
    ...(data?.readingPassage ? [{ id: 'reading', label: 'Bài đọc' }] : []),
    ...(data?.playerLessonData.exercises.length || data?.playerLessonData.quiz.length ? [{ id: 'practice', label: 'Luyện tập' }] : []),
    { id: 'complete', label: 'Kết quả' },
  ], [data]);

  useEffect(() => {
    const nodes = sections.map(({ id }) => document.getElementById(id)).filter((node): node is HTMLElement => !!node);
    if (!nodes.length) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const sectionId = entry.target.id;
        setActiveSection(sectionId);
        if (!trackedSections.current.has(sectionId) && data) {
          trackedSections.current.add(sectionId);
          learningEventService.trackTextbookSectionViewed(sectionId, data.hskLevel);
          refreshBehaviorContext();
        }
      });
    }, { rootMargin: '-15% 0px -65% 0px' });
    nodes.forEach((node) => observer.observe(node));
    // StudentLayout scrolls its main pane, not the browser window. Read progress
    // from that pane so the indicator responds to the actual lesson scroll.
    const scrollContainer = document.querySelector<HTMLElement>('.student-main-scroll');
    const updateProgress = () => {
      const scrollTop = scrollContainer?.scrollTop ?? window.scrollY;
      const scrollHeight = scrollContainer?.scrollHeight ?? document.documentElement.scrollHeight;
      const clientHeight = scrollContainer?.clientHeight ?? window.innerHeight;
      const max = scrollHeight - clientHeight;
      setReadingProgress(max > 0 ? Math.min(100, Math.max(0, (scrollTop / max) * 100)) : 0);
    };
    const scrollTarget: HTMLElement | Window = scrollContainer ?? window;
    scrollTarget.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();
    return () => { observer.disconnect(); scrollTarget.removeEventListener('scroll', updateProgress); };
  }, [sections, data, refreshBehaviorContext]);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveSection(id);
  };
  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  };
  const saveWord = useCallback((word: TextbookVocabulary) => {
    const key = String(word.id);
    if (savedWords[key] ?? isVocabularySaved(word.hanzi)) {
      showToast('Từ này đã nằm trong danh sách ôn tập.');
      return;
    }
    addVocabularyWord({ vocabularyId: `vocab-${word.id}`, hanzi: word.hanzi, pinyin: word.pinyin,
      meaning: word.meaning, hskLevel: word.hskLevel || data?.hskLevel || 1,
      source: `HSK ${data?.hskLevel || 1} · Bài ${data?.lessonNumber || 1}` });
    learningEventService.trackVocabularySaved(String(word.id), word.hanzi);
    refreshBehaviorContext();
    setSavedWords((previous) => ({ ...previous, [key]: true }));
    showToast('Đã lưu vào danh sách ôn tập.');
  }, [savedWords, isVocabularySaved, addVocabularyWord, data, refreshBehaviorContext]);

  const playLessonAudio = (text: string, audioUrl?: string) => {
    if (data) {
      learningEventService.trackTextbookAudioPlayed(data.hskLevel, activeSection);
      refreshBehaviorContext();
    }
    return playChineseTTS(text, audioUrl);
  };

  const playDialogue = () => {
    const lines = data?.dialogue.lines || [];
    if (!lines.length) return;
    if (data?.dialogue.audioUrl) {
      void playLessonAudio(lines.map((line) => line.hanzi).join(' '), data.dialogue.audioUrl);
      showToast('Đang phát hội thoại.');
      return;
    }
    void (async () => {
      for (const line of lines) await playLessonAudio(line.hanzi, line.audioUrl);
    })();
    showToast('Đang phát hội thoại.');
  };
  const nextLesson = () => {
    const nextId = neighbors?.next;
    navigate(nextId ? `/lesson?id=${encodeURIComponent(nextId)}` : '/learning-path?mode=hsk');
  };
  const previousLesson = () => {
    const previousId = neighbors?.previous;
    if (previousId) navigate(`/lesson?id=${encodeURIComponent(previousId)}`);
  };
  const finishPractice = (score: number, total: number, xp: number) => {
    if (!data) return;
    completeLesson({ lessonId: activeLessonId, quizScore: score, totalQuizQuestions: total, xpEarned: xp || data.xpReward });
    learningEventService.completeSession(score, total, xp || data.xpReward);
    refreshBehaviorContext();
    showToast(`Bài học đã hoàn thành · +${xp || data.xpReward} XP`);
    scrollToSection('complete');
  };

  if (!activeLessonId) return <div className="lesson-studio-state lesson-studio-state-error" role="status">
    <BookOpen size={24} /><h1>Chọn bài học để bắt đầu</h1><p>Chọn một bài học trong giáo trình để xem học liệu và các hoạt động đã được phát hành.</p>
    <Button variant="outline" onClick={() => navigate('/learning-path?mode=hsk')}><ArrowLeft size={16} />Về giáo trình</Button>
  </div>;
  if (loading) return <div className="lesson-studio-state" role="status"><LoaderCircle className="lesson-studio-spin" /><span>Đang tải bài học…</span></div>;
  if (errorMessage || !data) return <div className="lesson-studio-state lesson-studio-state-error" role="alert">
    <BookOpen size={24} /><h1>{activeLessonId ? 'Không thể mở bài học' : 'Chọn bài học để bắt đầu'}</h1>
    <p>{errorMessage || 'Nội dung bài học hiện chưa khả dụng.'}</p>
    <div><Button variant="outline" onClick={() => navigate('/learning-path?mode=hsk')}><ArrowLeft size={16} /> Về giáo trình</Button>
      <Button variant="primary" onClick={() => window.location.reload()}>Thử lại</Button></div>
  </div>;

  const practiceCount = data.playerLessonData.exercises.length + data.playerLessonData.quiz.length;
  const sectionNumber = (sectionId: string) => String(Math.max(1, sections.findIndex((section) => section.id === sectionId))).padStart(2, '0');
  return <div className="lesson-studio">
    <div className="lesson-studio-topline">
      <Link to={`/learning-path?mode=hsk&level=${data.hskLevel}`}><ArrowLeft size={16} /> Giáo trình HSK</Link>
      <div className="lesson-studio-top-actions">
        <span>HSK {data.hskLevel}{data.unitTitleVi && <><i />{data.unitTitleVi}</>}<i />Bài {data.lessonNumber}</span>
      </div>
    </div>
    <div className="lesson-studio-progress" role="progressbar" aria-label="Tiến độ đọc bài" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(readingProgress)}><span style={{ width: `${readingProgress}%` }} /></div>
    <div className="lesson-studio-grid">
      <main className="lesson-studio-content">
        <section id="overview" className="lesson-studio-hero">
          <div className="lesson-studio-kicker">HSK {data.hskLevel}{data.unitTitleVi && <><span>·</span>{data.unitTitleVi}</>}<span>·</span>Bài {data.lessonNumber}</div>
          <div className="lesson-studio-hero-heading">
            <div><h1 lang="zh">{data.titleZh}</h1>{data.pinyin && <p className="lesson-studio-pinyin">{data.pinyin}</p>}<h2>{data.titleVi}</h2></div>
            <button className="lesson-studio-audio" type="button" aria-label="Nghe tên bài học" onClick={() => playLessonAudio(data.titleZh)}><Volume2 size={18} /></button>
          </div>
          {data.summary && <p className="lesson-studio-summary">{data.summary}</p>}
          {data.objectives.length > 0 && <div className="lesson-studio-objectives"><span>Mục tiêu bài học</span><ul>{data.objectives.map((item, index) => <li key={`${index}-${item}`}><Check size={15} />{item}</li>)}</ul></div>}
          <div className="lesson-studio-facts">
            <span><Languages size={16} />{data.vocabularies.length} từ vựng</span>
            <span><BookText size={16} />{data.grammars.length} cấu trúc</span>
            {data.dialogue.lines.length > 0 && <span><MessageCircle size={16} />{data.dialogue.lines.length} lượt thoại</span>}
            {data.durationMinutes > 0 && <span><Clock3 size={16} />{data.durationMinutes} phút</span>}
            {isCompleted && <span className="lesson-studio-done"><CheckCircle2 size={16} />Đã hoàn thành</span>}
          </div>
        </section>

        {data.vocabularies.length > 0 && <section id="vocabulary" className="lesson-studio-section">
          <LessonSectionTitle number={sectionNumber('vocabulary')} title="Từ vựng" detail="Nghe phát âm, xem ví dụ và lưu từ cần ôn." />
          <div className="lesson-studio-vocabulary">
            {data.vocabularies.map((word) => {
              const isSaved = savedWords[String(word.id)] ?? isVocabularySaved(word.hanzi);
              return <article className="lesson-studio-word" key={word.id}>
                <div className="lesson-studio-word-order">{String(word.orderNumber).padStart(2, '0')}</div>
                <div className="lesson-studio-word-main"><div className="lesson-studio-word-heading"><strong lang="zh">{word.hanzi}</strong><span>{word.pinyin}</span></div><p>{word.meaning}</p>
                  {word.exampleHanzi && <div className="lesson-studio-example"><span lang="zh">{word.exampleHanzi}</span>{word.examplePinyin && <small>{word.examplePinyin}</small>}{word.exampleMeaning && <small>{word.exampleMeaning}</small>}</div>}
                </div>
                <div className="lesson-studio-word-actions"><button type="button" aria-label={`Nghe ${word.hanzi}`} onClick={() => playLessonAudio(word.hanzi, word.audioUrl)}><Volume2 size={17} /></button><button type="button" aria-label={isSaved ? `${word.hanzi} đã lưu` : `Lưu ${word.hanzi}`} onClick={() => saveWord(word)}>{isSaved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}</button></div>
              </article>;
            })}
          </div>
        </section>}

        {data.grammars.length > 0 && <section id="grammar" className="lesson-studio-section">
          <LessonSectionTitle number={sectionNumber('grammar')} title="Ngữ pháp" detail="Cấu trúc và cách dùng trong ngữ cảnh." />
          <div className="lesson-studio-grammar-list">{data.grammars.map((grammar, index) => <article className="lesson-studio-grammar" key={grammar.id}>
            <header><span>{String(index + 1).padStart(2, '0')}</span><div><h3>{grammar.title}</h3>{grammar.structure && <code>{grammar.structure}</code>}</div></header>
            {grammar.explanation && <p>{grammar.explanation}</p>}{grammar.usageNote && <aside>{grammar.usageNote}</aside>}
            {grammar.examples.length > 0 && <div className="lesson-studio-grammar-examples">{grammar.examples.map((example, exampleIndex) => <div key={`${grammar.id}-${exampleIndex}`}><div><strong lang="zh">{example.hanzi}</strong>{example.pinyin && <small>{example.pinyin}</small>}<span>{example.meaning}</span></div><button type="button" aria-label="Nghe ví dụ" onClick={() => playLessonAudio(example.hanzi)}><Volume2 size={16} /></button></div>)}</div>}
          </article>)}</div>
        </section>}

        {data.dialogue.lines.length > 0 && <section id="dialogue" className="lesson-studio-section">
          <LessonSectionTitle number={sectionNumber('dialogue')} title={data.dialogue.title} detail={data.dialogue.contextDescription} />
          <div className="lesson-studio-dialogue-tools"><button type="button" className="lesson-studio-play-all" onClick={playDialogue}><Play size={16} />Nghe hội thoại</button><div><button type="button" onClick={() => setShowPinyin((value) => !value)}>{showPinyin ? <EyeOff size={16} /> : <Eye size={16} />}{showPinyin ? 'Ẩn pinyin' : 'Hiện pinyin'}</button><button type="button" onClick={() => setShowTranslation((value) => !value)}>{showTranslation ? <EyeOff size={16} /> : <Eye size={16} />}{showTranslation ? 'Ẩn bản dịch' : 'Hiện bản dịch'}</button></div></div>
          <div className="lesson-studio-dialogue">{data.dialogue.lines.map((line, index) => <article key={line.id} className="lesson-studio-dialogue-line"><span className="lesson-studio-line-index">{String(index + 1).padStart(2, '0')}</span><div><small>{line.speakerName}{line.speakerRole ? ` · ${line.speakerRole}` : ''}</small><strong lang="zh">{line.hanzi}</strong>{showPinyin && <span className="lesson-studio-pinyin">{line.pinyin}</span>}{showTranslation && <span>{line.meaning}</span>}</div><button type="button" aria-label={`Nghe câu của ${line.speakerName}`} onClick={() => playLessonAudio(line.hanzi, line.audioUrl)}><Volume2 size={17} /></button></article>)}</div>
        </section>}

        {data.readingPassage && <section id="reading" className="lesson-studio-section"><LessonSectionTitle number={sectionNumber('reading')} title="Bài đọc" detail="Đọc nội dung và kiểm tra mức độ hiểu bài." /><ReadingPassageCard passage={data.readingPassage} /></section>}

        {practiceCount > 0 && <section id="practice" className="lesson-studio-section lesson-studio-practice">
          <LessonSectionTitle number={sectionNumber('practice')} title="Luyện tập" detail="Thực hành với các hoạt động được gắn vào bài học." />
          <div className="lesson-studio-practice-row"><div><strong>{practiceCount} hoạt động</strong><p>{data.playerLessonData.exercises.length} bài luyện tập · {data.playerLessonData.quiz.length} câu kiểm tra</p></div><button ref={practiceTrigger} type="button" onClick={() => setPracticeOpen(true)}><Play size={16} />{practiceStep ? 'Tiếp tục luyện tập' : 'Bắt đầu luyện tập'}</button></div>
        </section>}

        <section id="complete" className="lesson-studio-next">
          <div><span>{isCompleted ? 'Bài học hoàn thành' : 'Khi bạn sẵn sàng'}</span><h2>{isCompleted ? 'Tiếp tục hành trình học' : 'Hoàn tất phần học của bạn'}</h2><p>{isCompleted ? `Chuỗi học hiện tại: ${streakDays} ngày.` : 'Hoàn thành hoạt động luyện tập để ghi nhận kết quả bài học.'}</p></div>
          <div className="lesson-studio-next-actions"><Button variant="primary" disabled={!neighbors?.found} onClick={nextLesson}>{neighbors?.found && !neighbors.next ? 'Danh sách bài học' : 'Bài tiếp theo'} <ArrowRight size={16} /></Button><Button variant="outline" onClick={() => scrollToSection('overview')}><RotateCcw size={15} />Ôn lại bài</Button></div>
          {data.xpReward > 0 && <small><Award size={15} />{data.xpReward} XP khi hoàn thành</small>}
        </section>
        {navigationError && <p role="status">Không tải được danh sách bài đã phát hành. <button type="button" onClick={() => setNavigationRetry((n) => n + 1)}>Thử lại</button></p>}
        {neighbors && !neighbors.found && <p role="status">Bài này chưa có trong danh sách giáo trình đã phát hành. <Link to="/learning-path?mode=hsk">Về danh sách bài học</Link></p>}
        <nav className="lesson-studio-bottom-nav" aria-label="Điều hướng giáo trình"><button type="button" onClick={previousLesson} disabled={!neighbors?.previous}><ArrowLeft size={16} />Bài trước</button><Link to="/learning-path?mode=hsk">Danh sách bài học</Link><button type="button" onClick={nextLesson} disabled={!neighbors?.next}>Bài tiếp theo<ArrowRight size={16} /></button></nav>
      </main>

      <aside className="lesson-studio-outline"><div className="lesson-studio-outline-head"><span>TRONG BÀI NÀY</span><strong>{Math.round(readingProgress)}%</strong></div><div className="lesson-studio-outline-progress"><span style={{ width: `${readingProgress}%` }} /></div><nav aria-label="Các phần bài học">{sections.map((section, index) => <button type="button" key={section.id} className={activeSection === section.id ? 'is-active' : ''} aria-current={activeSection === section.id ? 'location' : undefined} onClick={() => scrollToSection(section.id)}><span>{String(index + 1).padStart(2, '0')}</span>{section.label}</button>)}</nav></aside>
    </div>
    {toast && <div className="lesson-studio-toast" role="status"><CheckCircle2 size={17} />{toast}</div>}
    <LessonPracticeModal key={data.lessonId} isOpen={practiceOpen} onClose={() => setPracticeOpen(false)} lessonData={data.playerLessonData} sourceLessonId={data.sourceLessonId} triggerRef={practiceTrigger} onNextLesson={neighbors?.next ? nextLesson : undefined} nextLessonNumber={neighbors?.nextLessonNumber} onBackToLearningPath={() => navigate('/learning-path?mode=hsk')} onStepChange={setPracticeStep} onLessonComplete={finishPractice} learningBehavior={learningBehavior} onLearningBehaviorChange={refreshBehaviorContext} />
  </div>;
};

export default HskTextbookLessonPage;
