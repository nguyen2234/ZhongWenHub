import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  LoaderCircle,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLearningState } from '../../learning';
import type { CurriculumLesson } from '../../learning/data/curriculumData';
import { getPublishedCurriculum, type CurriculumTopicData } from '../services/published-curriculum.service';
import './HskCurriculumView.css';

export interface HskCurriculumViewProps {
  onOpenLesson?: (lessonId: string) => void;
}

const LEVELS = [1, 2, 3, 4, 5, 6] as const;
const LEVEL_NAMES: Record<number, string> = {
  1: 'Nhập môn', 2: 'Sơ cấp', 3: 'Sơ trung cấp', 4: 'Trung cấp', 5: 'Trung cao cấp', 6: 'Cao cấp',
};

type CurriculumLoad = { level: number; topics: CurriculumTopicData[]; error?: string };
const EMPTY_TOPICS: CurriculumTopicData[] = [];

export const HSK_LEVEL_TABS = LEVELS.map((level) => ({
  level,
  label: `HSK ${level}`,
  name: LEVEL_NAMES[level],
}));

export const HskCurriculumView: React.FC<HskCurriculumViewProps> = ({ onOpenLesson }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { state, currentHskLevel, selectHskLevel, currentLessonId, startLesson } = useLearningState();
  const requestedLevel = Number(searchParams.get('level'));
  const selectedLevel = LEVELS.includes(requestedLevel as (typeof LEVELS)[number])
    ? requestedLevel
    : LEVELS.includes(currentHskLevel as (typeof LEVELS)[number]) ? currentHskLevel : 1;
  const [retry, setRetry] = useState(0);
  const [load, setLoad] = useState<CurriculumLoad>();
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    getPublishedCurriculum(selectedLevel, controller.signal)
      .then((topics) => {
        if (!controller.signal.aborted) setLoad({ level: selectedLevel, topics });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoad({
          level: selectedLevel,
          topics: [],
          error: error instanceof Error ? error.message : 'Không tải được giáo trình. Vui lòng thử lại.',
        });
      });
    return () => controller.abort();
  }, [selectedLevel, retry]);

  const topics = load?.level === selectedLevel ? load.topics : EMPTY_TOPICS;
  const isLoading = load?.level !== selectedLevel;
  const error = load?.level === selectedLevel ? load.error : undefined;
  const lessons = useMemo(() => topics.flatMap((topic) => topic.lessons), [topics]);
  const completedSet = useMemo(() => {
    const values = new Set((state.completedLessonIds ?? []).map((id) => id.toLowerCase()));
    Object.entries(state.lessonProgress ?? {}).forEach(([id, progress]) => {
      if (progress?.status === 'COMPLETED') values.add(id.toLowerCase());
    });
    return values;
  }, [state.completedLessonIds, state.lessonProgress]);
  const isComplete = (lesson: CurriculumLesson) => completedSet.has(lesson.id.toLowerCase())
    || Boolean(lesson.dbId && completedSet.has(lesson.dbId.toLowerCase()));
  const completedCount = lessons.filter(isComplete).length;
  const progress = lessons.length ? Math.round((completedCount / lessons.length) * 100) : 0;
  const activeLesson = lessons.find((lesson) => {
    const id = currentLessonId?.toLowerCase();
    return id && (lesson.id.toLowerCase() === id || lesson.dbId?.toLowerCase() === id) && !isComplete(lesson);
  });
  const nextLesson = activeLesson ?? lessons.find((lesson) => !isComplete(lesson));
  const selectedCourseProgress = (state.hskProgress ?? []).find((item) => item.hskLevel === selectedLevel);
  const hasContent = topics.length > 0 && lessons.length > 0;

  const changeLevel = (level: number) => {
    selectHskLevel(level);
    setExpandedTopics({});
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set('mode', 'hsk');
      next.set('level', String(level));
      return next;
    });
  };

  const openLesson = (lesson: CurriculumLesson) => {
    const lessonId = lesson.dbId || lesson.id;
    startLesson(lessonId);
    if (onOpenLesson) onOpenLesson(lessonId);
    else navigate(`/lesson?id=${encodeURIComponent(lessonId)}`);
  };

  const toggleTopic = (id: string | number) => {
    const key = String(id);
    setExpandedTopics((current) => ({ ...current, [key]: !(current[key] ?? true) }));
  };

  return (
    <section className="hsk-curriculum" aria-labelledby="hsk-curriculum-title">
      <header className="hsk-curriculum-intro">
        <div>
          <p className="hsk-eyebrow">GIÁO TRÌNH ĐÃ XUẤT BẢN</p>
          <h2 id="hsk-curriculum-title">Chọn cấp độ để học</h2>
          <p>Các chủ đề và bài học hiển thị theo học liệu đã được phát hành.</p>
        </div>
        {hasContent && (
          <div className="hsk-progress-summary" aria-label={`Đã hoàn thành ${completedCount} trên ${lessons.length} bài`}>
            <div><strong>{completedCount}<span> / {lessons.length}</span></strong><small>Bài đã hoàn thành</small></div>
            <div className="hsk-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Tiến độ cấp độ">
              <span style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
      </header>

      <nav className="hsk-level-picker" aria-label="Cấp độ HSK">
        {HSK_LEVEL_TABS.map(({ level, name }) => (
          <button key={level} type="button" aria-pressed={selectedLevel === level} className={selectedLevel === level ? 'is-selected' : ''} onClick={() => changeLevel(level)}>
            <span>HSK {level}</span><small>{name}</small>
          </button>
        ))}
      </nav>

      {isLoading ? (
        <div className="hsk-state hsk-loading" role="status"><LoaderCircle size={19} className="hsk-spin" /> Đang tải bài học HSK {selectedLevel}…</div>
      ) : error ? (
        <div className="hsk-state hsk-error" role="alert"><BookOpen size={22} /><div><strong>Không tải được giáo trình</strong><p>{error}</p></div><button type="button" onClick={() => setRetry((count) => count + 1)}><RotateCcw size={15} /> Thử lại</button></div>
      ) : !hasContent ? (
        <div className="hsk-state hsk-empty" role="status"><BookOpen size={24} /><div><strong>Chưa có bài học được xuất bản cho HSK {selectedLevel}</strong><p>Chọn cấp độ khác để xem các bài học hiện có.</p></div></div>
      ) : (
        <>
          <section className="hsk-resume" aria-label="Tiếp tục học">
            <div className="hsk-resume-icon"><BookOpen size={20} /></div>
            <div className="hsk-resume-copy">
              <span>{activeLesson ? 'ĐANG HỌC' : completedCount === 0 ? 'BẮT ĐẦU' : completedCount === lessons.length ? 'ĐÃ HOÀN THÀNH' : 'BÀI TIẾP THEO'}</span>
              <h3>{nextLesson ? nextLesson.meaning : `Bạn đã hoàn thành HSK ${selectedLevel}`}</h3>
              {nextLesson && <p><span lang="zh">{nextLesson.hanzi}</span>{nextLesson.pinyin && <> · {nextLesson.pinyin}</>} · Bài {nextLesson.lessonNumber}</p>}
            </div>
            {nextLesson && <button type="button" onClick={() => openLesson(nextLesson)}><Play size={15} fill="currentColor" />{activeLesson ? 'Tiếp tục học' : 'Bắt đầu bài học'}<ArrowRight size={15} /></button>}
          </section>

          <div className="hsk-topic-list" aria-label={`Chủ đề HSK ${selectedLevel}`}>
            {topics.map((topic) => {
              const key = String(topic.id);
              const isOpen = expandedTopics[key] ?? (topic.lessons.some((lesson) => lesson === activeLesson) || topics[0] === topic);
              const topicDone = topic.lessons.filter(isComplete).length;
              return (
                <section className="hsk-topic" key={key}>
                  <button type="button" className="hsk-topic-toggle" aria-expanded={isOpen} onClick={() => toggleTopic(topic.id)}>
                    <span className="hsk-topic-index">{String(topic.unitNumber).padStart(2, '0')}</span>
                    <span className="hsk-topic-title"><strong>{topic.title}</strong>{topic.hanziTitle && <small lang="zh">{topic.hanziTitle}</small>}</span>
                    <span className="hsk-topic-progress">{topicDone}/{topic.lessons.length} bài</span>
                    {isOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                  </button>
                  {isOpen && <div className="hsk-topic-lessons">
                    {topic.lessons.map((lesson) => {
                      const completed = isComplete(lesson);
                      const current = Boolean(activeLesson && (activeLesson.id === lesson.id || activeLesson.dbId === lesson.dbId));
                      return (
                        <button key={lesson.dbId || lesson.id} type="button" className={`hsk-lesson ${completed ? 'is-complete' : ''} ${current ? 'is-current' : ''}`} onClick={() => openLesson(lesson)}>
                          <span className="hsk-lesson-state">{completed ? <Check size={15} /> : current ? <Play size={12} fill="currentColor" /> : String(lesson.lessonNumber).padStart(2, '0')}</span>
                          <span className="hsk-lesson-copy"><strong lang="zh">{lesson.hanzi}</strong><span>{lesson.meaning}{lesson.pinyin ? ` · ${lesson.pinyin}` : ''}</span></span>
                          <span className="hsk-lesson-duration"><Clock3 size={13} />{lesson.durationMinutes} phút</span>
                          <span className="hsk-lesson-action">{completed ? <CheckCircle2 size={16} /> : <ChevronRight size={17} />}</span>
                        </button>
                      );
                    })}
                  </div>}
                </section>
              );
            })}
          </div>
          {selectedCourseProgress && selectedCourseProgress.totalLessons > lessons.length && <p className="hsk-progress-note">Tiến độ tổng thể từ hệ thống học tập: {selectedCourseProgress.completedLessons}/{selectedCourseProgress.totalLessons} bài.</p>}
        </>
      )}
    </section>
  );
};
