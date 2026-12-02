import React, { useState, useEffect, useCallback } from 'react';
import { Bot, AlertCircle, BarChart3, Users, BookOpen, FileCheck2, RefreshCw } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import { PageHeader } from '../../shared/components';
import { teacherPortalService } from '../services';
import { teacherStudentService, type TeacherStudentListItem } from '../services/teacher-student.service';
import type { ClassSummaryDTO } from '../types';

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

export const TeacherAIAnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialStudentId = searchParams.get('studentId') || '';

  const [scope, setScope] = useState<'student' | 'class'>(initialStudentId ? 'student' : 'class');
  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
  const [students, setStudents] = useState<TeacherStudentListItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId);

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [analyzingAI, setAnalyzingAI] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = React.useRef(0);

  useEffect(() => {
    Promise.all([
      teacherPortalService.getClasses({ search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' }, { page: 1, pageSize: 100 }),
      teacherStudentService.getStudents({ page: 1, pageSize: 100 }),
    ])
      .then(([clsRes, stuRes]) => {
        setClasses(clsRes.items);
        setStudents(stuRes.items);
        if (clsRes.items.length > 0 && !selectedClassId) setSelectedClassId(clsRes.items[0].id);
        if (stuRes.items.length > 0 && !selectedStudentId) setSelectedStudentId(stuRes.items[0].studentId);
      })
      .catch((err) => setError(err?.message || 'Không thể tải danh sách lớp/học sinh.'));
  }, [selectedClassId, selectedStudentId]);

  const fetchMetrics = useCallback(
    async (includeAi: boolean) => {
      const targetId = scope === 'student' ? selectedStudentId : selectedClassId;
      if (!targetId) return;

      const reqId = ++requestIdRef.current;
      try {
        if (includeAi) setAnalyzingAI(true);
        else {
          setLoading(true);
          setData(null);
        }
        setError(null);

        const endpoint =
          scope === 'student'
            ? `/teacher/analytics/student?studentId=${targetId}&includeAi=${includeAi}`
            : `/teacher/analytics/class?classId=${targetId}&includeAi=${includeAi}`;

        const res = await fetch(getApiUrl(endpoint), { headers: getHeaders() });
        if (reqId !== requestIdRef.current) return;
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j.detail || 'Không thể tải dữ liệu phân tích.');
        }
        const json = await res.json();
        if (reqId !== requestIdRef.current) return;
        setData(json);
      } catch (err: any) {
        if (reqId !== requestIdRef.current) return;
        setError(err?.message || 'Lỗi khi tải dữ liệu phân tích.');
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setAnalyzingAI(false);
        }
      }
    },
    [scope, selectedClassId, selectedStudentId]
  );

  useEffect(() => {
    void fetchMetrics(false);
  }, [fetchMetrics]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="AI Phân tích năng lực & nhu cầu học tập"
        subtitle="Tổng hợp dữ liệu SQL thực tế (bài nộp, điểm số, chuyên cần) trước khi AI diễn giải và đề xuất ôn tập."
      />

      {/* Controls */}
      <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
        <div style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
          <button type="button" onClick={() => setScope('class')} className={scope === 'class' ? 'ds-btn ds-btn-primary ds-btn-sm' : 'ds-btn ds-btn-ghost ds-btn-sm'} style={{ borderRadius: 0, gap: '6px' }}>
            <BarChart3 size={14} /> Theo lớp học
          </button>
          <button type="button" onClick={() => setScope('student')} className={scope === 'student' ? 'ds-btn ds-btn-primary ds-btn-sm' : 'ds-btn ds-btn-ghost ds-btn-sm'} style={{ borderRadius: 0, gap: '6px' }}>
            <Users size={14} /> Theo học sinh
          </button>
        </div>

        {scope === 'class' ? (
          <select className="ds-input ds-input-sm" value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)}>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
          </select>
        ) : (
          <select className="ds-input ds-input-sm" value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)}>
            {students.map((s) => <option key={s.studentId} value={s.studentId}>{s.fullName}</option>)}
          </select>
        )}

        <button type="button" onClick={() => fetchMetrics(false)} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
          <RefreshCw size={14} /> Cập nhật số liệu
        </button>

        <button
          type="button"
          onClick={() => fetchMetrics(true)}
          disabled={analyzingAI || loading || data?.insufficientData}
          className="ds-btn ds-btn-primary ds-btn-sm"
          style={{ gap: '6px' }}
        >
          <Bot size={14} /> {analyzingAI ? 'AI đang diễn giải...' : 'Phân tích bằng AI'}
        </button>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', backgroundColor: '#fef2f2', color: '#b91c1c', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>Đang tổng hợp dữ liệu thực tế từ SQL...</div>
      ) : data ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {/* Deterministic SQL Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
            <div style={{ padding: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Số bài nộp / Đã chấm</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{data.submissionCount} / {data.gradedCount}</div>
            </div>
            <div style={{ padding: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Điểm trung bình</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{data.averageScorePercent !== null && data.averageScorePercent !== undefined ? `${data.averageScorePercent}%` : 'Chưa có'}</div>
            </div>
            <div style={{ padding: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Tỷ lệ hoàn thành</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{data.completionRate}%</div>
            </div>
            <div style={{ padding: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Chuyên cần</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{data.attendanceRate !== null && data.attendanceRate !== undefined ? `${data.attendanceRate}%` : 'Chưa có dữ liệu'}</div>
            </div>
          </div>

          {data.insufficientData && (
            <div style={{ padding: '14px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', fontSize: 'var(--text-sm)' }}>
              <strong>Insufficient Data (Chưa đủ dữ liệu phân tích):</strong> {data.insufficientDataReason}
            </div>
          )}

          {data.interpretationStatus === 'UNAVAILABLE' && (
            <div style={{ padding: '14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', fontSize: 'var(--text-sm)', color: '#b91c1c' }}>
              Không thể lấy diễn giải AI: {data.interpretationError || 'AI Provider tạm thời gián đoạn.'} (Các chỉ số SQL ở trên vẫn chính xác.)
            </div>
          )}

          {data.interpretation && (
            <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700 }}>Kết luận & Đề xuất từ AI</h3>
                <span style={{ fontSize: '11px', color: 'var(--muted)' }}>{data.interpretation.provider} / {data.interpretation.model}</span>
              </div>
              <p style={{ margin: 0, fontSize: 'var(--text-sm)' }}>{data.interpretation.summary}</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <strong style={{ fontSize: 'var(--text-xs)' }}>Kiến thức đã nắm vững:</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: 'var(--text-sm)' }}>
                    {(data.interpretation.masteredAreas || []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
                <div>
                  <strong style={{ fontSize: 'var(--text-xs)' }}>Kiến thức cần củng cố:</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: 'var(--text-sm)' }}>
                    {(data.interpretation.weakAreas || []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
              </div>
              <div>
                <strong style={{ fontSize: 'var(--text-xs)' }}>Đề xuất giảng dạy:</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: 'var(--text-sm)' }}>
                  {(data.interpretation.recommendations || []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                </ul>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/management/teacher/lessons?mode=ai&topic=${encodeURIComponent(data.interpretation.recommendedLessonTopic || 'Ôn tập kiến thức trọng tâm')}&objectives=${encodeURIComponent(data.interpretation.summary || '')}`
                    )
                  }
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  style={{ gap: '6px' }}
                >
                  <BookOpen size={14} /> Sử dụng đề xuất để soạn bài
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/management/teacher/assignments?topic=${encodeURIComponent(data.interpretation.recommendedAssignmentTopic || 'Bài tập củng cố')}`
                    )
                  }
                  className="ds-btn ds-btn-outline ds-btn-sm"
                  style={{ gap: '6px' }}
                >
                  <FileCheck2 size={14} /> Sử dụng đề xuất để tạo bài tập
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};

export default TeacherAIAnalyticsPage;
