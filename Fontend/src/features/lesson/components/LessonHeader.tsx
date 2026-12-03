import React from 'react';
import { ArrowLeft, Award, Flame } from 'lucide-react';
import { LessonProgress } from './LessonProgress';
import { type StepMetadata } from '../types';
import './LessonHeader.css';

interface LessonHeaderProps {
  hskLevel: number;
  unitNumber: number;
  lessonNumber: number;
  hanziTitle: string;
  pinyinTitle: string;
  currentStepIndex: number;
  totalSteps: number;
  streakDays: number;
  xpReward: number;
  steps: StepMetadata[];
  maxUnlockedStepIndex: number;
  onBackToLearningPath: () => void;
  onSelectStep: (stepIndex: number) => void;
}

export const LessonHeader: React.FC<LessonHeaderProps> = ({
  hskLevel, unitNumber, lessonNumber, hanziTitle, pinyinTitle,
  currentStepIndex, totalSteps, streakDays, xpReward, steps,
  maxUnlockedStepIndex, onBackToLearningPath, onSelectStep,
}) => (
  <header className="focus-lesson-header">
    <div className="focus-lesson-header-inner">
      <div className="focus-lesson-header-main">
        <button type="button" className="focus-lesson-back" onClick={onBackToLearningPath} aria-label="Quay lại giáo trình">
          <ArrowLeft size={16} /><span>Giáo trình</span>
        </button>
        <div className="focus-lesson-heading">
          <div className="focus-lesson-kicker">HSK {hskLevel}<span>·</span>Chủ đề {unitNumber}<span>·</span>Bài {lessonNumber}</div>
          <div className="focus-lesson-title-line"><strong lang="zh">{hanziTitle}</strong>{pinyinTitle && <span>{pinyinTitle}</span>}</div>
        </div>
        <div className="focus-lesson-metrics">
          {streakDays > 0 && <span title={`${streakDays} ngày học liên tiếp`}><Flame size={14} />{streakDays} ngày</span>}
          {xpReward > 0 && <span title={`Thưởng ${xpReward} XP`}><Award size={14} />{xpReward} XP</span>}
          <b>{currentStepIndex + 1}<i>/</i>{totalSteps}</b>
        </div>
      </div>
      <LessonProgress steps={steps} currentStepIndex={currentStepIndex} maxUnlockedStepIndex={maxUnlockedStepIndex} onSelectStep={onSelectStep} />
    </div>
  </header>
);
