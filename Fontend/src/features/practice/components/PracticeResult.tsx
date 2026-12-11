import React, { useState } from 'react';
import { ArrowRight, Check, CircleAlert, Flag, Home, RotateCcw, X, XCircle, Zap } from 'lucide-react';
import type { PracticeSessionResult } from '../types';
import { practiceQuestionBankService, type BackendQuestionResultItem } from '../services/practice-question-bank.service';

interface PracticeResultProps {
  result: PracticeSessionResult;
  questionResults?: BackendQuestionResultItem[];
  onContinueRecommended: () => void;
  onReviewMistakes: () => void;
  onBackToCenter: () => void;
}

export const PracticeResult: React.FC<PracticeResultProps> = ({ result, questionResults, onContinueRecommended, onReviewMistakes, onBackToCenter }) => {
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportedIds, setReportedIds] = useState<Record<string, string>>({});
  const [reportBusy, setReportBusy] = useState(false);

  const submitReport = async (questionId: string) => {
    setReportBusy(true);
    try {
      await practiceQuestionBankService.reportQuestion(questionId, reportReason.trim() || 'Câu hỏi hoặc giải thích chưa chính xác');
      setReportedIds((current) => ({ ...current, [questionId]: 'Đã gửi để kiểm duyệt.' }));
      setReportingId(null);
      setReportReason('');
    } catch {
      setReportedIds((current) => ({ ...current, [questionId]: 'Chưa gửi được. Hãy thử lại sau.' }));
    } finally {
      setReportBusy(false);
    }
  };

  const time = `${Math.floor(result.timeSpentSeconds / 60)}:${String(result.timeSpentSeconds % 60).padStart(2, '0')}`;

  return (
    <main className="practice-result-page">
      <header className="practice-result-heading"><div><div className="practice-eyebrow"><Check size={15} /> PHIÊN ĐÃ CHẤM</div><h1>Kết quả luyện tập</h1><p>{result.skillTitle} · HSK {result.hskLevel}</p></div><button className="practice-result-back" type="button" onClick={onBackToCenter}><Home size={15} /> Về kho luyện tập</button></header>

      <section className="practice-result-metrics" aria-label="Kết quả phiên luyện tập">
        <div><span>Độ chính xác</span><strong>{result.accuracy}%</strong><small>{result.correctAnswers} / {result.totalQuestions} câu đúng</small></div>
        <div><span>Đã trả lời đúng</span><strong>{result.correctAnswers}<small> / {result.totalQuestions}</small></strong><small>Được chấm bởi máy chủ</small></div>
        <div><span>Thời gian</span><strong>{time}</strong><small>Thời lượng làm bài</small></div>
        <div><span>Kinh nghiệm</span><strong><Zap size={17} /> +{result.xpEarned} XP</strong><small>Đã ghi nhận từ phiên này</small></div>
      </section>

      {result.weakPoints.length > 0 && <section className="practice-result-alert"><CircleAlert size={16} /><span>Cần xem lại: {result.weakPoints.map((point) => `${point.title} (${point.count})`).join(' · ')}</span></section>}

      <section className="practice-answer-review" aria-labelledby="practice-review-title">
        <h2 id="practice-review-title">Đáp án và giải thích · {questionResults?.length ?? 0} câu</h2>
        {questionResults?.length ? questionResults.map((question, index) => <article className={`practice-review-item ${question.isCorrect ? 'is-correct' : ''}`} key={question.questionId}>
          <span className="practice-review-icon">{question.isCorrect ? <Check size={17} /> : <XCircle size={17} />}</span>
          <div className="practice-review-copy"><strong>{String(index + 1).padStart(2, '0')} · {question.title}</strong><p>Bạn trả lời: <b>{question.givenAnswer || 'Bỏ trống'}</b>{!question.isCorrect && question.correctAnswer && <> · Đáp án: <b>{question.correctAnswer}</b></>}</p>{question.explanation && <p>{question.explanation}</p>}</div>
          {reportedIds[question.questionId] ? <div className="practice-review-actions"><span className="practice-report-status">{reportedIds[question.questionId]}</span></div> : <div className="practice-review-actions"><button type="button" onClick={() => { setReportingId(reportingId === question.questionId ? null : question.questionId); setReportReason(''); }}><Flag size={13} /> Báo lỗi câu hỏi</button></div>}
          {reportingId === question.questionId && <form className="practice-report-form" onSubmit={(event) => { event.preventDefault(); void submitReport(question.questionId); }}><input value={reportReason} maxLength={300} onChange={(event) => setReportReason(event.target.value)} placeholder="Nêu ngắn gọn vấn đề" aria-label="Lý do báo cáo câu hỏi" /><button type="submit" disabled={reportBusy}>{reportBusy ? 'Đang gửi…' : 'Gửi'}</button><button type="button" aria-label="Hủy báo cáo" onClick={() => setReportingId(null)}><X size={14} /></button></form>}
        </article>) : <div className="practice-history-empty"><CircleAlert size={18} /><span>Máy chủ chưa trả về chi tiết đáp án cho phiên này.</span></div>}
      </section>

      <footer className="practice-result-actions"><button className="is-primary" type="button" onClick={onContinueRecommended}>Luyện tiếp <ArrowRight size={15} /></button>{result.mistakeIds.length > 0 && <button type="button" onClick={onReviewMistakes}><RotateCcw size={15} /> Ôn các câu sai ({result.mistakeIds.length})</button>}<button type="button" onClick={onBackToCenter}><Home size={15} /> Về kho luyện tập</button></footer>
    </main>
  );
};
