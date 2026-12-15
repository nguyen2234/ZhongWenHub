import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { LessonData, StepMetadata } from './types';
import type { LessonProgressDTO } from './types/lesson-progress.types';
import type { UserLearningSummaryDTO } from './types/user-learning-summary.types';
import { LessonHeader } from './components/LessonHeader';
import { LessonActionBar } from './components/LessonActionBar';
import { IntroStep } from './steps/IntroStep';
import { VocabularyStep } from './steps/VocabularyStep';
import { GrammarStep } from './steps/GrammarStep';
import { DialogueStep } from './steps/DialogueStep';
import { ListeningStep } from './steps/ListeningStep';
import { ExerciseStep } from './steps/ExerciseStep';
import { QuizStep } from './steps/QuizStep';
import { LessonComplete } from './steps/LessonComplete';
import { ReadingPassageCard } from './components/ReadingPassageCard';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useAITutor, ContextBuilder } from '../ai-tutor';
import { useLearningTracking } from '../learning/hooks/useLearningTracking';
import { LessonPracticeGrader } from './services/lesson-practice-grading';
import type { AITutorContext } from '../ai-tutor/types';
import './components/LessonPracticeModal.css';

export interface LessonExperienceProps {
  lessonData: LessonData;
  sourceLessonId?: string;
  initialProgress?: LessonProgressDTO;
  learningSummary?: UserLearningSummaryDTO;
  mode?: 'standalone' | 'embedded' | 'modal';
  onBackToLearningPath: () => void;
  onCloseModal?: () => void;
  onNextLesson?: () => void;
  nextLessonNumber?: number | null;
  onStepChange?: (stepIndex: number, maxUnlocked: number) => void;
  onLessonComplete?: (quizScore: number, totalQuestions: number, xpEarned: number) => void;
  onRestartLesson?: () => void;
  learningBehavior?: AITutorContext['learningBehavior'];
  onLearningBehaviorChange?: () => void;
}

const STEP_METADATA_LIST: StepMetadata[] = [
  { id: 'intro', label: 'Giới thiệu', shortLabel: 'Giới thiệu' },
  { id: 'vocabulary', label: 'Từ vựng', shortLabel: 'Từ vựng' },
  { id: 'grammar', label: 'Ngữ pháp', shortLabel: 'Ngữ pháp' },
  { id: 'dialogue', label: 'Hội thoại', shortLabel: 'Hội thoại' },
  { id: 'reading', label: 'Bài đọc', shortLabel: 'Bài đọc' },
  { id: 'listening', label: 'Luyện nghe', shortLabel: 'Luyện nghe' },
  { id: 'exercise', label: 'Luyện tập', shortLabel: 'Luyện tập' },
  { id: 'quiz', label: 'Kiểm tra', shortLabel: 'Kiểm tra' },
];

export const LessonExperience: React.FC<LessonExperienceProps> = ({
  lessonData,
  sourceLessonId,
  initialProgress,
  learningSummary,
  mode = 'standalone',
  onBackToLearningPath,
  onCloseModal,
  onNextLesson,
  nextLessonNumber,
  onStepChange,
  onLessonComplete,
  onRestartLesson,
  learningBehavior,
  onLearningBehaviorChange,
}) => {
  const [gradingRun, setGradingRun] = useState(0);
  const grader = useMemo(() => new LessonPracticeGrader(sourceLessonId), [sourceLessonId, gradingRun]);
  const steps = useMemo(() => STEP_METADATA_LIST.filter((step) => {
    if (step.id === 'intro') return true;
    if (step.id === 'vocabulary') return lessonData.vocabulary.length > 0;
    if (step.id === 'grammar') return Boolean(lessonData.grammar.title);
    if (step.id === 'dialogue') return lessonData.dialogue.lines.length > 0;
    if (step.id === 'reading') return Boolean(lessonData.readingPassage);
    if (step.id === 'listening') return Boolean(lessonData.listening.audioUrl || lessonData.listening.audioHanzi || lessonData.listening.options.length);
    if (step.id === 'exercise') return lessonData.exercises.length > 0;
    if (step.id === 'quiz') return lessonData.quiz.length > 0;
    return false;
  }), [lessonData]);

  // Initialize progress state from LessonProgressDTO
  const [currentStepIndex, setCurrentStepIndex] = useState(
    Math.min(initialProgress?.currentStepIndex ?? 0, steps.length - 1)
  );
  const [maxUnlockedStepIndex, setMaxUnlockedStepIndex] = useState(
    Math.min(initialProgress?.maxUnlockedStepIndex ?? 0, steps.length - 1)
  );
  const [isCompleted, setIsCompleted] = useState(
    initialProgress?.status === 'COMPLETED'
  );

  // Quiz Score tracking
  const [quizScore, setQuizScore] = useState(
    initialProgress?.quizScore ?? 0
  );
  const totalQuizQuestions = lessonData.quiz.length;

  // Global user learning state (streakDays separated from lesson progress)
  const streakDays = learningSummary?.streakDays ?? lessonData.streakDays ?? 0;

  const { setContext } = useAITutor();
  const { trackQuestionAnswered } = useLearningTracking();
  const [currentVocabHanzi, setCurrentVocabHanzi] = useState<string>(
    lessonData.vocabulary[0]?.hanzi || ''
  );

  // Update contextual AI state whenever current step changes
  useEffect(() => {
    const currentStep = steps[currentStepIndex];
    if (!currentStep) return;
    const matchedVocab = lessonData.vocabulary.find((v) => v.hanzi === currentVocabHanzi);
    const ctx = ContextBuilder.build('lesson', {
      hskLevel: lessonData.hskLevel,
      lessonId: lessonData.id,
      lessonTitle: `${lessonData.hanziTitle} (${lessonData.pinyinTitle})`,
      currentStep: currentStep.label,
      grammarPoints: [lessonData.grammar.patternFormula].filter(Boolean),
      vocabularyWord:
        currentStep.id === 'vocabulary' && matchedVocab
          ? { hanzi: matchedVocab.hanzi, pinyin: matchedVocab.pinyin, meaning: matchedVocab.meaning }
          : undefined,
    });
    setContext({ ...ctx, learningBehavior });

    return () => setContext(null);
  }, [currentStepIndex, lessonData, currentVocabHanzi, setContext, steps, learningBehavior]);

  const handleQuestionAnswered = useCallback((questionId: string, isCorrect: boolean, durationMs: number) => {
    trackQuestionAnswered({
      questionId,
      attemptNumber: 1,
      isCorrect,
      durationMs,
      metadata: { category: 'hsk_quiz', hskLevel: lessonData.hskLevel },
    });
    onLearningBehaviorChange?.();
  }, [lessonData.hskLevel, onLearningBehaviorChange, trackQuestionAnswered]);

  // Navigate to step (only allowed if unlocked or already completed)
  const handleSelectStep = (index: number) => {
    if (index <= maxUnlockedStepIndex) {
      setCurrentStepIndex(index);
      setIsCompleted(false);
      onStepChange?.(index, maxUnlockedStepIndex);
      if (mode === 'standalone') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  // Next step handler
  const handleNextStep = () => {
    if (currentStepIndex < steps.length - 1) {
      const nextIndex = currentStepIndex + 1;
      const nextMaxUnlocked = Math.max(maxUnlockedStepIndex, nextIndex);
      setCurrentStepIndex(nextIndex);
      if (nextIndex > maxUnlockedStepIndex) {
        setMaxUnlockedStepIndex(nextIndex);
      }
      onStepChange?.(nextIndex, nextMaxUnlocked);
      if (mode === 'standalone') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else {
      // Completed last step (Quiz) -> show Complete Screen
      setIsCompleted(true);
      onLessonComplete?.(quizScore, totalQuizQuestions, lessonData.xpReward);
      if (mode === 'standalone') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  // Previous step handler
  const handlePrevStep = () => {
    if (currentStepIndex > 0) {
      const prevIndex = currentStepIndex - 1;
      setCurrentStepIndex(prevIndex);
      setIsCompleted(false);
      onStepChange?.(prevIndex, maxUnlockedStepIndex);
      if (mode === 'standalone') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  // Handle Quiz completion
  const handleCompleteQuiz = (score: number) => {
    setQuizScore(score);
    setIsCompleted(true);
    onLessonComplete?.(score, totalQuizQuestions, lessonData.xpReward);
    if (mode === 'standalone') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Restart lesson
  const handleRestart = () => {
    setGradingRun(run => run + 1);
    setCurrentStepIndex(0);
    setIsCompleted(false);
    onRestartLesson?.();
    if (mode === 'standalone') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Composed lesson model for LessonComplete (streakDays composed from UserLearningSummaryDTO)
  const completeLessonViewModel: LessonData = {
    ...lessonData,
    streakDays,
  };

  return (
    <div
      className={`lesson-experience lesson-experience--${mode}`}
      style={{
        height: mode === 'modal' ? '100%' : undefined,
        minHeight: mode === 'embedded' ? 'auto' : mode === 'modal' ? '100%' : '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: mode === 'embedded' ? 'var(--lesson-surface)' : mode === 'modal' ? 'var(--lesson-surface)' : 'var(--background)',
        borderRadius: mode === 'embedded' ? '16px' : '0',
        border: mode === 'embedded' ? '1.5px solid var(--lesson-border)' : 'none',
        overflow: 'hidden',
        boxShadow: mode === 'embedded' ? 'var(--lesson-shadow-subtle)' : 'none',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      {/* 1. LESSON HEADER */}
      {mode === 'modal' ? (
        <header className="zh-practice-modal-header">
          <div className="zh-practice-modal-header-top">
            <div className="zh-practice-modal-title-group">
              <span className="zh-practice-modal-badge">
                HSK {lessonData.hskLevel} · Bài {lessonData.lessonNumber}
              </span>
              <h2 id="lesson-practice-modal-title" className="zh-practice-modal-title">
                {lessonData.hanziTitle} {lessonData.pinyinTitle ? `(${lessonData.pinyinTitle})` : ''}
              </h2>
              <span className="zh-practice-modal-step-badge">
                Bước {currentStepIndex + 1}/{steps.length}: {steps[currentStepIndex]?.shortLabel}
              </span>
            </div>

            <div className="zh-practice-modal-header-actions">
              <div className="zh-practice-modal-step-pills">
                {steps.map((step, idx) => {
                  const isUnlocked = idx <= maxUnlockedStepIndex;
                  const isActive = idx === currentStepIndex;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => handleSelectStep(idx)}
                      className="zh-practice-step-pill-btn"
                      style={{
                        backgroundColor: isActive
                          ? 'var(--lesson-study)'
                          : isUnlocked
                          ? 'var(--lesson-support-soft)'
                          : 'var(--lesson-bg-subtle)',
                        color: isActive ? 'var(--lesson-surface)' : isUnlocked ? 'var(--lesson-text-secondary)' : 'var(--lesson-border)',
                      }}
                      title={step.label}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="zh-practice-modal-close-btn"
                onClick={onCloseModal || onBackToLearningPath}
                title="Đóng bảng luyện tập"
                aria-label="Đóng bảng luyện tập"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="zh-practice-modal-progress-track">
            <div
              className="zh-practice-modal-progress-bar"
              style={{
                width: `${Math.round(((currentStepIndex + 1) / steps.length) * 100)}%`,
              }}
            />
          </div>
        </header>
      ) : mode === 'standalone' ? (
        <LessonHeader
          hskLevel={lessonData.hskLevel}
          unitNumber={lessonData.unitNumber}
          lessonNumber={lessonData.lessonNumber}
          hanziTitle={lessonData.hanziTitle}
          pinyinTitle={lessonData.pinyinTitle}
          currentStepIndex={currentStepIndex}
          totalSteps={steps.length}
          streakDays={streakDays}
          xpReward={lessonData.xpReward}
          steps={steps}
          maxUnlockedStepIndex={maxUnlockedStepIndex}
          onBackToLearningPath={onBackToLearningPath}
          onSelectStep={handleSelectStep}
        />
      ) : (
        <div
          style={{
            padding: '12px 18px',
            borderBottom: '1px solid var(--lesson-border)',
            backgroundColor: 'var(--lesson-surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 800,
                color: 'var(--lesson-study)',
                backgroundColor: 'var(--lesson-study-soft)',
                padding: '3px 8px',
                borderRadius: '6px',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Bước {currentStepIndex + 1}/{steps.length}
            </span>
            <span style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--lesson-text-primary)' }}>
              {steps[currentStepIndex]?.label}
            </span>
          </div>

          {/* Quick step navigation pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            {steps.map((step, idx) => {
              const isUnlocked = idx <= maxUnlockedStepIndex;
              const isActive = idx === currentStepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => handleSelectStep(idx)}
                  style={{
                    height: '26px',
                    padding: '0 8px',
                    borderRadius: '6px',
                    border: 'none',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: isUnlocked ? 'pointer' : 'not-allowed',
                    backgroundColor: isActive
                      ? 'var(--lesson-study)'
                      : isUnlocked
                      ? 'var(--lesson-support-soft)'
                      : 'var(--lesson-bg-subtle)',
                    color: isActive ? 'var(--lesson-surface)' : isUnlocked ? 'var(--lesson-text-secondary)' : 'var(--lesson-border)',
                    transition: 'all 0.15s ease',
                  }}
                  title={step.label}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. MAIN LEARNING CANVAS */}
      <main
        className={mode === 'modal' ? 'zh-practice-modal-body' : undefined}
        style={
          mode === 'modal'
            ? undefined
            : {
                flex: 1,
                width: '100%',
                maxWidth: mode === 'embedded' ? '100%' : '850px',
                margin: '0 auto',
                padding: mode === 'embedded'
                  ? '20px 20px 28px'
                  : 'var(--space-6) var(--space-4) var(--space-8) var(--space-4)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                boxSizing: 'border-box',
              }
        }
      >
        <div className={mode === 'modal' ? 'zh-practice-modal-content-inner' : undefined}>
          {isCompleted ? (
            <LessonComplete
              lesson={completeLessonViewModel}
              quizScore={quizScore}
              totalQuizQuestions={totalQuizQuestions}
              onRestartLesson={handleRestart}
              onBackToLearningPath={onBackToLearningPath}
              onNextLesson={onNextLesson}
              nextLessonNumber={nextLessonNumber}
            />
          ) : (
            <>
              {steps[currentStepIndex]?.id === 'intro' && <IntroStep lesson={lessonData} />}
              {steps[currentStepIndex]?.id === 'vocabulary' && (
                <VocabularyStep
                  vocabulary={lessonData.vocabulary}
                  onWordIndexChange={(word) => setCurrentVocabHanzi(word)}
                />
              )}
              {steps[currentStepIndex]?.id === 'grammar' && <GrammarStep grammar={lessonData.grammar} />}
              {steps[currentStepIndex]?.id === 'dialogue' && <DialogueStep dialogue={lessonData.dialogue} />}
              {steps[currentStepIndex]?.id === 'reading' && lessonData.readingPassage && <ReadingPassageCard passage={lessonData.readingPassage} />}
              {steps[currentStepIndex]?.id === 'listening' && <ListeningStep listening={lessonData.listening} />}
              {steps[currentStepIndex]?.id === 'exercise' && (
                <ExerciseStep
                  exercises={lessonData.exercises}
                  grader={grader}
                  onCompleteAllExercises={handleNextStep}
                />
              )}
              {steps[currentStepIndex]?.id === 'quiz' && (
                <QuizStep quiz={lessonData.quiz} grader={grader} onCompleteQuiz={handleCompleteQuiz} onQuestionAnswered={handleQuestionAnswered} />
              )}
            </>
          )}
        </div>
      </main>

      {/* 3. BOTTOM ACTION BAR (Hidden when lesson is complete) */}
      {!isCompleted && (
        mode === 'modal' ? (
          <footer className="zh-practice-modal-footer">
            <button
              type="button"
              disabled={currentStepIndex === 0}
              onClick={handlePrevStep}
              style={{
                height: '38px',
                padding: '0 18px',
                borderRadius: '10px',
                border: '1px solid var(--lesson-border)',
                backgroundColor: currentStepIndex === 0 ? 'var(--lesson-bg-subtle)' : 'var(--lesson-surface)',
                color: currentStepIndex === 0 ? 'var(--lesson-text-secondary)' : 'var(--lesson-text-primary)',
                fontWeight: 600,
                fontSize: '13.5px',
                cursor: currentStepIndex === 0 ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.15s ease',
              }}
            >
              <ArrowLeft size={16} />
              Quay lại
            </button>

            <div className="zh-practice-modal-footer-save-status">
              <Check size={15} color="var(--lesson-success)" />
              <span>Tiến độ được tự động lưu</span>
            </div>

            <button
              type="button"
              onClick={handleNextStep}
              style={{
                height: '38px',
                padding: '0 22px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: 'var(--lesson-study)',
                color: 'var(--lesson-surface)',
                fontWeight: 700,
                fontSize: '13.5px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: 'var(--lesson-shadow-subtle)',
                transition: 'all 0.15s ease',
              }}
            >
              {currentStepIndex === steps.length - 1 ? 'Hoàn thành' : 'Tiếp tục'}
              <ArrowRight size={16} />
            </button>
          </footer>
        ) : (
          <div style={{ position: 'relative', width: '100%' }}>
            <LessonActionBar
              canGoBack={currentStepIndex > 0}
              onGoBack={handlePrevStep}
              onNext={handleNextStep}
              isCompleted={currentStepIndex === steps.length - 1}
            />
          </div>
        )
      )}
    </div>
  );
};
