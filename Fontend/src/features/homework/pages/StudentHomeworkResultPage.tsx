import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, LoaderCircle, MessageSquareText } from 'lucide-react';
import { studentHomeworkService } from '../services/student-homework.service';
import '../student-homework-page.css';

interface HomeworkResult {
  submissionId: string; assignmentId: string; assignmentTitle: string; score: number; maxScore: number;
  isPassed: boolean; status: string; timeSpentSeconds: number; submittedAt: string;
  feedbackNote?: string | null; showReview: boolean;
  reviewQuestions?: Array<{ questionId: string; prompt: string; questionType: string; options?: string[] | null; studentAnswer?: string | null; correctAnswer?: string | null; explanation?: string | null; pointsEarned: number; maxPoints: number; isCorrect: boolean }> | null;
}
function duration(value: number): string { return value < 60 ? `${value} giây` : `${Math.floor(value / 60)} phút${value % 60 ? ` ${value % 60} giây` : ''}`; }
function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Chưa có thời gian ghi nhận' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

export const StudentHomeworkResultPage: React.FC = () => {
  const { assignmentId = '', attemptId = '' } = useParams<{ assignmentId: string; attemptId: string }>();
  const [result, setResult] = useState<HomeworkResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!attemptId) { setError('Không tìm thấy mã bài nộp.'); setLoading(false); return; }
    setLoading(true); setError(null);
    try { setResult(await studentHomeworkService.getResult(attemptId) as HomeworkResult); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thể tải kết quả bài tập.'); }
    finally { setLoading(false); }
  }, [attemptId]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  const waiting = result?.status === 'GRADING';

  return <main className="student-homework-page homework-workspace homework-result">
    <Link to="/homework" className="hw-back-link"><ArrowLeft size={16} /> Tất cả bài tập</Link>
    {loading ? <section className="hw-state" aria-busy="true" role="status"><LoaderCircle className="hw-spinner" size={22} />Đang tải kết quả…</section>
      : error || !result ? <section className="hw-state hw-state-error" role="alert"><AlertCircle size={24} /><h1>Không thể tải kết quả</h1><p>{error}</p><div className="hw-actions"><button type="button" className="hw-button" onClick={() => void load()}>Thử lại</button><Link to="/homework" className="hw-button hw-button-primary">Về danh sách</Link></div></section>
      : <>
        <header className={`hw-result-banner ${waiting ? 'is-pending' : ''}`}><div className="hw-result-symbol">{waiting ? <Clock3 size={25} /> : <CheckCircle2 size={26} />}</div><div><p className="hw-eyebrow">BIÊN NHẬN BÀI NỘP</p><h1>{waiting ? 'Bài đã được nộp' : result.status === 'LATE' ? 'Bài đã nộp muộn' : 'Đã ghi nhận bài làm'}</h1><p>{waiting ? 'Bài có nội dung cần giáo viên xem xét. Điểm và nhận xét sẽ hiển thị khi kết quả được công bố.' : 'Thông tin dưới đây được lấy từ kết quả máy chủ.'}</p></div></header>
        <section className="hw-result-summary"><div><span>BÀI TẬP</span><h2>{result.assignmentTitle}</h2></div><div><span>THỜI ĐIỂM NỘP</span><strong>{formatDate(result.submittedAt)}</strong></div><div><span>THỜI GIAN LÀM</span><strong>{duration(result.timeSpentSeconds)}</strong></div>{!waiting && <div className="hw-score"><span>ĐIỂM</span><strong>{result.score}<small> / {result.maxScore}</small></strong><em>{result.isPassed ? 'Đạt' : 'Chưa đạt'}</em></div>}</section>
        {!waiting && result.feedbackNote && <section className="hw-feedback"><MessageSquareText size={18} /><div><span>NHẬN XÉT CỦA GIÁO VIÊN</span><p>{result.feedbackNote}</p></div></section>}
        {waiting && <div className="hw-pending-note" role="status">Đang chờ giáo viên chấm và công bố kết quả.</div>}
        {!waiting && result.showReview && result.reviewQuestions && <section className="hw-review"><div className="hw-section-heading"><div><span className="hw-eyebrow">PHẢN HỒI THEO CÂU</span><h2>Xem lại bài làm</h2></div><span>{result.reviewQuestions.length} câu</span></div>{result.reviewQuestions.map((question, index) => <article className="hw-review-question" key={question.questionId}><div className="hw-review-title"><span>{String(index + 1).padStart(2, '0')}</span><h3>{question.prompt}</h3><strong>{question.pointsEarned} / {question.maxPoints}</strong></div><div className="hw-review-answer"><span>Câu trả lời của bạn</span><p>{question.studentAnswer || 'Chưa trả lời'}</p></div>{question.correctAnswer && <div className="hw-review-answer is-correct"><span>Đáp án</span><p>{question.correctAnswer}</p></div>}{question.explanation && <p className="hw-explanation">{question.explanation}</p>}</article>)}</section>}
        {!waiting && !result.showReview && <p className="hw-policy-note">Giáo viên chưa mở phần đáp án chi tiết cho bài tập này.</p>}
        <div className="hw-actions"><Link to="/homework" className="hw-button hw-button-primary">Về danh sách bài tập</Link>{assignmentId && <Link to={`/homework/${encodeURIComponent(assignmentId)}`} className="hw-button">Chi tiết bài</Link>}</div>
      </>}
  </main>;
};
