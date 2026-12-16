import React, { useState, useEffect, useRef } from 'react';
import { HelpCircle, ArrowRight } from 'lucide-react';
import { type QuizQuestionItem } from '../types';
import { AnswerFeedback } from '../components/AnswerFeedback';
import type { LessonPracticeGrader } from '../services/lesson-practice-grading';

interface QuizStepProps {
  quiz: QuizQuestionItem[];
  grader?: LessonPracticeGrader;
  onCompleteQuiz: (score: number, total: number) => void;
  onQuestionAnswered?: (questionId: string, isCorrect: boolean, durationMs: number) => void;
}

export const QuizStep: React.FC<QuizStepProps> = ({ quiz, grader, onCompleteQuiz, onQuestionAnswered }) => {
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [hasChecked, setHasChecked] = useState(false);
  const [checkedResult, setCheckedResult] = useState<boolean | null>(null);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const gradingRef = useRef(false);
  const [localAnswers, setLocalAnswers] = useState<Record<number, boolean>>({});
  const countCorrect = () => quiz.filter((question, index) => {
    const saved = grader?.supports(question) && question.sourceExerciseId ? grader.getAttempt(question.sourceExerciseId) : undefined;
    return saved?.isCorrect ?? localAnswers[index] ?? false;
  }).length;
  const questionStartedAt = useRef(0);

  useEffect(() => {
    setCurrentQIndex(0);
    const first = quiz[0];
    const saved = first && grader?.supports(first) && first.sourceExerciseId ? grader.getAttempt(first.sourceExerciseId) : undefined;
    setSelectedOption(saved?.selectedIndex ?? null);
    setHasChecked(saved?.isCorrect !== undefined);
    setCheckedResult(saved?.isCorrect ?? null);
    setGradeError(null);
    setLocalAnswers({});
    questionStartedAt.current = Date.now();
  }, [quiz, grader]);

  if (!quiz || quiz.length === 0 || !quiz[currentQIndex]) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', width: '100%', alignItems: 'center', padding: 'var(--space-6)' }}>
        <p style={{ color: 'var(--muted)', fontSize: 'var(--text-sm)' }}>Bài học này chưa có câu hỏi mini quiz.</p>
        <button
          type="button"
          onClick={() => onCompleteQuiz(0, 0)}
          style={{
            padding: '10px 24px',
            backgroundColor: 'var(--primary)',
            color: '#fff',
            borderRadius: 'var(--radius-md)',
            border: 'none',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Hoàn thành bài học
        </button>
      </div>
    );
  }

  const currentQ = quiz[currentQIndex];
  const pendingAttempt = currentQ.sourceExerciseId ? grader?.getAttempt(currentQ.sourceExerciseId) : undefined;
  const correctIndex = pendingAttempt?.correctOptionIndex ?? currentQ.correctIndex;
  const isCorrect = checkedResult ?? (correctIndex !== undefined && selectedOption === correctIndex);

  const handleSelect = (idx: number) => {
    if (!hasChecked && !grading && !pendingAttempt) {
      setSelectedOption(idx);
    }
  };

  const handleCheck = async () => {
    if (selectedOption !== null && !hasChecked && !gradingRef.current) {
      gradingRef.current = true;
      setGrading(true);
      setGradeError(null);
      try {
        const correct = grader?.supports(currentQ) && currentQ.sourceExerciseId
          ? (await grader.grade(currentQ.sourceExerciseId, selectedOption)).isCorrect
          : currentQ.correctIndex !== undefined && selectedOption === currentQ.correctIndex;
        setLocalAnswers(previous => ({ ...previous, [currentQIndex]: correct }));
        setCheckedResult(correct);
        setHasChecked(true);
        onQuestionAnswered?.(String(currentQ.id), correct, Math.max(0, Date.now() - questionStartedAt.current));
      } catch {
        setGradeError('Chưa lưu được kết quả. Vui lòng thử lại với đáp án đã chọn.');
      } finally {
        gradingRef.current = false;
        setGrading(false);
      }
    }
  };

  const handleNextQuestion = () => {
    if (currentQIndex < quiz.length - 1) {
      const next = quiz[currentQIndex + 1];
      const saved = grader?.supports(next) && next.sourceExerciseId ? grader.getAttempt(next.sourceExerciseId) : undefined;
      setCurrentQIndex((idx) => idx + 1);
      setSelectedOption(saved?.selectedIndex ?? null);
      setHasChecked(saved?.isCorrect !== undefined);
      setCheckedResult(saved?.isCorrect ?? null);
      setGradeError(null);
      questionStartedAt.current = Date.now();
    } else {
      onCompleteQuiz(countCorrect(), quiz.length);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', width: '100%', alignItems: 'center' }}>
      
      {/* Quiz Progress Counter: Câu 3 / 5 & Progress Bar */}
      <div style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)' }}>
          <span style={{ fontWeight: 700, color: 'var(--primary)' }}>
            MINI QUIZ • Câu {currentQIndex + 1} / {quiz.length}
          </span>
          <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
            Đúng: {countCorrect()} câu
          </span>
        </div>

        {/* Mini Segmented Bar */}
        <div style={{ height: '6px', backgroundColor: 'var(--border)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${((currentQIndex + 1) / quiz.length) * 100}%`,
              backgroundColor: 'var(--primary)',
              borderRadius: 'var(--radius-full)',
              transition: 'width 0.3s ease',
            }}
          />
        </div>
      </div>

      {/* Main Question Card */}
      <div
        style={{
          width: '100%',
          maxWidth: '600px',
          borderRadius: 'var(--radius-2xl)',
          backgroundColor: 'var(--surface)',
          border: '1.5px solid var(--border)',
          padding: 'var(--space-6)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
          boxShadow: '0 4px 18px rgba(0, 0, 0, 0.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)' }}>
          <HelpCircle size={18} style={{ color: 'var(--primary)', marginTop: '2px', flexShrink: 0 }} />
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0, color: 'var(--foreground)', lineHeight: 1.4 }}>
            {currentQ.question}
          </h2>
        </div>

        {/* Optional Hanzi/Pinyin Display */}
        {currentQ.hanzi && (
          <div
            style={{
              padding: 'var(--space-3) var(--space-4)',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--background)',
              border: '1px solid var(--border)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontFamily: 'var(--font-hanzi)', fontSize: 'var(--text-xl)', fontWeight: 700, color: 'var(--foreground)' }}>
              {currentQ.hanzi}
            </div>
            {currentQ.pinyin && (
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--primary)', fontWeight: 600, marginTop: '2px' }}>
                {currentQ.pinyin}
              </div>
            )}
          </div>
        )}

        {/* 4 Choices */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {currentQ.options.map((opt, idx) => {
            const isSelected = selectedOption === idx;
            let border = isSelected ? '2px solid var(--primary)' : '1px solid var(--border)';
            let bg = isSelected ? 'var(--primary-light)' : 'var(--surface)';

            if (hasChecked) {
              if (idx === correctIndex) {
                border = '2px solid var(--success-border)';
                bg = 'var(--success-bg)';
              } else if (isSelected && correctIndex !== undefined && idx !== correctIndex) {
                border = '2px solid var(--danger-border)';
                bg = 'var(--danger-bg)';
              }
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={hasChecked || grading || Boolean(pendingAttempt)}
                onClick={() => handleSelect(idx)}
                style={{
                  padding: 'var(--space-3) var(--space-4)',
                  borderRadius: 'var(--radius-xl)',
                  border,
                  backgroundColor: bg,
                  color: 'var(--foreground)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-3)',
                  cursor: hasChecked ? 'default' : 'pointer',
                  textAlign: 'left',
                  fontSize: 'var(--text-sm)',
                  fontWeight: 600,
                  transition: 'all 0.15s ease',
                }}
              >
                <div
                  style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    backgroundColor: isSelected ? 'var(--primary)' : 'var(--neutral-bg)',
                    color: isSelected ? '#ffffff' : 'var(--muted)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '11px',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {String.fromCharCode(65 + idx)}
                </div>
                <span>{opt}</span>
              </button>
            );
          })}
        </div>

        {/* Feedback after checking */}
        {hasChecked && (
          <AnswerFeedback
            isCorrect={isCorrect}
            explanation={pendingAttempt?.explanation ?? currentQ.explanation}
            correctAnswerText={correctIndex === undefined ? undefined : currentQ.options[correctIndex]}
            userAnswerText={selectedOption !== null ? currentQ.options[selectedOption] : undefined}
          />
        )}
        {gradeError && <p role="alert">{gradeError}</p>}

        {/* Next Question / Check Action Button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
          {!hasChecked ? (
            <button
              type="button"
              disabled={selectedOption === null || grading}
              onClick={() => void handleCheck()}
              style={{
                padding: '8px 24px',
                borderRadius: 'var(--radius-full)',
                backgroundColor: selectedOption === null ? 'var(--border)' : 'var(--primary)',
                color: '#ffffff',
                border: 'none',
                fontWeight: 700,
                fontSize: 'var(--text-sm)',
                cursor: selectedOption === null ? 'default' : 'pointer',
              }}
            >
              {grading ? 'Đang lưu…' : gradeError ? 'Thử lại' : 'Kiểm tra'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleNextQuestion}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 24px',
                borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--primary)',
                color: '#ffffff',
                border: 'none',
                fontWeight: 700,
                fontSize: 'var(--text-sm)',
                cursor: 'pointer',
              }}
            >
              <span>{currentQIndex < quiz.length - 1 ? 'Câu tiếp theo' : 'Xem kết quả'}</span>
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
