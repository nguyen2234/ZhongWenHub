import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpenCheck, Check, CheckCircle2, ChevronLeft, ChevronRight,
  CircleAlert, Clock3, Flag, LoaderCircle, Search, X,
} from 'lucide-react';
import { mockExamReadService } from '../services/mock-exam.service';
import type { ExamDetail, ExamQuestionItem, ExamSessionRecord, ExamSummary, LocalExamResult } from '../types/exam.types';
import {
  completeExamSession, completeExamWhenExpired, createExamSession, getExamQuestionMode, getExamRemainingSeconds,
  getExamUnsupportedReasons, navigateExamQuestion, parseExamOptions, persistExamRunner,
  persistExamSession, readStoredExamRunner, readStoredExamSession, scoreExamLocally,
  toggleExamQuestionFlag, updateExamAnswer,
} from '../utils/exam-session';
import '../mock-exams-page.css';

const PAGE_SIZE = 10;
const HSK_LEVELS = [1, 2, 3, 4, 5, 6];
type Screen = 'catalog' | 'detail' | 'exam' | 'result';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function formatClock(seconds: number): string {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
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

export const MockExamsPage: React.FC = () => {
  const initialSession = useMemo(() => readStoredExamSession(), []);
  const initialRunnerCache = useMemo(() => readStoredExamRunner(), []);
  const [screen, setScreen] = useState<Screen>(initialSession ? initialSession.status === 'completed' ? 'result' : 'exam' : 'catalog');
  const [session, setSession] = useState<ExamSessionRecord | null>(initialSession);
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
  const [activeExam, setActiveExam] = useState<ExamDetail | null>(() => initialRunnerCache?.id === initialSession?.examId ? initialRunnerCache : null);
  const [selectedExam, setSelectedExam] = useState<ExamDetail | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [reloadDetail, setReloadDetail] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [confirmAction, setConfirmAction] = useState<'finish' | 'leave' | 'discard' | null>(null);
  const [autoFinished, setAutoFinished] = useState(false);
  const activeExamHasScoringData = activeExam?.questions.every((question) => {
    const mode = getExamQuestionMode(question);
    return mode === 'choice'
      ? Number.isInteger(question.correctOptionIndex)
      : mode === 'text' && Boolean(question.correctAnswer?.trim());
  }) ?? false;

  const commitSession = useCallback((next: ExamSessionRecord | null) => {
    setSession(next);
    try {
      persistExamSession(next);
      setSessionError(null);
    } catch {
      setSessionError('Không lưu được tiến độ vào tab này. Hãy giữ trang đang mở để tiếp tục.');
    }
  }, []);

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

  useEffect(() => {
    if (!session || (screen !== 'exam' && screen !== 'result') || (activeExam?.id === session.examId && activeExamHasScoringData)) return;
    const controller = new AbortController();
    setSessionError(null);
    mockExamReadService.getExamDetail(session.examId, controller.signal)
      .then((detail) => {
        if (controller.signal.aborted) return;
        setActiveExam(detail);
        try { persistExamRunner(detail); } catch { /* Session warning is handled by the attempt answer writer. */ }
        if (session.status === 'in-progress' && getExamRemainingSeconds(session, detail.durationMinutes) === 0) {
          commitSession(completeExamWhenExpired(session, detail.durationMinutes));
          setAutoFinished(true);
          setScreen('result');
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setSessionError(errorMessage(error, 'Không tải được đề thi để khôi phục phiên.'));
      });
    return () => controller.abort();
  }, [session?.examId, screen, activeExam?.id, activeExamHasScoringData, reloadDetail, commitSession]);

  useEffect(() => {
    const refreshAfterReconnect = () => setReloadDetail((value) => value + 1);
    window.addEventListener('online', refreshAfterReconnect);
    return () => window.removeEventListener('online', refreshAfterReconnect);
  }, []);

  useEffect(() => {
    if (screen !== 'exam' || !session || session.status !== 'in-progress') return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (activeExam && getExamRemainingSeconds(session, activeExam.durationMinutes, current) === 0) {
        commitSession(completeExamWhenExpired(session, activeExam.durationMinutes, current));
        setAutoFinished(true);
        setScreen('result');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [screen, session, activeExam, commitSession]);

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
  const startExam = (exam: ExamDetail) => {
    if (session?.status === 'in-progress' && session.examId !== exam.id) {
      setDetailError('Bạn đang có một phiên thi trong tab này. Hãy tiếp tục hoặc bỏ phiên đó trước.');
      return;
    }
    const next = session?.status === 'in-progress' && session.examId === exam.id ? session : createExamSession(exam.id);
    commitSession(next);
    try { persistExamRunner(exam); } catch { setSessionError('Không lưu được bản đề an toàn vào tab này. Hãy giữ trang đang mở để tiếp tục.'); }
    setActiveExam(exam);
    setSelectedExam(null);
    setAutoFinished(false);
    setNow(Date.now());
    setScreen('exam');
  };
  const finishExam = (automatic = false) => {
    if (!session || session.status === 'completed') return;
    commitSession(completeExamSession(session));
    setAutoFinished(automatic);
    setConfirmAction(null);
    setScreen('result');
  };
  const discardSession = () => {
    commitSession(null);
    try { persistExamRunner(null); } catch { /* The active tab is ending the saved attempt anyway. */ }
    setSession(null);
    setActiveExam(null);
    setSelectedExam(null);
    setConfirmAction(null);
    setScreen('catalog');
  };
  const goToQuestion = (index: number) => {
    if (!session || !activeExam) return;
    commitSession(navigateExamQuestion(session, index, activeExam.questions.length));
    document.querySelector('.mock-exam-question-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeQuestion = activeExam && session ? activeExam.questions[session.currentQuestionIndex] : undefined;
  const remainingSeconds = activeExam && session?.status === 'in-progress' ? getExamRemainingSeconds(session, activeExam.durationMinutes, now) : 0;
  const answeredCount = activeExam && session ? activeExam.questions.filter((question) => {
    const answer = session.answers[question.id];
    return answer?.kind === 'option' || (answer?.kind === 'text' && Boolean(answer.value.trim()));
  }).length : 0;
  const result: LocalExamResult | null = activeExam && session?.status === 'completed' && activeExamHasScoringData ? scoreExamLocally(activeExam, session) : null;
  const unsupportedReasons = selectedExam ? getExamUnsupportedReasons(selectedExam) : [];
  const sectionSummary = activeExam ? countSections(activeExam.questions) : {};
  const clearFilters = () => { setSearchInput(''); setSearch(''); updateLevel(undefined); };
  const restoreSavedSession = () => {
    if (!session) return;
    setScreen(session.status === 'completed' ? 'result' : 'exam');
    if (activeExam?.id !== session.examId) setReloadDetail((value) => value + 1);
  };

  return (
    <main className="student-mock-exams-page">
      {screen === 'catalog' && (
        <section className="mock-catalog">
          <header className="mock-page-header">
            <div>
              <div className="mock-eyebrow"><BookOpenCheck size={15} /> THI THỬ HSK 2.0</div>
              <h1>Đề thi thử</h1>
              <p>Chọn đề theo cấp độ, xem cấu trúc rồi bắt đầu một lượt làm bài.</p>
            </div>
            <div className="mock-catalog-total"><strong>{isLoading ? '—' : totalCount}</strong><span>đề đã xuất bản</span></div>
          </header>

          {session && (
            <aside className="mock-resume-banner">
              <div>
                <strong>{session.status === 'completed' ? 'Phiên thi gần nhất trong tab này' : 'Bạn có phiên thi chưa hoàn tất'}</strong>
                <p>Tiến độ được giữ trong tab hiện tại; Backend chưa có API lưu hoặc tra cứu lượt thi cá nhân.</p>
              </div>
              <div className="mock-resume-actions">
                <button type="button" className="mock-button mock-button-primary" onClick={restoreSavedSession}>
                  {session.status === 'completed' ? 'Xem kết quả' : 'Tiếp tục'} <ArrowRight size={16} />
                </button>
                <button type="button" className="mock-button mock-button-quiet" onClick={() => setConfirmAction('discard')}>Bỏ phiên</button>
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
            <span>Lượt làm được giữ trong tab trình duyệt; chưa có API nộp hoặc lưu kết quả cá nhân.</span>
            <button type="button" className="mock-button mock-button-primary" disabled={selectedExam.questions.length === 0 || unsupportedReasons.length > 0} onClick={() => startExam(selectedExam)}><BookOpenCheck size={16} /> Bắt đầu lượt thi</button>
          </footer>
        </section>
      )}

      {(screen === 'exam' || screen === 'result') && (
        sessionError && !activeExam ? (
          <div className="mock-state mock-state-error" role="alert"><div><strong>Không khôi phục được phiên thi</strong><p>{sessionError}</p></div><button type="button" className="mock-button mock-button-outline" onClick={() => setReloadDetail((value) => value + 1)}><ArrowRight size={15} /> Thử lại</button><button type="button" className="mock-inline-link" onClick={() => { setScreen('catalog'); setSessionError(null); }}>Quay về danh sách</button></div>
        ) : !activeExam || !session ? (
          <div className="mock-state" aria-live="polite"><LoaderCircle className="mock-spin" size={20} /> Đang khôi phục đề thi…</div>
        ) : screen === 'exam' && session.status === 'in-progress' && activeQuestion ? (
          <section className="mock-exam-room">
            <header className="mock-room-header">
              <button type="button" className="mock-icon-button" aria-label="Tạm rời phòng thi" onClick={() => setConfirmAction('leave')}><ArrowLeft size={18} /></button>
              <div className="mock-room-heading"><span>HSK {activeExam.hskLevel} · {activeExam.code}</span><strong>{activeExam.title}</strong></div>
              <div className={'mock-timer ' + (remainingSeconds <= 300 ? 'is-low' : '')} role="timer" aria-label={'Còn ' + formatClock(remainingSeconds)}><Clock3 size={17} /><span>{formatClock(remainingSeconds)}</span></div>
            </header>
            <div className="mock-room-progress" role="progressbar" aria-label="Tiến độ trả lời" aria-valuemin={0} aria-valuemax={activeExam.questions.length} aria-valuenow={answeredCount}><span style={{ width: (activeExam.questions.length ? answeredCount / activeExam.questions.length * 100 : 0) + '%' }} /></div>
            {sessionError && <p className="mock-inline-error" role="alert">{sessionError}</p>}
            <div className="mock-exam-layout">
              <main className="mock-exam-question-panel">
                <div className="mock-question-context"><span>{activeQuestion.sectionName}</span><span>Câu {session.currentQuestionIndex + 1} / {activeExam.questions.length} · {activeQuestion.points} điểm</span></div>
                <div className="mock-question-heading">
                  <div><span className="mock-question-number">{String(activeQuestion.orderIndex).padStart(2, '0')}</span><h1>{questionPrompt(activeQuestion)}</h1></div>
                  <button type="button" className={'mock-flag-button ' + (session.flaggedQuestionIds.includes(activeQuestion.id) ? 'is-flagged' : '')} aria-pressed={session.flaggedQuestionIds.includes(activeQuestion.id)} onClick={() => commitSession(toggleExamQuestionFlag(session, activeQuestion.id))}><Flag size={16} /> {session.flaggedQuestionIds.includes(activeQuestion.id) ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}</button>
                </div>
                {activeQuestion.promptHanzi && activeQuestion.promptHanzi !== questionPrompt(activeQuestion) && <div className="mock-prompt-hanzi" lang="zh">{activeQuestion.promptHanzi}</div>}
                {activeQuestion.promptPinyin && <p className="mock-prompt-pinyin">{activeQuestion.promptPinyin}</p>}
                {activeQuestion.promptVietnamese && activeQuestion.promptVietnamese !== questionPrompt(activeQuestion) && <p className="mock-prompt-translation">{activeQuestion.promptVietnamese}</p>}
                <div className="mock-answer-area">
                  {getExamQuestionMode(activeQuestion) === 'choice' ? (
                    <div className="mock-option-list" role="radiogroup" aria-label={'Đáp án câu ' + activeQuestion.orderIndex}>
                      {parseExamOptions(activeQuestion.optionsJson).map((option, index) => {
                        const answer = session.answers[activeQuestion.id];
                        const selected = answer?.kind === 'option' && answer.value === index;
                        return <button key={String(index) + option} type="button" role="radio" aria-checked={selected} className={selected ? 'is-selected' : ''} onClick={() => commitSession(updateExamAnswer(session, activeQuestion.id, { kind: 'option', value: index }))}><span>{String.fromCharCode(65 + index)}</span><strong lang="zh">{option}</strong></button>;
                      })}
                    </div>
                  ) : (
                    <label className="mock-answer-input"><span>{activeQuestion.exerciseType.toLowerCase().includes('sentence') ? 'Câu trả lời' : 'Đáp án của bạn'}</span><textarea rows={3} value={session.answers[activeQuestion.id]?.kind === 'text' ? session.answers[activeQuestion.id].value : ''} onChange={(event) => commitSession(updateExamAnswer(session, activeQuestion.id, { kind: 'text', value: event.target.value }))} placeholder="Nhập câu trả lời" autoComplete="off" /></label>
                  )}
                </div>
                <div className="mock-question-navigation">
                  <button type="button" className="mock-button mock-button-outline" disabled={session.currentQuestionIndex <= 0} onClick={() => goToQuestion(session.currentQuestionIndex - 1)}><ChevronLeft size={17} /> Câu trước</button>
                  {session.currentQuestionIndex < activeExam.questions.length - 1 ? <button type="button" className="mock-button mock-button-primary" onClick={() => goToQuestion(session.currentQuestionIndex + 1)}>Câu tiếp <ChevronRight size={17} /></button> : <button type="button" className="mock-button mock-button-primary" onClick={() => setConfirmAction('finish')}>Nộp bài <Check size={17} /></button>}
                </div>
              </main>
              <aside className="mock-question-map">
                <div className="mock-map-heading"><strong>Câu hỏi</strong><span>{answeredCount} / {activeExam.questions.length} đã trả lời</span></div>
                {Object.entries(sectionSummary).map(([section, count]) => {
                  const questions = activeExam.questions.map((question, index) => ({ question, index })).filter(({ question }) => (question.sectionName?.trim() || 'Chưa phân phần') === section);
                  return <section className="mock-map-section" key={section}><h2>{section} <span>{count}</span></h2><div>{questions.map(({ question, index }) => {
                    const answer = session.answers[question.id];
                    const answered = answer?.kind === 'option' || (answer?.kind === 'text' && Boolean(answer.value.trim()));
                    return <button key={question.id} type="button" aria-current={index === session.currentQuestionIndex ? 'step' : undefined} aria-label={'Câu ' + question.orderIndex + (answered ? ', đã trả lời' : ', chưa trả lời') + (session.flaggedQuestionIds.includes(question.id) ? ', cần xem lại' : '')} className={'mock-map-number ' + (answered ? 'is-answered' : '') + (session.flaggedQuestionIds.includes(question.id) ? ' is-flagged' : '')} onClick={() => goToQuestion(index)}>{question.orderIndex}</button>;
                  })}</div></section>;
                })}
                <div className="mock-map-legend"><span><i className="is-answered" /> Đã trả lời</span><span><i className="is-flagged" /> Xem lại</span></div>
                <button type="button" className="mock-finish-link" onClick={() => setConfirmAction('finish')}>Kết thúc lượt thi</button>
              </aside>
            </div>
            {sessionError && <div className="mock-session-notice" role="status">{sessionError}</div>}
          </section>
        ) : screen === 'result' && session.status === 'completed' && !result ? (
          <div className="mock-state mock-state-error" role="status"><div><strong>Phiên đã kết thúc, cần kết nối để đối chiếu đáp án</strong><p>Đề và câu trả lời vẫn còn trong tab. Đáp án sẽ chỉ tải lại từ Backend sau khi có kết nối.</p></div><button type="button" className="mock-button mock-button-outline" onClick={() => setReloadDetail((value) => value + 1)}><ArrowRight size={15} /> Thử tải kết quả</button></div>
        ) : screen === 'result' && result ? (
          <section className="mock-result">
            <header className="mock-result-header"><span className="mock-detail-level">HSK {activeExam.hskLevel} · {activeExam.code}</span><h1>{autoFinished ? 'Hết giờ làm bài' : 'Lượt thi đã kết thúc'}</h1><p>Kết quả được đối chiếu trên thiết bị từ đáp án và điểm số có trong đề. Backend hiện chưa hỗ trợ lưu lượt thi cá nhân.</p></header>
            <div className="mock-result-score"><div><span>Điểm theo đề</span><strong>{result.score} <small>/ {result.maxScore}</small></strong><span>Ngưỡng đạt: {result.passingScore}</span></div><span className={'mock-result-status ' + (result.isPassed ? 'is-pass' : 'is-below')}>{result.isPassed ? 'Đạt ngưỡng đề' : 'Chưa đạt ngưỡng đề'}</span></div>
            <div className="mock-result-counts"><div><CheckCircle2 size={17} /><strong>{result.correctCount}</strong><span>Đúng</span></div><div><CircleAlert size={17} /><strong>{result.incorrectCount}</strong><span>Sai</span></div><div><Clock3 size={17} /><strong>{result.unansweredCount}</strong><span>Chưa trả lời</span></div></div>
            <section className="mock-result-section"><div className="mock-section-heading"><h2>Kết quả theo phần</h2></div>
              {Object.entries(result.questions.reduce<Record<string, { score: number; max: number; correct: number; total: number }>>((groups, item) => {
                const group = groups[item.sectionName] ?? { score: 0, max: 0, correct: 0, total: 0 };
                group.score += item.earnedPoints; group.max += item.points; group.total += 1; if (item.status === 'correct') group.correct += 1;
                groups[item.sectionName] = group; return groups;
              }, {})).map(([section, group]) => <div className="mock-result-section-row" key={section}><strong>{section}</strong><span>{group.correct}/{group.total} câu đúng</span><b>{group.score} / {group.max} điểm</b></div>)}
            </section>
            <section className="mock-result-review"><div className="mock-section-heading"><h2>Đáp án và giải thích</h2><span>{result.questions.length} câu</span></div>
              {result.questions.map((question, index) => {
                const source = activeExam.questions.find((item) => item.id === question.questionId);
                return <article className={'mock-review-row is-' + question.status} key={question.questionId}><span className="mock-review-number">{index + 1}</span><div><strong>{source ? questionPrompt(source) : 'Câu ' + (index + 1)}</strong><p>Trả lời: {question.answerLabel || 'Chưa trả lời'}{question.status !== 'correct' && <><br />Đáp án: {question.correctAnswerLabel || 'Không có dữ liệu đáp án'}</>}</p>{question.explanation && <p className="mock-review-explanation">{question.explanation}</p>}</div><span className="mock-review-points">{question.earnedPoints} / {question.points}</span></article>;
              })}
            </section>
            <footer className="mock-result-footer"><p>Đây không phải kết quả đã lưu trên tài khoản. Không có lịch sử thi cá nhân để tra cứu.</p><button type="button" className="mock-button mock-button-primary" onClick={discardSession}>Về danh sách đề <ArrowRight size={16} /></button></footer>
          </section>
        ) : null
      )}

      {confirmAction && <div className="mock-dialog-backdrop"><section className="mock-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="mock-confirm-title" aria-describedby="mock-confirm-description">
        <button type="button" className="mock-dialog-close" aria-label="Đóng hộp thoại" onClick={() => setConfirmAction(null)}><X size={18} /></button>
        <h2 id="mock-confirm-title">{confirmAction === 'finish' ? 'Nộp lượt thi này?' : confirmAction === 'leave' ? 'Tạm rời phòng thi?' : 'Bỏ phiên thi đang lưu?'}</h2>
        <p id="mock-confirm-description">{confirmAction === 'finish' ? 'Bạn đã trả lời ' + answeredCount + '/' + (activeExam?.questions.length ?? 0) + ' câu. Thao tác sẽ kết thúc phiên trên tab này và mở đáp án.' : confirmAction === 'leave' ? 'Đáp án đã lưu trong tab trình duyệt. Đồng hồ vẫn tính thời gian khi bạn quay lại.' : 'Tiến độ và kết quả của phiên trên tab này sẽ bị xóa.'}</p>
        {confirmAction === 'finish' && <p className="mock-dialog-note">Lượt thi sẽ không được gửi lên máy chủ vì chưa có API nộp bài.</p>}
        <div className="mock-dialog-actions"><button type="button" className="mock-button mock-button-outline" onClick={() => setConfirmAction(null)}>Tiếp tục làm</button>
          {confirmAction === 'finish' ? <button type="button" className="mock-button mock-button-primary" onClick={() => finishExam()}>Nộp bài</button> : confirmAction === 'leave' ? <button type="button" className="mock-button mock-button-primary" onClick={() => { setConfirmAction(null); setScreen('catalog'); }}>Rời phòng</button> : <button type="button" className="mock-button mock-button-danger" onClick={discardSession}>Bỏ phiên</button>}
        </div>
      </section></div>}
    </main>
  );
};

export default MockExamsPage;
