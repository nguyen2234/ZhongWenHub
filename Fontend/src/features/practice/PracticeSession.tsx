import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, AlertCircle, Target, X } from 'lucide-react';
import { useLearningState } from '../learning';
import { ExerciseRenderer, gradeExerciseSubmission } from '../exercise-engine';
import { AudioPlayerButton } from '../lesson/components/AudioPlayerButton';
import { ContextBuilder, useAITutor } from '../ai-tutor';
import { PracticeResult } from './components/PracticeResult';
import {
  practiceQuestionBankService,
  type BackendQuestionResultItem,
  type PracticeQuestionItem,
  type SubmitPracticeAnswerPayload,
} from './services/practice-question-bank.service';
import type { PracticeMode, PracticeSessionResult } from './types';
import { collectPracticeAnswers, mapPracticeSubmitResult } from './practice-session-flow';
import './practice-center.css';

interface PracticeSessionProps {
  mode: PracticeMode;
  title: string;
  subtitle: string;
  hskLevel: number;
  exercises: PracticeQuestionItem[];
  backendSessionId?: string;
  onExit: () => void;
  onContinueRecommended?: () => void;
  onReviewMistakes?: () => void;
}

export const PracticeSession: React.FC<PracticeSessionProps> = ({
  mode,
  title,
  subtitle,
  hskLevel,
  exercises,
  backendSessionId,
  onExit,
  onContinueRecommended,
  onReviewMistakes,
}) => {
  const { recordPracticeAttempt, recordPracticeSession, state: learningState, syncWithServer } = useLearningState();
  const { openAITutor } = useAITutor();

  const isBackendGraded = Boolean(backendSessionId);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [orderedTokens, setOrderedTokens] = useState<string[]>([]);
  const [availableTokens, setAvailableTokens] = useState<string[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<string[]>([]);
  const [matchingSelections, setMatchingSelections] = useState<Array<{ leftId: string; rightId: string }>>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [textAnswer, setTextAnswer] = useState<string>('');
  const [clozeAnswers, setClozeAnswers] = useState<string[]>([]);

  // Store answers across questions when backend-graded session is active (zero answer leak before submit)
  const [collectedAnswers, setCollectedAnswers] = useState<Record<string, SubmitPracticeAnswerPayload>>({});
  const [isSubmittingBackend, setIsSubmittingBackend] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [backendQuestionResults, setBackendQuestionResults] = useState<BackendQuestionResultItem[] | undefined>(
    undefined
  );

  const [hasChecked, setHasChecked] = useState(false);
  const [isCurrentCorrect, setIsCurrentCorrect] = useState(false);
  const [startTime] = useState(() => Date.now());
  const [sessionId] = useState(() => globalThis.crypto?.randomUUID?.() ?? `practice-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const questionStartedAt = useRef(Date.now());
  const questionElapsedMs = useRef<Record<string, number>>({});
  const activeQuestionKey = useRef<string | null>(null);
  const selectionChanges = useRef<Record<string, number>>({});
  const answerRevisions = useRef<Record<string, number>>({});
  const hintOpens = useRef<Record<string, number>>({});
  const [correctCount, setCorrectCount] = useState(0);
  const [mistakeList, setMistakeList] = useState<{ exercise: PracticeQuestionItem; answer: string }[]>([]);
  const [sessionCompleted, setSessionCompleted] = useState(false);
  const [completedResult, setCompletedResult] = useState<PracticeSessionResult | null>(null);

  const currentExercise = exercises[currentIndex];

  useEffect(() => {
    if (!currentExercise) return;
    const now = Date.now();
    if (activeQuestionKey.current) {
      const previousKey = activeQuestionKey.current;
      questionElapsedMs.current[previousKey] = (questionElapsedMs.current[previousKey] ?? 0) + Math.max(0, now - questionStartedAt.current);
    }
    const questionKey = String(currentExercise.id);
    activeQuestionKey.current = questionKey;
    questionStartedAt.current = Date.now();
    const saved = collectedAnswers[String(currentExercise.id)];
    setSelectedOption(saved?.selectedOption ?? null);
    setTextAnswer(saved?.textAnswer ?? '');
    setClozeAnswers(saved?.clozeAnswers ?? []);
    setMatchedPairs(saved?.matchedPairs ?? []);
    setMatchingSelections(saved?.matchingSelections ?? []);
    setSelectedLeft(null);
    setSelectedRight(null);
    setHasChecked(false);
    setIsCurrentCorrect(false);
    setSubmitError(null);

    const usesTokens =
      (currentExercise.type === 'sentence-order' || currentExercise.type === 'listen-order') &&
      Array.isArray(currentExercise.sentenceTokens) &&
      currentExercise.sentenceTokens.length > 0 &&
      (!currentExercise.options || currentExercise.options.length === 0);

    if (usesTokens && currentExercise.sentenceTokens) {
      if (saved?.orderedTokens && saved.orderedTokens.length > 0) {
        setOrderedTokens(saved.orderedTokens);
        setAvailableTokens([]);
      } else {
        setOrderedTokens([]);
        const shuffled = [...currentExercise.sentenceTokens];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        setAvailableTokens(shuffled);
      }
    } else {
      setOrderedTokens([]);
      setAvailableTokens([]);
    }
  }, [currentIndex, currentExercise]);

  if (!exercises || exercises.length === 0) {
    return (
      <div className="practice-empty-session">
        <AlertCircle size={24} />
        <strong>Phiên luyện tập không có câu hỏi</strong>
        <span>Quay lại và thử bộ lọc khác.</span>
        <button type="button" onClick={onExit}>Quay lại luyện tập</button>
      </div>
    );
  }

  const handleSelectToken = (token: string, idx: number) => {
    if (hasChecked) return;
    setOrderedTokens((prev) => [...prev, token]);
    setAvailableTokens((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRemoveToken = (token: string, idx: number) => {
    if (hasChecked) return;
    const key = String(currentExercise.id);
    answerRevisions.current[key] = (answerRevisions.current[key] ?? 0) + 1;
    setAvailableTokens((prev) => [...prev, token]);
    setOrderedTokens((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleLeftClick = (id: string) => {
    if (hasChecked || matchedPairs.includes(id) || matchingSelections.some((selection) => selection.leftId === id)) return;
    setSelectedLeft(id);
    if (selectedRight) checkMatchingPair(id, selectedRight);
  };

  const handleRightClick = (id: string) => {
    if (hasChecked || matchedPairs.includes(id) || matchingSelections.some((selection) => selection.rightId === id)) return;
    setSelectedRight(id);
    if (selectedLeft) checkMatchingPair(selectedLeft, id);
  };

  const checkMatchingPair = (leftId: string, rightId: string) => {
    if (currentExercise.matchingLeftItems && currentExercise.matchingRightItems) {
      const updated = [...matchingSelections, { leftId, rightId }];
      setMatchingSelections(updated);
      setSelectedLeft(null);
      setSelectedRight(null);
      return;
    }
    if (leftId === rightId) {
      const updated = [...matchedPairs, leftId];
      setMatchedPairs(updated);
      setSelectedLeft(null);
      setSelectedRight(null);

      if (!isBackendGraded && updated.length === (currentExercise.matchingPairs?.length || 0)) {
        setIsCurrentCorrect(true);
        setHasChecked(true);
        setCorrectCount((prev) => prev + 1);
        recordPracticeAttempt({
          id: `att-${Date.now()}-${currentExercise.id}`,
          studentId: learningState.studentId,
          exerciseId: String(currentExercise.id),
          knowledgePointId: currentExercise.grammarPoint || currentExercise.title || `ex-${currentExercise.id}`,
          topicTitle: currentExercise.grammarPoint || currentExercise.title,
          category: (currentExercise.skill as any) || 'vocabulary',
          hskLevel: currentExercise.hskLevel || hskLevel,
          userAnswer: 'matched pairs',
          isCorrect: true,
          attemptedAt: new Date().toISOString(),
          sessionId,
          responseTimeMs: (questionElapsedMs.current[String(currentExercise.id)] ?? 0) + Math.max(0, Date.now() - questionStartedAt.current),
        });
      }
    } else {
      const key = String(currentExercise.id);
      selectionChanges.current[key] = (selectionChanges.current[key] ?? 0) + 1;
      setTimeout(() => {
        setSelectedLeft(null);
        setSelectedRight(null);
      }, 400);
    }
  };

  const handleCheck = () => {
    if (!currentExercise || hasChecked || isBackendGraded) return;

    const { isCorrect: right, givenAnswer } = gradeExerciseSubmission(currentExercise, {
      selectedOption,
      orderedTokens,
      matchedPairs,
      textAnswer,
      clozeAnswers,
    });

    setIsCurrentCorrect(right);
    setHasChecked(true);

    recordPracticeAttempt({
      id: `att-${Date.now()}-${currentExercise.id}`,
      studentId: learningState.studentId,
      exerciseId: String(currentExercise.id),
      knowledgePointId: currentExercise.grammarPoint || currentExercise.title || `ex-${currentExercise.id}`,
      topicTitle: currentExercise.grammarPoint || currentExercise.title,
      category: (currentExercise.skill as any) || 'grammar',
      hskLevel: currentExercise.hskLevel || hskLevel,
      userAnswer: String(givenAnswer),
      isCorrect: right,
      attemptedAt: new Date().toISOString(),
      sessionId,
      responseTimeMs: (questionElapsedMs.current[String(currentExercise.id)] ?? 0) + Math.max(0, Date.now() - questionStartedAt.current),
    });

    if (right) {
      setCorrectCount((prev) => prev + 1);
    } else {
      setMistakeList((prev) => [...prev, { exercise: currentExercise, answer: givenAnswer }]);
    }
  };

  const saveCurrentAnswerSnapshot = (wasSkipped = false): Record<string, SubmitPracticeAnswerPayload> => {
    const qId = String(currentExercise.id);
    const updated: Record<string, SubmitPracticeAnswerPayload> = {
      ...collectedAnswers,
      [qId]: {
        questionId: qId,
        responseTimeMs: Math.min(3600000, Math.max(0, (questionElapsedMs.current[qId] ?? 0) + (activeQuestionKey.current === qId ? Date.now() - questionStartedAt.current : 0))),
        selectionChangeCount: selectionChanges.current[qId] ?? 0,
        answerRevisionCount: answerRevisions.current[qId] ?? 0,
        hintOpenCount: hintOpens.current[qId] ?? 0,
        wasSkipped: wasSkipped || (!canProceed && collectedAnswers[qId]?.wasSkipped === true),
        selectedOption,
        orderedTokens,
        matchedPairs,
        matchingSelections: currentExercise.matchingLeftItems ? matchingSelections : undefined,
        textAnswer,
        clozeAnswers,
      },
    };
    setCollectedAnswers(updated);
    return updated;
  };

  const handleBackendAdvanceOrSubmit = async (wasSkipped = false) => {
    const snapshot = saveCurrentAnswerSnapshot(wasSkipped);

    if (currentIndex < exercises.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      return;
    }

    if (!backendSessionId) return;
    setIsSubmittingBackend(true);
    setSubmitError(null);
    try {
      const totalTimeSec = Math.max(5, Math.round((Date.now() - startTime) / 1000));
      const payload = collectPracticeAnswers(exercises, snapshot);

      const res = await practiceQuestionBankService.submitPracticeSession(backendSessionId, payload, totalTimeSec);
      const finalResult = mapPracticeSubmitResult(res, { mode, title, hskLevel });

      setBackendQuestionResults(res.questionResults);
      setCompletedResult(finalResult);
      setSessionCompleted(true);
      if (syncWithServer) {
        void syncWithServer();
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Không thể nộp bài lên máy chủ. Vui lòng thử lại.');
    } finally {
      setIsSubmittingBackend(false);
    }
  };

  const handleSkipQuestion = () => {
    if (!isBackendGraded || !currentExercise || canProceed || isSubmittingBackend) return;
    saveCurrentAnswerSnapshot(true);
    if (currentIndex < exercises.length - 1) setCurrentIndex((prev) => prev + 1);
    else void handleBackendAdvanceOrSubmit(true);
  };

  const handleNext = () => {
    if (isBackendGraded) {
      void handleBackendAdvanceOrSubmit();
      return;
    }

    if (currentIndex < exercises.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      const totalTimeSec = Math.max(5, Math.round((Date.now() - startTime) / 1000));
      const accuracyPct = Math.round((correctCount / exercises.length) * 100);
      const earnedXp = Math.min(100, Math.max(5, correctCount * 5));

      const weakPointsMap: Record<string, number> = {};
      mistakeList.forEach((m) => {
        const point = m.exercise.grammarPoint || m.exercise.title;
        weakPointsMap[point] = (weakPointsMap[point] || 0) + 1;
      });

      const finalResult: PracticeSessionResult = {
        sessionId: 'sess-' + Date.now(),
        mode,
        skillTitle: title,
        hskLevel,
        totalQuestions: exercises.length,
        correctAnswers: correctCount,
        accuracy: accuracyPct,
        timeSpentSeconds: totalTimeSec,
        xpEarned: earnedXp,
        weakPoints: Object.entries(weakPointsMap).map(([t, count]) => ({ title: t, count })),
        mistakeIds: mistakeList.map((m) => m.exercise.id),
      };

      setCompletedResult(finalResult);
      setSessionCompleted(true);
      recordPracticeSession(finalResult);
    }
  };

  const usesTokenBuilder =
    (currentExercise?.type === 'sentence-order' || currentExercise?.type === 'listen-order') &&
    Array.isArray(currentExercise.sentenceTokens) &&
    currentExercise.sentenceTokens.length > 0 &&
    (!currentExercise.options || currentExercise.options.length === 0);

  const hasOptions = Array.isArray(currentExercise?.options) && (currentExercise?.options.length ?? 0) > 0;

  const canProceed = usesTokenBuilder
    ? orderedTokens.length > 0 && availableTokens.length === 0
    : (currentExercise?.type === 'reading-cloze' || (currentExercise?.type === 'listen-fill-blank' && currentExercise.clozeBlanks?.length))
    ? (currentExercise.type !== 'reading-cloze' || Boolean(currentExercise.readingPassage)) &&
      (currentExercise.clozeBlanks?.length || 0) > 0 &&
      currentExercise.clozeBlanks!.every((_, index) => Boolean(clozeAnswers[index]?.trim()))
    : currentExercise?.type === 'matching' && (!hasOptions)
    ? currentExercise.matchingLeftItems
      ? matchingSelections.length === currentExercise.matchingLeftItems.length && currentExercise.matchingLeftItems.length === (currentExercise.matchingRightItems?.length || 0)
      : matchedPairs.length === (currentExercise.matchingPairs?.length || 0)
    : hasOptions
    ? selectedOption !== null
    : textAnswer.trim().length > 0;

  if (sessionCompleted && completedResult) {
    return (
      <PracticeResult
        result={completedResult}
        questionResults={backendQuestionResults}
        onContinueRecommended={() => {
          if (onContinueRecommended) onContinueRecommended();
          else onExit();
        }}
        onReviewMistakes={() => {
          if (onReviewMistakes) onReviewMistakes();
          else onExit();
        }}
        onBackToCenter={onExit}
      />
    );
  }

  const progressPercent = Math.round(((currentIndex + 1) / exercises.length) * 100);

  return (
    <div className="practice-session">
      <header className="practice-session-header">
        <div className="practice-session-header-inner">
          <div className="practice-session-exit">
            <button type="button" onClick={onExit} title="Thoát phiên luyện tập" aria-label="Thoát phiên luyện tập"><X size={17} /></button>
            <div><div className="practice-session-title">{title}</div><div className="practice-session-subtitle">{subtitle} · HSK {currentExercise?.hskLevel || hskLevel}</div></div>
          </div>
          <div className="practice-session-status">
            <div className="practice-session-progress" role="progressbar" aria-label="Tiến độ câu hỏi" aria-valuemin={0} aria-valuemax={exercises.length} aria-valuenow={currentIndex + 1}>
              <span>{currentIndex + 1} / {exercises.length}</span><div><i style={{ width: `${progressPercent}%` }} /></div>
            </div>
            {isBackendGraded && <span className="practice-session-source">Chấm điểm máy chủ</span>}
          </div>
        </div>
      </header>

      <main className="practice-session-content">
        <div className="practice-question-context"><span className="practice-question-index">CÂU {String(currentIndex + 1).padStart(2, '0')}</span><span>{currentExercise.skill ?? 'Tổng hợp'}{currentExercise.difficulty ? ` · ${currentExercise.difficulty}` : ''}</span></div>
        {currentExercise.selectionReasonLabel && <div className="practice-selection-reason"><Target size={15} /><span>{currentExercise.selectionReasonLabel}</span></div>}
        {submitError && <div className="practice-submit-error" role="alert"><AlertCircle size={16} /><span>{submitError}</span></div>}
        {currentExercise.audioUrl && !['listen-choice', 'listen-fill-blank', 'listen-order'].includes(currentExercise.type) && <div className="practice-audio-control"><AudioPlayerButton textToSpeak={currentExercise.promptHanzi || currentExercise.promptPinyin || currentExercise.title} audioUrl={currentExercise.audioUrl} variant="outline" size="md" label="Phát âm thanh câu hỏi" /><span>Nghe lại âm thanh câu hỏi</span></div>}
        <div className="practice-exercise-surface">
          <ExerciseRenderer
            exercise={currentExercise}
            mode={isBackendGraded ? 'exam' : 'practice'}
            hasChecked={hasChecked}
            isCorrect={isCurrentCorrect}
            textAnswer={textAnswer}
            onTextAnswerChange={(value) => {
              if (textAnswer.length > 0 && textAnswer !== value) {
                const key = String(currentExercise.id);
                answerRevisions.current[key] = (answerRevisions.current[key] ?? 0) + 1;
              }
              setTextAnswer(value);
            }}
            clozeAnswers={clozeAnswers}
            onClozeAnswerChange={(index, value) => {
              if (clozeAnswers[index]?.length && clozeAnswers[index] !== value) {
                const key = String(currentExercise.id);
                answerRevisions.current[key] = (answerRevisions.current[key] ?? 0) + 1;
              }
              setClozeAnswers((prev) => { const next = [...prev]; next[index] = value; return next; });
            }}
            selectedOption={selectedOption}
            onSelectOption={(index) => {
              if (selectedOption !== null && selectedOption !== index) {
                const key = String(currentExercise.id);
                selectionChanges.current[key] = (selectionChanges.current[key] ?? 0) + 1;
              }
              setSelectedOption(index);
            }}
            orderedTokens={orderedTokens}
            availableTokens={availableTokens}
            onSelectToken={handleSelectToken}
            onRemoveToken={handleRemoveToken}
            matchedPairs={matchedPairs}
            matchingSelections={matchingSelections}
            selectedLeft={selectedLeft}
            selectedRight={selectedRight}
            onLeftClick={handleLeftClick}
            onRightClick={handleRightClick}
            onAskAI={(ctx) => {
              const key = String(currentExercise.id);
              hintOpens.current[key] = (hintOpens.current[key] ?? 0) + 1;
              const aiCtx = ContextBuilder.build('practice', {
                hskLevel,
                lessonTitle: title,
                grammarPoints: ctx.grammarPoint ? [ctx.grammarPoint] : undefined,
                exerciseContext: {
                  exerciseId: ctx.exerciseId,
                  question: ctx.question,
                  userAnswer: ctx.userAnswer,
                  correctAnswer: ctx.correctAnswer,
                  explanation: ctx.explanation,
                },
              });
              openAITutor(aiCtx, `Giải thích câu hỏi "${ctx.question}" giúp tôi.`);
            }}
          />
        </div>
      </main>

      <footer className="practice-session-footer"><div className="practice-session-footer-inner">
        <div className="practice-session-feedback-copy">
          {isBackendGraded ? 'Các đáp án và lời giải sẽ hiển thị sau khi nộp bài.' : hasChecked ? (isCurrentCorrect ? 'Trả lời chính xác.' : 'Xem lại phần giải thích trước khi tiếp tục.') : 'Chọn hoặc nhập câu trả lời để tiếp tục.'}
        </div>
        <div className="practice-session-buttons">
          {isBackendGraded && !canProceed && <button type="button" disabled={isSubmittingBackend} onClick={handleSkipQuestion}>Bỏ qua câu này</button>}
          {isBackendGraded && <button type="button" disabled={currentIndex === 0 || isSubmittingBackend} onClick={() => { saveCurrentAnswerSnapshot(); setCurrentIndex((prev) => Math.max(0, prev - 1)); }}><ArrowLeft size={15} /> Câu trước</button>}
          {!isBackendGraded && !hasChecked
            ? <button className="is-primary" type="button" disabled={!canProceed} onClick={handleCheck}>Kiểm tra câu trả lời</button>
            : <button className="is-primary" type="button" disabled={isSubmittingBackend || (isBackendGraded && !canProceed)} onClick={handleNext}>
                <span>{isSubmittingBackend ? 'Đang nộp bài…' : currentIndex < exercises.length - 1 ? 'Câu tiếp theo' : isBackendGraded ? 'Nộp bài và xem kết quả' : 'Xem kết quả'}</span><ArrowRight size={15} />
              </button>}
        </div>
      </div></footer>
    </div>
  );
};
