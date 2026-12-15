import { useRef, useState } from 'react';
import { Brain, CheckCircle2, ChevronRight, RotateCcw, Trophy } from 'lucide-react';
import {
  practiceQuestionBankService,
  type BackendPracticeSession,
  type BackendPracticeSubmitResult,
  type SubmitPracticeAnswerPayload,
} from '../../practice/services/practice-question-bank.service';
import '../student-games-page.css';

/** A short, server-graded game using published questions from the question bank. */
export function VocabularyChallenge() {
  const [level, setLevel] = useState('all');
  const [session, setSession] = useState<BackendPracticeSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<BackendPracticeSubmitResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef(0);
  const requestInFlight = useRef(false);

  async function start() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await practiceQuestionBankService.createPracticeSession({
        hskLevel: level === 'all' ? undefined : Number(level),
        skill: 'vocabulary', type: 'multiple-choice', questionCount: 6, mode: 'random',
      });
      if (!next.questions.length || next.questions.some(q => !q.options || q.options.length < 2)) {
        throw new Error('Chưa có đủ câu hỏi từ vựng phù hợp để bắt đầu.');
      }
      setSession(next);
      setAnswers({});
      setIndex(0);
      setResult(null);
      startedAt.current = Date.now();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể tải thử thách. Vui lòng thử lại.');
    } finally {
      requestInFlight.current = false;
      setBusy(false);
    }
  }

  async function advance() {
    if (!session || requestInFlight.current) return;
    const question = session.questions[index];
    if (!question || answers[question.id] === undefined) return;
    if (index < session.questions.length - 1) {
      setIndex(index + 1);
      return;
    }
    requestInFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const payload: SubmitPracticeAnswerPayload[] = session.questions.map(q => ({
        questionId: q.id, selectedOption: answers[q.id] ?? null,
      }));
      const graded = await practiceQuestionBankService.submitPracticeSession(
        session.sessionId, payload, Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)),
      );
      setResult(graded);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể nộp thử thách. Vui lòng thử lại.');
    } finally {
      requestInFlight.current = false;
      setBusy(false);
    }
  }

  const question = session?.questions[index];
  return <section className="vocab-challenge" aria-labelledby="vocab-challenge-title">
    <header className="vocab-challenge-heading">
      <span className="vocab-challenge-icon"><Brain size={21} /></span>
      <div><p>LUYỆN TẬP CÓ CHẤM ĐIỂM</p><h2 id="vocab-challenge-title">Thử thách từ vựng</h2></div>
    </header>
    {!session && <div className="vocab-challenge-intro">
      <p>Chọn đáp án cho các câu hỏi từ vựng. Hệ thống chấm điểm và cập nhật hồ sơ kỹ năng khi bạn nộp bài.</p>
      <label className="vocab-challenge-level">Cấp độ
        <select value={level} onChange={event => setLevel(event.target.value)} disabled={busy}>
          <option value="all">Mọi cấp độ</option>
          {[1, 2, 3, 4, 5, 6].map(value => <option key={value} value={value}>HSK {value}</option>)}
        </select>
      </label>
      <button type="button" disabled={busy} onClick={() => void start()}>{busy ? 'Đang tải…' : 'Bắt đầu thử thách'} <ChevronRight size={16} /></button>
    </div>}
    {session && question && !result && <div className="vocab-challenge-question">
      <p className="vocab-challenge-progress">Câu {index + 1} / {session.questions.length} · HSK {question.hskLevel}</p>
      <h3>{question.title}</h3>
      {question.instruction && <p>{question.instruction}</p>}
      {question.promptHanzi && <p className="vocab-challenge-prompt" lang="zh">{question.promptHanzi}</p>}
      {question.promptVietnamese && <p>{question.promptVietnamese}</p>}
      <div className="vocab-challenge-options" aria-label="Đáp án">
        {question.options.map((option, optionIndex) => <button key={optionIndex} type="button"
          aria-pressed={answers[question.id] === optionIndex}
          disabled={busy}
          onClick={() => setAnswers(previous => ({ ...previous, [question.id]: optionIndex }))}>
          {String.fromCharCode(65 + optionIndex)}. {option}
        </button>)}
      </div>
      <button type="button" disabled={busy || answers[question.id] === undefined} onClick={() => void advance()}>
        {busy ? 'Đang chấm…' : index === session.questions.length - 1 ? 'Nộp thử thách' : 'Câu tiếp theo'} <ChevronRight size={16} />
      </button>
    </div>}
    {result && <div className="vocab-challenge-result" role="status">
      <Trophy size={22} /><strong>Đúng {result.correctCount} / {result.totalQuestions} câu</strong>
      <span>Đã lưu kết quả · {result.xpAwarded} XP</span>
      <ul>{result.questionResults.map(item => <li key={item.questionId}>
        <CheckCircle2 size={15} /> {item.title} · {item.isCorrect ? 'Đúng' : 'Chưa đúng'}
      </li>)}</ul>
      <button type="button" disabled={busy} onClick={() => void start()}><RotateCcw size={15} /> Chơi lại</button>
    </div>}
    {error && <p className="vocab-challenge-error" role="alert">{error}</p>}
  </section>;
}
