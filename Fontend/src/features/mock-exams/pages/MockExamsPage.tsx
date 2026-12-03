import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpenCheck, Check, CheckCircle2, ChevronLeft, ChevronRight,
  CircleAlert, Clock3, Flag, History, LoaderCircle, Search, X,
} from 'lucide-react';
import { mockExamReadService } from '../services/mock-exam.service';
import { ExamAudioPlayer } from '../components/ExamAudioPlayer';
import type {
  ExamAnswer,
  ExamDetail,
  ExamQuestionItem,
  ExamSummary,
  ServerExamAnswerPayload,
  ServerExamAttempt,
  ServerExamResult,
  StudentExamHistoryItem,
} from '../types/exam.types';
import {
  getExamQuestionMode,
  getExamUnsupportedReasons,
  parseExamOptions,
} from '../utils/exam-session';
import '../mock-exams-page.css';

const PAGE_SIZE = 10;
const HSK_LEVELS = [1, 2, 3, 4, 5, 6];
type Screen = 'catalog' | 'detail' | 'exam' | 'result';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return String(Math.floor(safe / 60)).padStart(2, '0') + ':' + String(safe % 60).padStart(2, '0');
}

function countSections(questions: ExamQuestionItem[]): Record<string, number> {
  return questions.reduce<Record<string, number>>((groups, question) => {
    const name = question.sectionName && question.sectionName.trim() ? question.sectionName.trim() : 'Chưa phân phần';
    groups[name] = (groups[name] ?? 0) + 1;
    return groups;
  }, {});
}

function questionPrompt(question: ExamQuestionItem): string {
  return question.promptVietnamese?.trim() || question.promptHanzi?.trim() || question.exerciseTitle || 'Câu hỏi';
}

function isListeningQuestion(question: ExamQuestionItem): boolean {
  const type = question.exerciseType.trim().toLowerCase().replaceAll('_', '-');
  return type.startsWith('listen')
    || type === 'listening'
    || question.exerciseSkill.toLowerCase().includes('listen')
    || question.sectionName.toLowerCase().includes('nghe');
}

function toUiAnswers(raw: Record<string, ServerExamAnswerPayload>): Record<string, ExamAnswer> {
  const mapped: Record<string, ExamAnswer> = {};
  for (const [qId, payload] of Object.entries(raw ?? {})) {
    if (payload.kind === 'text') {
      mapped[qId] = { kind: 'text', value: payload.textValue ?? '' };
    } else if (typeof payload.optionIndex === 'number') {
      mapped[qId] = { kind: 'option', value: payload.optionIndex };
    }
  }
  return mapped;
}

function toServerAnswers(answers: Record<string, ExamAnswer>): Record<string, ServerExamAnswerPayload> {
  const mapped: Record<string, ServerExamAnswerPayload> = {};
  for (const [qId, ans] of Object.entries(answers)) {
    if (ans.kind === 'option') {
      mapped[qId] = { kind: 'option', optionIndex: ans.value };
    } else {
      mapped[qId] = { kind: 'text', textValue: ans.value };
    }
  }
  return mapped;
}

function parseUtcTimestampMs(value?: string | null): number {
  if (!value) return Number.NaN;
  const trimmed = value.trim();
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  return Date.parse(!hasZone && /^\d{4}-\d{2}-\d{2}T/.test(trimmed) ? `${trimmed}Z` : trimmed);
}

export const MockExamsPage: React.FC = () => {
  const [screen, setScreen] = useState<Screen>('catalog');
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [hskLevel, setHskLevel] = useState<number | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadList, setReloadList] = useState(0);

  const [selectedExam, setSelectedExam] = useState<ExamDetail | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [startingExamId, setStartingExamId] = useState<string | null>(null);

  const [activeAttempt, setActiveAttempt] = useState<ServerExamAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, ExamAnswer>>({});
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [officialResult, setOfficialResult] = useState<ServerExamResult | null>(null);
  const [history, setHistory] = useState<StudentExamHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'finish' | 'leave' | null>(null);
  const [autoFinished, setAutoFinished] = useState(false);

  const clientSeqRef = useRef(0);
  const clockOffsetMsRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);
  const submittingRef = useRef(false);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await mockExamReadService.getMyAttempts(1, 10);
      setHistory(res.items);
    } catch {
      // Unauthenticated or transient failure; catalog still works
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setListError(null);
    mockExamReadService.getExams({ page, pageSize: PAGE_SIZE, hskLevel, search }, controller.signal)
      .then((response) => {
        setExams(response.items);
        setTotalPages(response.totalPages);
        setTotalCount(response.totalCount);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setListError(errorMessage(error, 'Không tải được danh sách đề thi.'));
      })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [page, hskLevel, search, reloadList]);

  const hydrateAttempt = useCallback((attempt: ServerExamAttempt) => {
    const serverNowMs = parseUtcTimestampMs(attempt.serverNow);
    clockOffsetMsRef.current = Number.isNaN(serverNowMs) ? 0 : serverNowMs - Date.now();
    clientSeqRef.current = attempt.version;
    setActiveAttempt(attempt);
    setAnswers(toUiAnswers(attempt.answers));
    setFlaggedIds(attempt.flaggedQuestionIds ?? []);
    setCurrentIndex(Math.max(0, Math.min(attempt.questions.length - 1, attempt.currentQuestionIndex || 0)));
    setRemainingSeconds(attempt.remainingSeconds);
    setSessionError(null);
  }, []);

  const handleSubmitAttempt = useCallback(async (automatic = false) => {
    if (!activeAttempt || submittingRef.current) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setSessionError(null);
    try {
      const result = await mockExamReadService.submitAttempt(activeAttempt.attemptId, {
        currentQuestionIndex: currentIndex,
        flaggedQuestionIds: flaggedIds,
        answers: toServerAnswers(answers),
      });
      setOfficialResult(result);
      setActiveAttempt(null);
      setAutoFinished(automatic);
      setConfirmAction(null);
      setScreen('result');
      void loadHistory();
    } catch (error) {
      setSessionError(errorMessage(error, 'Không thể nộp bài thi lên máy chủ. Vui lòng thử lại.'));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [activeAttempt, currentIndex, flaggedIds, answers, loadHistory]);

  useEffect(() => {
    if (screen !== 'exam' || !activeAttempt || activeAttempt.status !== 'IN_PROGRESS') return;
    const expiresMs = parseUtcTimestampMs(activeAttempt.expiresAt);
    if (Number.isNaN(expiresMs)) return;

    const tick = () => {
      const estimatedServerNow = Date.now() + clockOffsetMsRef.current;
      const secs = Math.max(0, Math.ceil((expiresMs - estimatedServerNow) / 1000));
      setRemainingSeconds(secs);
      if (secs === 0 && !submittingRef.current) {
        void handleSubmitAttempt(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [screen, activeAttempt, handleSubmitAttempt]);

  const scheduleAutosave = useCallback((
    nextAnswers: Record<string, ExamAnswer>,
    nextFlags: string[],
    nextIndex: number
  ) => {
    if (!activeAttempt || activeAttempt.status !== 'IN_PROGRESS') return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    const seq = ++clientSeqRef.current;
    saveTimerRef.current = window.setTimeout(() => {
      mockExamReadService.saveAttemptAnswers(activeAttempt.attemptId, {
        clientSequence: seq,
        currentQuestionIndex: nextIndex,
        flaggedQuestionIds: nextFlags,
        answers: toServerAnswers(nextAnswers),
      }).catch((error: unknown) => {
        setSessionError(errorMessage(error, 'Không đồng bộ được bản nháp lên máy chủ.'));
      });
    }, 350);
  }, [activeAttempt]);

  useEffect(() => () => {
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
  }, []);

  const updateLevel = (level?: number) => { setHskLevel(level); setPage(1); };

  const openExamDetail = async (exam: ExamSummary) => {
    setDetailLoadingId(exam.id);
    setDetailError(null);
    setSelectedExam(null);
    try {
      const detail = await mockExamReadService.getExamDetail(exam.id);
      setSelectedExam(detail);
      setScreen('detail');
    } catch (error) {
      setDetailError(errorMessage(error, 'Không tải được cấu trúc và câu hỏi của đề thi.'));
    } finally {
      setDetailLoadingId(null);
    }
  };

  const startExam = async (exam: ExamDetail) => {
    setStartingExamId(exam.id);
    setDetailError(null);
    try {
      const attempt = await mockExamReadService.startAttempt(exam.id);
      hydrateAttempt(attempt);
      setSelectedExam(null);
      setOfficialResult(null);
      setAutoFinished(false);
      setScreen('exam');
    } catch (error) {
      setDetailError(errorMessage(error, 'Không thể bắt đầu lượt thi. Vui lòng đăng nhập và thử lại.'));
    } finally {
      setStartingExamId(null);
    }
  };

  const resumeAttemptById = async (attemptId: string) => {
    setSessionError(null);
    try {
      const attempt = await mockExamReadService.getAttempt(attemptId);
      if (attempt.status !== 'IN_PROGRESS') {
        const res = await mockExamReadService.getAttemptResult(attemptId);
        setOfficialResult(res);
        setScreen('result');
        return;
      }
      hydrateAttempt(attempt);
      setOfficialResult(null);
      setAutoFinished(false);
      setScreen('exam');
    } catch (error) {
      setListError(errorMessage(error, 'Không thể khôi phục lượt thi.'));
    }
  };

  const openHistoryResult = async (attemptId: string) => {
    try {
      const res = await mockExamReadService.getAttemptResult(attemptId);
      setOfficialResult(res);
      setAutoFinished(res.status === 'EXPIRED');
      setScreen('result');
    } catch (error) {
      setListError(errorMessage(error, 'Không tải được kết quả lượt thi.'));
    }
  };

  const updateAnswer = (questionId: string, nextAnswer: ExamAnswer) => {
    const nextAnswers = { ...answers, [questionId]: nextAnswer };
    setAnswers(nextAnswers);
    scheduleAutosave(nextAnswers, flaggedIds, currentIndex);
  };

  const toggleFlag = (questionId: string) => {
    const nextFlags = flaggedIds.includes(questionId)
      ? flaggedIds.filter((id) => id !== questionId)
      : [...flaggedIds, questionId];
    setFlaggedIds(nextFlags);
    scheduleAutosave(answers, nextFlags, currentIndex);
  };

  const goToQuestion = (index: number) => {
    if (!activeAttempt) return;
    const clamped = Math.max(0, Math.min(activeAttempt.questions.length - 1, Math.trunc(index)));
    setCurrentIndex(clamped);
    scheduleAutosave(answers, flaggedIds, clamped);
    document.querySelector('.mock-exam-question-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeQuestion = activeAttempt ? activeAttempt.questions[currentIndex] : undefined;
  const answeredCount = activeAttempt ? activeAttempt.questions.filter((question) => {
    const answer = answers[question.id];
    return answer?.kind === 'option' || (answer?.kind === 'text' && Boolean(answer.value.trim()));
  }).length : 0;
  const unsupportedReasons = selectedExam ? getExamUnsupportedReasons(selectedExam) : [];
  const sectionSummary = activeAttempt ? countSections(activeAttempt.questions) : {};
  const clearFilters = () => { setSearchInput(''); setSearch(''); updateLevel(undefined); };
  const inProgressAttempt = history.find((item) => item.status === 'IN_PROGRESS');

  return (
    <main className="student-mock-exams-page">
      {screen === 'catalog' && (
        <section className="mock-catalog">
          <header className="mock-page-header">
            <div>
              <div className="mock-eyebrow"><BookOpenCheck size={15} /> THI THỬ HSK 2.0</div>
              <h1>Đề thi thử</h1>
              <p>Chọn đề theo cấp độ, xem cấu trúc rồi bắt đầu một lượt làm bài chính thức.</p>
            </div>
            <div className="mock-catalog-total"><strong>{isLoading ? '—' : totalCount}</strong><span>đề đã xuất bản</span></div>
          </header>

          {inProgressAttempt && (
            <aside className="mock-resume-banner">
              <div>
                <strong>Bạn có lượt thi đang làm dở: {inProgressAttempt.examTitle}</strong>
                <p>Tiến độ và thời gian được đồng bộ trên máy chủ. Bạn có thể tiếp tục làm bài ngay.</p>
              </div>
              <div className="mock-resume-actions">
                <button type="button" className="mock-button mock-button-primary" onClick={() => void resumeAttemptById(inProgressAttempt.attemptId)}>
                  Tiếp tục làm bài <ArrowRight size={16} />
                </button>
              </div>
            </aside>
          )}

          <section className="mock-catalog-tools" aria-label="Tìm kiếm và lọc đề thi">
            <label className="mock-search">
              <Search size={18} aria-hidden="true" />
              <input type="search" value={searchInput} onChange={(event) => { setSearchInput(event.target.value); setPage(1); }} placeholder="Tìm theo tên hoặc mã đề" aria-label="Tìm theo tên hoặc mã đề" />
              {searchInput && <button type="button" aria-label="Xóa nội dung tìm kiếm" onClick={() => setSearchInput('')}><X size={16} /></button>}
            </label>
            <div className="mock-hsk-filters" role="group" aria-label="Lọc cấp độ HSK">
              <button type="button" aria-pressed={!hskLevel} onClick={() => updateLevel(undefined)}>Tất cả</button>
              {HSK_LEVELS.map((level) => <button key={level} type="button" aria-pressed={hskLevel === level} onClick={() => updateLevel(level)}>HSK {level}</button>)}
            </div>
          </section>

          {listError ? (
            <div className="mock-state mock-state-error" role="alert">
              <div><strong>Không tải được danh sách đề thi</strong><p>{listError}</p></div>
              <button type="button" className="mock-button mock-button-outline" onClick={() => setReloadList((value) => value + 1)}><ArrowRight size={15} /> Thử lại</button>
            </div>
          ) : isLoading ? (
            <div className="mock-exam-list" aria-label="Đang tải danh sách đề thi" aria-busy="true">{Array.from({ length: 4 }, (_, index) => <div key={index} className="mock-exam-skeleton" />)}</div>
          ) : exams.length === 0 ? (
            <div className="mock-state"><p>{search || hskLevel ? 'Không có đề thi nào khớp với bộ lọc hiện tại.' : 'Chưa có đề thi thử HSK nào được xuất bản.'}</p>{(search || hskLevel) && <button type="button" className="mock-inline-link" onClick={clearFilters}>Xóa bộ lọc</button>}</div>
          ) : (
            <>
              <div className="mock-list-heading"><span>{totalCount} đề thi</span><span>Chọn “Xem cấu trúc” để kiểm tra từng phần</span></div>
              <div className="mock-exam-list">
                {exams.map((exam) => (
                  <article className="mock-exam-row" key={exam.id}>
                    <div className="mock-exam-level" aria-label={'HSK ' + exam.hskLevel}>{exam.hskLevel}</div>
                    <div className="mock-exam-copy">
                      <span className="mock-exam-code">{exam.code}</span>
                      <h2>{exam.title}</h2>
                      {exam.description && <p>{exam.description}</p>}
                      <div className="mock-exam-meta">
                        <span><Clock3 size={15} /> {exam.durationMinutes} phút</span>
                        <span><BookOpenCheck size={15} /> {exam.questionCount} câu</span>
                        <span>{exam.totalPoints} điểm tối đa</span>
                      </div>
                    </div>
                    <button type="button" className="mock-button mock-button-outline" disabled={detailLoadingId === exam.id} onClick={() => void openExamDetail(exam)}>
                      {detailLoadingId === exam.id && <LoaderCircle className="mock-spin" size={16} />}
                      {detailLoadingId === exam.id ? 'Đang tải' : 'Xem cấu trúc'} <ChevronRight size={16} />
                    </button>
                  </article>
                ))}
              </div>
              {detailError && <p className="mock-inline-error" role="alert">{detailError}</p>}
              {totalPages > 1 && (
                <nav className="mock-pagination" aria-label="Phân trang đề thi">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={16} /> Trước</button>
                  <span>Trang {page} / {totalPages}</span>
                  <button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Sau <ChevronRight size={16} /></button>
                </nav>
              )}
            </>
          )}

          {!historyLoading && history.length > 0 && (
            <section className="mock-detail-section mock-history-section">
              <div className="mock-section-heading">
                <h2><History size={17} aria-hidden="true" /> Lịch sử thi gần đây</h2>
                <span>{history.length} lượt</span>
              </div>
              <div className="mock-section-list">
                {history.map((item) => (
                  <div key={item.attemptId} className="mock-history-row">
                    <div>
                      <strong>{item.examTitle}</strong>
                      <span>HSK {item.hskLevel} · {item.status === 'IN_PROGRESS' ? 'Đang làm dở' : `${item.score}/${item.maxScore} điểm`}</span>
                    </div>
                    {item.status === 'IN_PROGRESS' ? (
                      <button type="button" className="mock-button mock-button-outline" onClick={() => void resumeAttemptById(item.attemptId)}>Tiếp tục</button>
                    ) : (
                      <button type="button" className="mock-button mock-button-outline" onClick={() => void openHistoryResult(item.attemptId)}>Xem kết quả</button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </section>
      )}

      {screen === 'detail' && selectedExam && (
        <section className="mock-detail">
          <button type="button" className="mock-back-link" onClick={() => { setScreen('catalog'); setDetailError(null); }}><ArrowLeft size={16} /> Danh sách đề thi</button>
          <header className="mock-detail-header"><span className="mock-detail-level">HSK {selectedExam.hskLevel} · {selectedExam.code}</span><h1>{selectedExam.title}</h1>{selectedExam.description && <p>{selectedExam.description}</p>}</header>
          <div className="mock-detail-facts">
            <div><span>Thời lượng</span><strong>{selectedExam.durationMinutes} phút</strong></div>
            <div><span>Số câu hỏi</span><strong>{selectedExam.questions.length}</strong></div>
            <div><span>Tổng điểm</span><strong>{selectedExam.totalPoints}</strong></div>
            <div><span>Điểm đạt theo đề</span><strong>{selectedExam.passingScore}</strong></div>
          </div>
          <section className="mock-detail-section">
            <div className="mock-section-heading"><h2>Cấu trúc đề</h2><span>{selectedExam.questions.length} câu</span></div>
            {selectedExam.questions.length === 0 ? <p className="mock-empty-line">Đề thi chưa có câu hỏi.</p> : <div className="mock-section-list">{Object.entries(countSections(selectedExam.questions)).map(([name, count]) => <div key={name}><span>{name}</span><strong>{count} câu</strong></div>)}</div>}
          </section>
          {selectedExam.instructions && <section className="mock-detail-section"><h2>Hướng dẫn làm bài</h2><p className="mock-instructions">{selectedExam.instructions}</p></section>}
          {detailError && <p className="mock-inline-error" role="alert">{detailError}</p>}
          {unsupportedReasons.length > 0 && <div className="mock-availability-note"><CircleAlert size={18} /><div><strong>Đề này có dạng câu hỏi chưa thể làm trong giao diện hiện tại</strong><ul>{unsupportedReasons.slice(0, 4).map((reason) => <li key={reason}>{reason}</li>)}</ul></div></div>}
          <footer className="mock-detail-footer">
            <span>Lượt thi và đáp án được quản lý, chấm điểm và lưu trữ chính thức trên máy chủ.</span>
            <button
              type="button"
              className="mock-button mock-button-primary"
              disabled={selectedExam.questions.length === 0 || unsupportedReasons.length > 0 || startingExamId === selectedExam.id}
              onClick={() => void startExam(selectedExam)}
            >
              {startingExamId === selectedExam.id ? <LoaderCircle className="mock-spin" size={16} /> : <BookOpenCheck size={16} />}
              {startingExamId === selectedExam.id ? 'Đang khởi tạo...' : 'Bắt đầu lượt thi'}
            </button>
          </footer>
        </section>
      )}

      {screen === 'exam' && activeAttempt && activeQuestion && (
        <section className="mock-exam-room">
          <header className="mock-room-header">
            <button type="button" className="mock-icon-button" aria-label="Tạm rời phòng thi" onClick={() => setConfirmAction('leave')}><ArrowLeft size={18} /></button>
            <div className="mock-room-heading"><span>HSK {activeAttempt.hskLevel} · {activeAttempt.examCode}</span><strong>{activeAttempt.examTitle}</strong></div>
            <div className={'mock-timer ' + (remainingSeconds <= 300 ? 'is-low' : '')} role="timer" aria-label={'Còn ' + formatClock(remainingSeconds)}><Clock3 size={17} /><span>{formatClock(remainingSeconds)}</span></div>
          </header>
          <div className="mock-room-progress" role="progressbar" aria-label="Tiến độ trả lời" aria-valuemin={0} aria-valuemax={activeAttempt.questions.length} aria-valuenow={answeredCount}><span style={{ width: (activeAttempt.questions.length ? answeredCount / activeAttempt.questions.length * 100 : 0) + '%' }} /></div>
          {sessionError && <p className="mock-inline-error" role="alert">{sessionError}</p>}
          <div className="mock-exam-layout">
            <main className="mock-exam-question-panel">
              <div className="mock-question-context"><span>{activeQuestion.sectionName}</span><span>Câu {currentIndex + 1} / {activeAttempt.questions.length} · {activeQuestion.points} điểm</span></div>
              <div className="mock-question-heading">
                <div><span className="mock-question-number">{String(activeQuestion.orderIndex).padStart(2, '0')}</span><h1>{questionPrompt(activeQuestion)}</h1></div>
                <button type="button" className={'mock-flag-button ' + (flaggedIds.includes(activeQuestion.id) ? 'is-flagged' : '')} aria-pressed={flaggedIds.includes(activeQuestion.id)} onClick={() => toggleFlag(activeQuestion.id)}><Flag size={16} /> {flaggedIds.includes(activeQuestion.id) ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}</button>
              </div>
              {isListeningQuestion(activeQuestion) && (
                <ExamAudioPlayer
                  attemptId={activeAttempt.attemptId}
                  questionId={activeQuestion.id}
                  audioUrl={activeQuestion.audioUrl}
                />
              )}
              {activeQuestion.promptHanzi && activeQuestion.promptHanzi !== questionPrompt(activeQuestion) && <div className="mock-prompt-hanzi" lang="zh">{activeQuestion.promptHanzi}</div>}
              {activeQuestion.promptPinyin && <p className="mock-prompt-pinyin">{activeQuestion.promptPinyin}</p>}
              {activeQuestion.promptVietnamese && activeQuestion.promptVietnamese !== questionPrompt(activeQuestion) && <p className="mock-prompt-translation">{activeQuestion.promptVietnamese}</p>}
              <div className="mock-answer-area">
                {getExamQuestionMode(activeQuestion) === 'choice' ? (
                  <div className="mock-option-list" role="radiogroup" aria-label={'Đáp án câu ' + activeQuestion.orderIndex}>
                    {parseExamOptions(activeQuestion.optionsJson).map((option, index) => {
                      const answer = answers[activeQuestion.id];
                      const selected = answer?.kind === 'option' && answer.value === index;
                      return <button key={String(index) + option} type="button" role="radio" aria-checked={selected} className={selected ? 'is-selected' : ''} onClick={() => updateAnswer(activeQuestion.id, { kind: 'option', value: index })}><span>{String.fromCharCode(65 + index)}</span><strong lang="zh">{option}</strong></button>;
                    })}
                  </div>
                ) : (
                  <label className="mock-answer-input"><span>{activeQuestion.exerciseType.toLowerCase().includes('sentence') ? 'Câu trả lời' : 'Đáp án của bạn'}</span><textarea rows={3} value={answers[activeQuestion.id]?.kind === 'text' ? answers[activeQuestion.id].value : ''} onChange={(event) => updateAnswer(activeQuestion.id, { kind: 'text', value: event.target.value })} placeholder="Nhập câu trả lời" autoComplete="off" /></label>
                )}
              </div>
              <div className="mock-question-navigation">
                <button type="button" className="mock-button mock-button-outline" disabled={currentIndex <= 0} onClick={() => goToQuestion(currentIndex - 1)}><ChevronLeft size={17} /> Câu trước</button>
                {currentIndex < activeAttempt.questions.length - 1 ? <button type="button" className="mock-button mock-button-primary" onClick={() => goToQuestion(currentIndex + 1)}>Câu tiếp <ChevronRight size={17} /></button> : <button type="button" className="mock-button mock-button-primary" disabled={isSubmitting} onClick={() => setConfirmAction('finish')}>Nộp bài <Check size={17} /></button>}
              </div>
            </main>
            <aside className="mock-question-map">
              <div className="mock-map-heading"><strong>Câu hỏi</strong><span>{answeredCount} / {activeAttempt.questions.length} đã trả lời</span></div>
              {Object.entries(sectionSummary).map(([section, count]) => {
                const questions = activeAttempt.questions.map((question, index) => ({ question, index })).filter(({ question }) => (question.sectionName?.trim() || 'Chưa phân phần') === section);
                return <section className="mock-map-section" key={section}><h2>{section} <span>{count}</span></h2><div>{questions.map(({ question, index }) => {
                  const answer = answers[question.id];
                  const answered = answer?.kind === 'option' || (answer?.kind === 'text' && Boolean(answer.value.trim()));
                  return <button key={question.id} type="button" aria-current={index === currentIndex ? 'step' : undefined} aria-label={'Câu ' + question.orderIndex + (answered ? ', đã trả lời' : ', chưa trả lời') + (flaggedIds.includes(question.id) ? ', cần xem lại' : '')} className={'mock-map-number ' + (answered ? 'is-answered' : '') + (flaggedIds.includes(question.id) ? ' is-flagged' : '')} onClick={() => goToQuestion(index)}>{question.orderIndex}</button>;
                })}</div></section>;
              })}
              <div className="mock-map-legend"><span><i className="is-answered" /> Đã trả lời</span><span><i className="is-flagged" /> Xem lại</span></div>
              <button type="button" className="mock-finish-link" disabled={isSubmitting} onClick={() => setConfirmAction('finish')}>Kết thúc lượt thi</button>
            </aside>
          </div>
        </section>
      )}

      {screen === 'result' && officialResult && (
        <section className="mock-result">
          <header className="mock-result-header"><span className="mock-detail-level">HSK {officialResult.hskLevel} · {officialResult.examCode}</span><h1>{autoFinished ? 'Hết giờ làm bài' : 'Kết quả thi chính thức'}</h1><p>Điểm số được chấm trực tiếp trên máy chủ và đã lưu vào hồ sơ học tập của bạn.{officialResult.xpAwarded > 0 ? ` (+${officialResult.xpAwarded} XP)` : ''}</p></header>
          <div className="mock-result-score"><div><span>Điểm chính thức</span><strong>{officialResult.score} <small>/ {officialResult.maxScore}</small></strong><span>Ngưỡng đạt: {officialResult.passingScore}</span></div><span className={'mock-result-status ' + (officialResult.isPassed ? 'is-pass' : 'is-below')}>{officialResult.isPassed ? 'Đạt' : 'Chưa đạt'}</span></div>
          <div className="mock-result-counts"><div><CheckCircle2 size={17} /><strong>{officialResult.correctCount}</strong><span>Đúng</span></div><div><CircleAlert size={17} /><strong>{officialResult.incorrectCount}</strong><span>Sai</span></div><div><Clock3 size={17} /><strong>{officialResult.unansweredCount}</strong><span>Chưa trả lời</span></div></div>
          <section className="mock-result-section"><div className="mock-section-heading"><h2>Kết quả theo phần</h2></div>
            {Object.entries(officialResult.questions.reduce<Record<string, { score: number; max: number; correct: number; total: number }>>((groups, item) => {
              const group = groups[item.sectionName] ?? { score: 0, max: 0, correct: 0, total: 0 };
              group.score += item.earnedPoints; group.max += item.points; group.total += 1; if (item.status === 'correct') group.correct += 1;
              groups[item.sectionName] = group; return groups;
            }, {})).map(([section, group]) => <div className="mock-result-section-row" key={section}><strong>{section}</strong><span>{group.correct}/{group.total} câu đúng</span><b>{group.score} / {group.max} điểm</b></div>)}
          </section>
          <section className="mock-result-review"><div className="mock-section-heading"><h2>Đáp án và giải thích</h2><span>{officialResult.questions.length} câu</span></div>
            {officialResult.questions.map((question, index) => (
              <article className={'mock-review-row is-' + question.status} key={question.questionId}>
                <span className="mock-review-number">{index + 1}</span>
                <div>
                  <strong>{question.promptVietnamese?.trim() || question.promptHanzi?.trim() || question.exerciseTitle || 'Câu ' + (index + 1)}</strong>
                  <p>
                    Trả lời: {question.studentAnswerLabel || 'Chưa trả lời'}
                    {question.status !== 'correct' && <><br />Đáp án: {question.correctAnswerLabel || 'Không có dữ liệu đáp án'}</>}
                  </p>
                  {question.explanation && <p className="mock-review-explanation">{question.explanation}</p>}
                </div>
                <span className="mock-review-points">{question.earnedPoints} / {question.points}</span>
              </article>
            ))}
          </section>
          <footer className="mock-result-footer"><p>Kết quả đã được ghi nhận vào lịch sử thi cá nhân.</p><button type="button" className="mock-button mock-button-primary" onClick={() => { setOfficialResult(null); setScreen('catalog'); }}>Về danh sách đề <ArrowRight size={16} /></button></footer>
        </section>
      )}

      {confirmAction && <div className="mock-dialog-backdrop"><section className="mock-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="mock-confirm-title" aria-describedby="mock-confirm-description">
        <button type="button" className="mock-dialog-close" aria-label="Đóng hộp thoại" onClick={() => setConfirmAction(null)}><X size={18} /></button>
        <h2 id="mock-confirm-title">{confirmAction === 'finish' ? 'Nộp lượt thi này?' : 'Tạm rời phòng thi?'}</h2>
        <p id="mock-confirm-description">{confirmAction === 'finish' ? 'Bạn đã trả lời ' + answeredCount + '/' + (activeAttempt?.questions.length ?? 0) + ' câu. Hệ thống sẽ chấm điểm chính thức và mở đáp án.' : 'Đáp án đã được lưu trên máy chủ. Đồng hồ vẫn tính thời gian khi bạn quay lại.'}</p>
        <div className="mock-dialog-actions"><button type="button" className="mock-button mock-button-outline" onClick={() => setConfirmAction(null)}>Tiếp tục làm</button>
          {confirmAction === 'finish' ? (
            <button type="button" className="mock-button mock-button-primary" disabled={isSubmitting} onClick={() => void handleSubmitAttempt(false)}>
              {isSubmitting ? 'Đang nộp...' : 'Nộp bài'}
            </button>
          ) : (
            <button type="button" className="mock-button mock-button-primary" onClick={() => { setConfirmAction(null); setScreen('catalog'); void loadHistory(); }}>Rời phòng</button>
          )}
        </div>
      </section></div>}
    </main>
  );
};

export default MockExamsPage;
