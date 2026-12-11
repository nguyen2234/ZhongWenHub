import React from 'react';
import { BookOpen, Compass } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { HskCurriculumView } from '../components/HskCurriculumView';
import { PersonalizedLearningDashboard } from '../components/PersonalizedLearningDashboard';
import './learning-path-page.css';

export interface LearningPathProps {
  onOpenLesson?: (lessonId?: string | number) => void;
}

export const LearningPathPage: React.FC<LearningPathProps> = ({ onOpenLesson }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const isHskMode = searchParams.get('mode') === 'hsk' || searchParams.has('level');

  const selectMode = (mode: 'personalized' | 'hsk') => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (mode === 'hsk') next.set('mode', 'hsk');
      else {
        next.delete('mode');
        next.delete('level');
      }
      return next;
    });
  };

  return (
    <div className="student-content-container student-learning-path-page">
      <header className="learning-path-heading">
        <div>
          <p className="learning-path-eyebrow">KHÔNG GIAN HỌC TẬP</p>
          <h1>Giáo trình &amp; lộ trình</h1>
          <p>Chọn giáo trình đã xuất bản hoặc theo dõi kế hoạch được cá nhân hóa cho bạn.</p>
        </div>
      </header>

      <nav className="learning-path-mode-nav" aria-label="Cách học">
        <button type="button" aria-current={!isHskMode ? 'page' : undefined} onClick={() => selectMode('personalized')}>
          <Compass size={17} /> Lộ trình của tôi
        </button>
        <button type="button" aria-current={isHskMode ? 'page' : undefined} onClick={() => selectMode('hsk')}>
          <BookOpen size={17} /> Giáo trình HSK
        </button>
      </nav>

      {isHskMode ? <HskCurriculumView onOpenLesson={onOpenLesson} /> : <PersonalizedLearningDashboard />}
    </div>
  );
};

export default LearningPathPage;
