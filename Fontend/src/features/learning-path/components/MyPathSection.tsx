import React, { useState } from 'react';
import { ArrowRight, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, Clock3, Compass, LoaderCircle, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PersonalizedLearningPath, LearningPathMilestone } from '../services/learning-path.service';

interface MyPathSectionProps {
  path: PersonalizedLearningPath | null;
  selectedHskLevel?: number;
  onGeneratePath: () => Promise<void>;
  isGenerating?: boolean;
}

export const MyPathSection: React.FC<MyPathSectionProps> = ({ path, selectedHskLevel = 1, onGeneratePath, isGenerating = false }) => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (!path) {
    return <section className="path-empty" aria-labelledby="path-empty-title"><div className="path-empty-icon"><Compass size={21} /></div><div><p className="path-eyebrow">LỘ TRÌNH CÁ NHÂN</p><h2 id="path-empty-title">Bạn chưa có lộ trình</h2><p>Tạo lộ trình dựa trên mục tiêu HSK và các bài học đã được xuất bản.</p></div><button type="button" disabled={isGenerating} onClick={() => void onGeneratePath()}>{isGenerating ? <LoaderCircle size={15} className="path-spinner" /> : <RotateCcw size={15} />}{isGenerating ? 'Đang tạo lộ trình…' : 'Tạo lộ trình'}<ArrowRight size={15} /></button><small className="path-empty-context">Cấp độ hiện tại: HSK {selectedHskLevel}</small></section>;
  }

  return (
    <div className="my-learning-path">
      <section className="path-overview" aria-label="Tóm tắt lộ trình">
        <div className="path-overview-heading"><div><p className="path-eyebrow">LỘ TRÌNH CÁ NHÂN · HSK {path.targetHskLevel}</p><h2>{path.title}</h2>{path.currentEstimatedHskLevel != null && <p>Trình độ ước tính hiện tại: HSK {path.currentEstimatedHskLevel}</p>}</div><button type="button" disabled={isGenerating} onClick={() => void onGeneratePath()}>{isGenerating ? <LoaderCircle size={15} className="path-spinner" /> : <RotateCcw size={15} />}{isGenerating ? 'Đang làm mới…' : 'Tạo lại lộ trình'}</button></div>
        <div className="path-overview-metrics"><div><strong>{path.completedLessonsCount}<span> / {path.totalLessonsCount}</span></strong><small>Bài học hoàn thành</small></div><div><strong>{Math.round(path.overallProgressPercent)}%</strong><small>Tiến độ tổng thể</small></div><div><strong>{path.totalEstimatedWeeks}</strong><small>Tuần ước tính</small></div></div>
        <div className="path-overview-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0, Math.min(100, Math.round(path.overallProgressPercent)))} aria-label="Tiến độ lộ trình"><span style={{ width: `${Math.max(0, Math.min(100, path.overallProgressPercent))}%` }} /></div>
        {path.pedagogicalRationaleVi && <p className="path-rationale">{path.pedagogicalRationaleVi}</p>}
      </section>

      <div className="path-milestones-heading"><div><p className="path-eyebrow">NỘI DUNG HỌC</p><h2>Các chặng trong lộ trình</h2></div><span>{path.milestones.length} chặng</span></div>
      {path.milestones.length === 0 ? <div className="path-empty path-empty-compact" role="status"><p>Lộ trình hiện chưa có chặng học.</p></div> : <div className="path-milestone-list">
        {path.milestones.map((milestone: LearningPathMilestone) => {
          const isOpen = expanded[milestone.id] ?? milestone.stageOrder === 1;
          const completed = milestone.isCompleted || (milestone.lessons.length > 0 && milestone.lessons.every((lesson) => lesson.isCompleted));
          const completedLessons = milestone.lessons.filter((lesson) => lesson.isCompleted).length;
          return <section className="path-milestone" key={milestone.id}>
            <button type="button" className="path-milestone-toggle" aria-expanded={isOpen} aria-controls={`milestone-${milestone.id}`} onClick={() => setExpanded((previous) => ({ ...previous, [milestone.id]: !isOpen }))}>
              <span className={`path-milestone-number ${completed ? 'is-complete' : ''}`}>{completed ? <Check size={15} /> : milestone.stageOrder}</span>
              <span className="path-milestone-title"><strong>{milestone.title}</strong>{milestone.pedagogicalGoalVi && <small>{milestone.pedagogicalGoalVi}</small>}</span>
              <span className="path-milestone-count">{completedLessons}/{milestone.lessons.length} bài</span>
              <span className="path-milestone-time"><CalendarDays size={13} />{milestone.estimatedDays} ngày</span>
              {isOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
            </button>
            {isOpen && <div className="path-milestone-content" id={`milestone-${milestone.id}`}>
              {milestone.targetSkills.length > 0 && <div className="path-skill-list">{milestone.targetSkills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
              {milestone.description && <p className="path-milestone-description">{milestone.description}</p>}
              {milestone.lessons.map((lesson) => <article className={`path-lesson ${lesson.isCompleted ? 'is-complete' : ''}`} key={lesson.lessonId}>
                <span className="path-lesson-status">{lesson.isCompleted ? <CheckCircle2 size={16} /> : <Clock3 size={15} />}</span>
                <div className="path-lesson-copy"><strong lang="zh">{lesson.titleZh || `Bài ${lesson.lessonNumber}`}</strong><span>{lesson.titleVi}{lesson.pinyin ? ` · ${lesson.pinyin}` : ''}</span><small>Bài {lesson.lessonNumber} · {lesson.durationMinutes} phút</small></div>
                <button type="button" onClick={() => navigate(`/lesson/focus?id=${encodeURIComponent(lesson.lessonId)}`)}>{lesson.isCompleted ? 'Xem lại' : 'Mở bài'}<ArrowRight size={14} /></button>
              </article>)}
            </div>}
          </section>;
        })}
      </div>}
    </div>
  );
};
