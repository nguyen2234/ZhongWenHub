import React, { useState, useEffect, useCallback } from 'react';
import {
  ClipboardCheck,
  RefreshCw,
  AlertCircle,
  Bot,
  Send,
  Save,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import { ConfirmDialog, PageHeader, Pagination } from '../../shared/components';
import { teacherPortalService } from '../services';
import type { ClassSummaryDTO } from '../types';
import './teacher-grading.css';

interface GradingQueueItem {
  submissionId?: string | null;
  assignmentId: string;
  assignmentTitle: string;
  classId: string;
  className: string;
  studentId: string;
  studentName: string;
  status: string;
  score?: number | null;
  maxScore: number;
  isResultPublished: boolean;
  retakeRequested: boolean;
  submittedAt?: string | null;
  gradedAt?: string | null;
}

interface SubmissionDetail {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  studentId: string;
  studentName: string;
  className: string;
  status: string;
  score: number;
  maxScore: number;
  isResultPublished: boolean;
  feedbackNote?: string | null;
  answers: Array<{
    questionId: string;
    prompt: string;
    questionType: string;
    studentAnswer?: string | null;
    correctAnswer?: string | null;
    pointsEarned: number;
    maxPoints: number;
    isCorrect: boolean;
  }>;
}

interface AIGradingAssist {
  suggestedScore: number;
  maxScore: number;
  errorAnalysis: string;
  suggestedFeedback: string;
  reviewTopics: string[];
  provider: string;
  model: string;
}

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  return `${base.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`;
}

function getHeaders(): HeadersInit {
  const token = authTokenService.getAccessToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export const TeacherGradingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialSubmissionId = searchParams.get('submissionId');

  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
  const [classId, setClassId] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<GradingQueueItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Selected submission grading drawer/panel
  const [selectedDetail, setSelectedDetail] = useState<SubmissionDetail | null>(null);
  const [scoreInput, setScoreInput] = useState<string>('0');
  const [customScoreEdited, setCustomScoreEdited] = useState(false);
  const [feedbackInput, setFeedbackInput] = useState<string>('');
  const [questionPoints, setQuestionPoints] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [publishConfirmationOpen, setPublishConfirmationOpen] = useState(false);

  // AI Assist
  const [aiAssist, setAiAssist] = useState<AIGradingAssist | null>(null);
  const [loadingAI, setLoadingAI] = useState(false);

  const loadQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const qs = new URLSearchParams({ page: String(page), pageSize: '15' });
      if (classId !== 'ALL') qs.append('classId', classId);
      if (statusFilter !== 'ALL') qs.append('status', statusFilter);

      const [queueRes, clsRes] = await Promise.all([
        fetch(getApiUrl(`/teacher/grading/submissions?${qs.toString()}`), { headers: getHeaders() }),
        teacherPortalService.getClasses({ search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' }, { page: 1, pageSize: 100 }),
      ]);

      if (!queueRes.ok) throw new Error('Không thể tải danh sách bài nộp.');
      const json = await queueRes.json();
      setItems(json.items || []);
      setTotalItems(json.totalItems || 0);
      setTotalPages(Math.ceil((json.totalItems || 0) / 15) || 1);
      setClasses(clsRes.items);
    } catch (err: any) {
      setError(err?.message || 'Lỗi tải dữ liệu chấm điểm.');
    } finally {
      setLoading(false);
    }
  }, [page, classId, statusFilter]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const openSubmission = useCallback(async (submissionId: string) => {
    try {
      setError(null);
      setAiAssist(null);
      const res = await fetch(getApiUrl(`/teacher/submissions/${submissionId}`), { headers: getHeaders() });
      if (!res.ok) throw new Error('Không thể tải chi tiết bài làm.');
      const detail = (await res.json()) as SubmissionDetail;
      setSelectedDetail(detail);
      setScoreInput(String(detail.score));
      setCustomScoreEdited(false);
      setFeedbackInput(detail.feedbackNote || '');
      const ptsMap: Record<string, number> = {};
      for (const a of detail.answers) {
        ptsMap[a.questionId] = a.pointsEarned;
      }
      setQuestionPoints(ptsMap);
    } catch (err: any) {
      setError(err?.message || 'Không thể mở bài nộp.');
    }
  }, []);

  useEffect(() => {
    if (initialSubmissionId) {
      void openSubmission(initialSubmissionId);
    }
  }, [initialSubmissionId, openSubmission]);

  const handleSaveGrade = async (publishImmediately: boolean, requestRetake = false) => {
    if (!selectedDetail || saving) return;

    const numericScore = Number(scoreInput);
    if (Number.isNaN(numericScore) || numericScore < 0 || numericScore > selectedDetail.maxScore) {
      setError(`Điểm phải nằm trong khoảng 0 đến ${selectedDetail.maxScore}.`);
      return;
    }
    const invalidQuestionGrade = selectedDetail.answers.find((answer) => {
      const points = questionPoints[answer.questionId] ?? answer.pointsEarned;
      return !Number.isFinite(points) || points < 0 || points > answer.maxPoints;
    });
    if (invalidQuestionGrade) {
      setError(`Điểm câu hỏi phải nằm trong khoảng 0 đến ${invalidQuestionGrade.maxPoints}.`);
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const res = await fetch(getApiUrl(`/teacher/submissions/${selectedDetail.id}/grade`), {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          ...(customScoreEdited || selectedDetail.answers.length === 0 ? { customScore: numericScore } : {}),
          feedbackNote: feedbackInput,
          publishImmediately,
          requestRetake,
          questionGrades: Object.entries(questionPoints).map(([questionId, pointsEarned]) => ({
            questionId,
            pointsEarned,
          })),
        }),
      });
      if (!res.ok) throw new Error('Không thể lưu kết quả chấm điểm.');
      const updated = (await res.json()) as SubmissionDetail;
      setSelectedDetail(updated);
      setToast(
        requestRetake
          ? 'Đã gửi yêu cầu làm lại bài tập cho học sinh.'
          : publishImmediately
            ? 'Đã công bố điểm và gửi thông báo cho học sinh.'
            : 'Đã lưu kết quả chấm nháp.'
      );
      await loadQueue();
    } catch (err: any) {
      setError(err?.message || 'Lỗi khi lưu điểm.');
    } finally {
      setSaving(false);
    }
  };

  const handleAskAIAssist = async () => {
    if (!selectedDetail || loadingAI) return;
    try {
      setLoadingAI(true);
      setError(null);
      const res = await fetch(getApiUrl(`/teacher/submissions/${selectedDetail.id}/ai-assist`), {
        method: 'POST',
        headers: getHeaders(),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.detail || 'AI Provider gặp sự cố khi gợi ý chấm bài.');
      }
      const assist = (await res.json()) as AIGradingAssist;
      setAiAssist(assist);
    } catch (err: any) {
      setError(err?.message || 'Không thể lấy gợi ý từ AI.');
    } finally {
      setLoadingAI(false);
    }
  };

  return (
    <div className="teacher-grading" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Chấm điểm & Nhận xét"
        subtitle="Quản lý bài nộp theo lớp, chấm điểm thủ công hoặc có gợi ý AI (giáo viên luôn xác nhận điểm cuối cùng)."
        actions={
          <button type="button" onClick={loadQueue} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
            <RefreshCw size={14} /> Làm mới
          </button>
        }
      />

      {toast && (
        <div style={{ padding: '10px 14px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', borderRadius: '8px', display: 'flex', justifyContent: 'space-between' }}>
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
        </div>
      )}

      {error && (
        <div style={{ padding: '10px 14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {/* Filters */}
      <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
        <select className="ds-input ds-input-sm" value={classId} onChange={(e) => { setClassId(e.target.value); setPage(1); }}>
          <option value="ALL">Tất cả lớp</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <select className="ds-input ds-input-sm" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
          <option value="ALL">Tất cả bài nộp</option>
          <option value="SUBMITTED">Chờ chấm (Đã nộp)</option>
          <option value="GRADING">Đang chấm nháp</option>
          <option value="GRADED">Đã chấm</option>
          <option value="PUBLISHED">Đã trả kết quả</option>
          <option value="NOT_SUBMITTED">Chưa nộp</option>
        </select>
      </div>

      <div className={`teacher-grading-layout ${selectedDetail ? 'with-detail' : ''}`}>
        {/* Queue Table */}
        <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflowX: 'auto' }}>
          {loading ? (
            <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>Đang tải danh sách bài nộp...</div>
          ) : items.length === 0 ? (
            <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>
              <ClipboardCheck size={28} style={{ opacity: 0.5, marginBottom: '8px' }} />
              <div>Không có bài nộp nào phù hợp.</div>
            </div>
          ) : (
            <>
            <table className="teacher-grading-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--muted)', fontSize: 'var(--text-xs)' }}>
                  <th style={{ padding: '12px 14px' }}>Học sinh</th>
                  <th style={{ padding: '12px 14px' }}>Bài tập / Lớp</th>
                  <th style={{ padding: '12px 14px' }}>Trạng thái</th>
                  <th style={{ padding: '12px 14px' }}>Điểm</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={it.submissionId || `${it.assignmentId}-${it.studentId}-${idx}`} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '12px 14px', fontWeight: 600 }}>{it.studentName}</td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 600 }}>{it.assignmentTitle}</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>{it.className}</div>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: 'var(--text-xs)' }}>
                      {it.isResultPublished ? 'Đã trả kết quả' : it.status}
                    </td>
                    <td style={{ padding: '12px 14px', fontWeight: 600 }}>
                      {it.score !== null && it.score !== undefined ? `${it.score}/${it.maxScore}` : '—'}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      {it.submissionId ? (
                        <button type="button" onClick={() => openSubmission(it.submissionId!)} className="ds-btn ds-btn-outline ds-btn-sm">
                          Chấm bài
                        </button>
                      ) : (
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Chưa nộp</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="teacher-grading-cards">{items.map((item, index) => <article className="teacher-grading-card" key={item.submissionId || `${item.assignmentId}-${item.studentId}-${index}`}>
              <div className="teacher-grading-card-head"><div><strong>{item.studentName}</strong><span>{item.assignmentTitle}</span></div><span className={`teacher-grading-status ${item.isResultPublished ? 'published' : ''}`}>{item.isResultPublished ? 'Đã trả kết quả' : item.status === 'GRADED' ? 'Đã chấm · chờ công bố' : item.status === 'GRADING' ? 'Đang chấm nháp' : item.status === 'SUBMITTED' ? 'Chờ chấm' : item.status}</span></div>
              <div className="teacher-grading-card-meta"><span>{item.className}</span><strong>{item.score != null ? `${item.score}/${item.maxScore}` : 'Chưa có điểm'}</strong></div>
              {item.submissionId && <button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => openSubmission(item.submissionId!)}>Mở bài nộp</button>}
            </article>)}</div>
            </>
          )}
        </div>

        {/* Grading Panel */}
        {selectedDetail && (
          <aside style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700 }}>{selectedDetail.studentName}</h3>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>{selectedDetail.assignmentTitle} • {selectedDetail.className}</div>
              </div>
              <button type="button" onClick={() => setSelectedDetail(null)} className="ds-btn ds-btn-ghost ds-btn-sm">Đóng</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto' }}>
              {selectedDetail.answers.map((ans, idx) => (
                <div key={ans.questionId} style={{ padding: '10px', border: '1px solid var(--border)', borderRadius: '8px', fontSize: 'var(--text-xs)' }}>
                  <div style={{ fontWeight: 700 }}>Câu {idx + 1} ({ans.questionType}): {ans.prompt}</div>
                  <div style={{ marginTop: '4px' }}>Bài làm: <strong>{ans.studentAnswer || '(Trống)'}</strong></div>
                  <div style={{ color: '#059669' }}>Đáp án: {ans.correctAnswer}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                    <span>Điểm câu (tối đa {ans.maxPoints}):</span>
                    <input
                      type="number"
                      className="ds-input ds-input-sm"
                      style={{ width: '80px' }}
                      min={0}
                      max={ans.maxPoints}
                      step={0.5}
                      value={questionPoints[ans.questionId] ?? ans.pointsEarned}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        const next = { ...questionPoints, [ans.questionId]: v };
                        setQuestionPoints(next);
                        setCustomScoreEdited(false);
                        const total = Object.values(next).reduce((a, b) => a + (Number(b) || 0), 0);
                        const totalMaxPts = selectedDetail.answers.reduce((acc, a) => acc + (a.maxPoints || 0), 0);
                        const normalized = totalMaxPts > 0
                          ? Math.round(((total / totalMaxPts) * selectedDetail.maxScore) * 100) / 100
                          : total;
                        setScoreInput(String(Math.min(selectedDetail.maxScore, Math.max(0, normalized))));
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <button type="button" onClick={handleAskAIAssist} disabled={loadingAI} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
              <Bot size={14} /> {loadingAI ? 'AI đang phân tích bài làm...' : 'Gợi ý chấm điểm & nhận xét (AI)'}
            </button>

            {aiAssist && (
              <div style={{ padding: '10px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontWeight: 700 }}>Đề xuất từ AI ({aiAssist.provider} / {aiAssist.model}) — Giáo viên kiểm duyệt trước khi lưu:</div>
                <div>Điểm gợi ý: <strong>{aiAssist.suggestedScore}/{aiAssist.maxScore}</strong></div>
                <div>Phân tích lỗi: {aiAssist.errorAnalysis}</div>
                <div>Nhận xét gợi ý: {aiAssist.suggestedFeedback}</div>
                <button
                  type="button"
                  className="ds-btn ds-btn-outline ds-btn-sm"
                  onClick={() => {
                    setScoreInput(String(aiAssist.suggestedScore));
                    setCustomScoreEdited(true);
                    setFeedbackInput(aiAssist.suggestedFeedback);
                  }}
                >
                  Áp dụng gợi ý vào ô nhập (chưa công bố)
                </button>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '8px' }}>
              <div>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Điểm tổng (tối đa {selectedDetail.maxScore})</label>
                <input type="number" className="ds-input ds-input-sm" style={{ width: '100%' }} min={0} max={selectedDetail.maxScore} step={0.5} value={scoreInput} onChange={(e) => { setScoreInput(e.target.value); setCustomScoreEdited(true); }} />
              </div>
              <div>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Nhận xét của giáo viên</label>
                <textarea className="ds-input ds-input-sm" style={{ width: '100%' }} rows={3} value={feedbackInput} onChange={(e) => setFeedbackInput(e.target.value)} />
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" disabled={saving} onClick={() => handleSaveGrade(false, true)} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '4px' }}>
                <RotateCcw size={13} /> Yêu cầu làm lại
              </button>
              <button type="button" disabled={saving} onClick={() => handleSaveGrade(false, false)} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '4px' }}>
                <Save size={13} /> Lưu nháp
              </button>
              <button type="button" disabled={saving} onClick={() => setPublishConfirmationOpen(true)} className="ds-btn ds-btn-primary ds-btn-sm" style={{ gap: '4px' }}>
                <Send size={13} /> <CheckCircle2 size={13} /> Công bố & Trả bài
              </button>
            </div>
          </aside>
        )}
      </div>

      <Pagination currentPage={page} totalPages={totalPages} totalItems={totalItems} pageSize={15} onPageChange={setPage} />
      <ConfirmDialog isOpen={publishConfirmationOpen} title="Công bố kết quả cho học viên?" message="Xác nhận công bố kết quả và gửi thông báo cho học viên." confirmLabel="Công bố & trả bài" cancelLabel="Hủy" isLoading={saving} errorMessage={publishConfirmationOpen ? error : null} onCancel={() => { if (!saving) setPublishConfirmationOpen(false); }} onConfirm={() => { void handleSaveGrade(true, false).then(() => setPublishConfirmationOpen(false)); }} />
    </div>
  );
};

export default TeacherGradingPage;

