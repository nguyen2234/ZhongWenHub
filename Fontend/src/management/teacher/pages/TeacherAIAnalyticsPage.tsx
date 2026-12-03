import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, BarChart3, Bot, BookOpen, FileCheck2, RefreshCw, Users } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../shared/components';
import { teacherPortalService } from '../services';
import { teacherStudentService, type TeacherStudentListItem } from '../services/teacher-student.service';
import { teacherAnalyticsService, type ClassLearningAnalytics, type StudentLearningAnalytics } from '../services/teacher-analytics.service';
import type { ClassSummaryDTO } from '../types';
import './teacher-analytics.css';

type Scope = 'student' | 'class';
const percent = (value: number | null | undefined) => value == null ? '—' : `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value)}%`;
const today = () => new Date().toISOString().slice(0, 10);
const thirtyDaysAgo = () => { const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString().slice(0, 10); };

export const TeacherAIAnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialStudentId = params.get('studentId') || '';
  const [scope, setScope] = useState<Scope>(initialStudentId ? 'student' : 'class');
  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
  const [students, setStudents] = useState<TeacherStudentListItem[]>([]);
  const [classId, setClassId] = useState('');
  const [studentId, setStudentId] = useState(initialStudentId);
  const [from, setFrom] = useState(thirtyDaysAgo);
  const [to, setTo] = useState(today);
  const [data, setData] = useState<ClassLearningAnalytics | StudentLearningAnalytics | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [optionsError, setOptionsError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [optionsRetry, setOptionsRetry] = useState(0);
  const requestId = useRef(0);
  const requestKey = `${scope}|${classId}|${studentId}|${from}|${to}|${refreshKey}`;
  const [dataKey, setDataKey] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      teacherPortalService.getClasses({ search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' }, { page: 1, pageSize: 100 }),
      teacherStudentService.getStudents({ page: 1, pageSize: 100 }),
    ]).then(([cls, stu]) => {
      if (!active) return;
      setClasses(cls.items); setStudents(stu.items);
      setClassId((current) => current || cls.items[0]?.id || '');
      setStudentId((current) => current || stu.items[0]?.studentId || '');
      setOptionsError('');
    }).catch(() => { if (active) setOptionsError('Không thể tải danh sách lớp và học sinh thuộc phạm vi giảng dạy.'); })
      .finally(() => { if (active) setLoadingOptions(false); });
    return () => { active = false; };
  }, [optionsRetry]);

  const load = useCallback(async (includeAi = false) => {
    const id = scope === 'class' ? classId : studentId;
    if (!id) { setData(null); return; }
    const activeRequest = ++requestId.current;
    setLoading(!includeAi); setAnalyzing(includeAi); setError('');
    try {
      const result = scope === 'class'
        ? await teacherAnalyticsService.getClass(classId, { from, to, includeAi })
        : await teacherAnalyticsService.getStudent(studentId, { from, to, includeAi });
      if (activeRequest === requestId.current) { setData(result); setDataKey(requestKey); }
    } catch {
      if (activeRequest === requestId.current) { setData(null); setError('Không thể tải phân tích trong khoảng thời gian này. Hãy thử lại.'); setDataKey(requestKey); }
    } finally { if (activeRequest === requestId.current) { setLoading(false); setAnalyzing(false); } }
  }, [scope, classId, studentId, from, to, requestKey]);

  useEffect(() => {
    const id = scope === 'class' ? classId : studentId;
    if (!id) return;
    let active = true;
    const activeRequest = ++requestId.current;
    const request = scope === 'class'
      ? teacherAnalyticsService.getClass(classId, { from, to, includeAi: false })
      : teacherAnalyticsService.getStudent(studentId, { from, to, includeAi: false });
    request.then((result) => {
      if (active && activeRequest === requestId.current) { setData(result); setError(''); setDataKey(requestKey); }
    }).catch(() => {
      if (active && activeRequest === requestId.current) { setData(null); setError('Không thể tải phân tích trong khoảng thời gian này. Hãy thử lại.'); setDataKey(requestKey); }
    });
    return () => { active = false; };
  }, [scope, classId, studentId, from, to, refreshKey, requestKey]);
  const selectedName = scope === 'class' ? classes.find((x) => x.id === classId)?.name : students.find((x) => x.studentId === studentId)?.fullName;
  const analyticsData = dataKey === requestKey ? data as ClassLearningAnalytics | StudentLearningAnalytics | null : null;
  const interpretation = analyticsData?.interpretation;
  const isClass = analyticsData && 'scoreDistribution' in analyticsData;
  const currentError = dataKey === requestKey ? error : '';
  const requestPending = Boolean(scope === 'class' ? classId : studentId) && dataKey !== requestKey;

  return <main className="teacher-analytics">
    <PageHeader title="Tiến độ học tập" subtitle="Theo dõi bài tập, kết quả đã công bố và chuyên cần trong các lớp của bạn." />
    <section className="ta-toolbar" aria-label="Bộ lọc phân tích">
      <div className="ta-switch" role="group" aria-label="Phạm vi phân tích">
        <button type="button" aria-pressed={scope === 'class'} className={scope === 'class' ? 'is-active' : ''} onClick={() => setScope('class')}><BarChart3 size={16}/>Theo lớp</button>
        <button type="button" aria-pressed={scope === 'student'} className={scope === 'student' ? 'is-active' : ''} onClick={() => setScope('student')}><Users size={16}/>Theo học sinh</button>
      </div>
      <label className="ta-field"><span>{scope === 'class' ? 'Lớp học' : 'Học sinh'}</span>
        <select value={scope === 'class' ? classId : studentId} disabled={loadingOptions} onChange={(e) => scope === 'class' ? setClassId(e.target.value) : setStudentId(e.target.value)}>
          {(scope === 'class' ? classes : students).map((item) => scope === 'class'
            ? <option key={(item as ClassSummaryDTO).id} value={(item as ClassSummaryDTO).id}>{(item as ClassSummaryDTO).name}</option>
            : <option key={(item as TeacherStudentListItem).studentId} value={(item as TeacherStudentListItem).studentId}>{(item as TeacherStudentListItem).fullName}</option>)}
        </select>
      </label>
      <label className="ta-field ta-date"><span>Từ ngày</span><input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)}/></label>
      <label className="ta-field ta-date"><span>Đến ngày</span><input type="date" value={to} min={from} max={today()} onChange={(e) => setTo(e.target.value)}/></label>
      <button type="button" className="ds-btn ds-btn-outline" onClick={() => setRefreshKey((x) => x + 1)} disabled={loading || loadingOptions}><RefreshCw size={15}/>Cập nhật</button>
      <button type="button" className="ds-btn ds-btn-primary" onClick={() => void load(true)} disabled={!analyticsData || analyticsData.insufficientData || loading || analyzing}><Bot size={15}/>{analyzing ? 'Đang phân tích…' : 'Diễn giải bằng AI'}</button>
    </section>
    {(currentError || optionsError) && <div className="ta-alert" role="alert"><AlertCircle size={17}/><span>{currentError || optionsError}</span><button type="button" onClick={() => currentError ? setRefreshKey((x) => x + 1) : setOptionsRetry((x) => x + 1)}>Thử lại</button></div>}
    {loadingOptions || loading || requestPending ? <div className="ta-state" aria-live="polite">Đang tổng hợp dữ liệu…</div> : optionsError ? null : !selectedName ? <div className="ta-state"><Users size={24}/><strong>Chưa có dữ liệu để phân tích</strong><span>Danh sách lớp hoặc học sinh hiện chưa có mục thuộc phạm vi giảng dạy.</span></div> : currentError ? null : !analyticsData ? <div className="ta-state">Chưa có kết quả trong khoảng thời gian đã chọn.</div> : <>
      <div className="ta-heading"><div><span className="ta-eyebrow">{scope === 'class' ? 'PHÂN TÍCH LỚP' : 'HỒ SƠ HỌC TẬP'}</span><h2>{selectedName}</h2></div><span>{new Date(analyticsData.fromUtc).toLocaleDateString('vi-VN')} – {new Date(analyticsData.toUtc).toLocaleDateString('vi-VN')}</span></div>
      <section className="ta-metrics" aria-label="Chỉ số học tập">
        <Metric label={scope === 'student' ? 'Bài tập đã giao' : 'Học sinh trong lớp'} value={scope === 'student' ? String((analyticsData as StudentLearningAnalytics).assignedCount) : String((analyticsData as ClassLearningAnalytics).studentCount)} note={scope === 'student' ? 'trong kỳ này' : 'theo danh sách lớp'} />
        <Metric label="Bài đã nộp / chấm" value={`${analyticsData.submissionCount} / ${analyticsData.gradedCount}`} note="dữ liệu trong kỳ" />
        <Metric label="Hoàn thành" value={percent(analyticsData.completionRate)} note="theo số bài được giao" />
        <Metric label="Điểm trung bình" value={percent(analyticsData.averageScorePercent)} note="điểm đã công bố" />
        <Metric label="Tỷ lệ đạt" value={percent(analyticsData.passRate)} note="trên bài đã chấm" />
        <Metric label="Chuyên cần" value={percent(analyticsData.attendanceRate)} note="theo dữ liệu điểm danh" />
      </section>
      {analyticsData.insufficientData && <div className="ta-notice"><strong>Chưa đủ dữ liệu</strong><span>{analyticsData.insufficientDataReason || 'Các chỉ số tổng hợp vẫn phản ánh dữ liệu hiện có.'}</span></div>}
      <section className="ta-analysis-grid">
        <div className="ta-panel"><div className="ta-panel-head"><div><h3>{isClass ? 'Phân bố điểm' : 'Diễn biến điểm'}</h3><p>Chỉ tính kết quả đã được công bố</p></div><span>Phần trăm</span></div>
          {isClass ? <Distribution data={(analyticsData as ClassLearningAnalytics).scoreDistribution}/> : <Trend data={(analyticsData as StudentLearningAnalytics).scoreTrend}/>}</div>
        <div className="ta-panel"><div className="ta-panel-head"><div><h3>{isClass ? 'Cần được quan tâm' : 'Dạng câu hỏi cần củng cố'}</h3><p>Dựa trên dữ liệu được trả về từ hệ thống</p></div></div>
          {isClass ? <ul className="ta-risk-list">{(analyticsData as ClassLearningAnalytics).atRiskStudents.map((s) => <li key={`${s.classId}-${s.studentId}`}><div><strong>{s.studentName}</strong><span>{s.className}</span></div><span>{s.reason}</span></li>)}</ul> : <TokenList values={(analyticsData as StudentLearningAnalytics).weakQuestionTypes}/>}
        </div>
      </section>
      {analyticsData.interpretationStatus === 'UNAVAILABLE' && <div className="ta-notice ta-notice-warn"><strong>AI hiện không khả dụng</strong><span>Các chỉ số từ hệ thống vẫn được giữ nguyên. Bạn có thể thử lại sau.</span><button className="ds-btn ds-btn-outline" onClick={() => void load(true)} disabled={analyzing}><RefreshCw size={14}/>Thử lại</button></div>}
      {interpretation && <section className="ta-panel ta-ai-panel"><div className="ta-panel-head"><div><span className="ta-eyebrow">DIỄN GIẢI THAM KHẢO</span><h3>Gợi ý từ AI</h3></div><Bot size={19}/></div><p>{interpretation.summary}</p><div className="ta-ai-columns"><TokenList title="Đã nắm vững" values={interpretation.masteredAreas}/><TokenList title="Nên củng cố" values={interpretation.weakAreas}/><TokenList title="Gợi ý giảng dạy" values={interpretation.recommendations}/></div><div className="ta-actions">{interpretation.recommendedLessonTopic && <button className="ds-btn ds-btn-primary" onClick={() => navigate(`/management/teacher/lessons?mode=ai&topic=${encodeURIComponent(interpretation.recommendedLessonTopic!)}&objectives=${encodeURIComponent(interpretation.summary)}`)}><BookOpen size={15}/>Soạn bài từ gợi ý</button>}{interpretation.recommendedAssignmentTopic && <button className="ds-btn ds-btn-outline" onClick={() => navigate(`/management/teacher/assignments?topic=${encodeURIComponent(interpretation.recommendedAssignmentTopic!)}`)}><FileCheck2 size={15}/>Tạo bài tập từ gợi ý</button>}</div></section>}
    </>}
  </main>;
};

function Metric({ label, value, note }: { label: string; value: string; note: string }) { return <article className="ta-metric"><span>{label}</span><strong>{value}</strong><small>{note}</small></article>; }
function TokenList({ title, values }: { title?: string; values: string[] }) { return <div className="ta-token-list">{title && <strong>{title}</strong>}{values.length ? <ul>{values.map((value, index) => <li key={`${value}-${index}`}>{value}</li>)}</ul> : <span className="ta-muted">Chưa có dữ liệu trong kỳ.</span>}</div>; }
function Distribution({ data }: { data: ClassLearningAnalytics['scoreDistribution'] }) { const max = Math.max(1, ...data.map((x) => x.count)); return data.length ? <div className="ta-bars">{data.map((x) => <div className="ta-bar-row" key={x.label}><span>{x.label}</span><div><i style={{ width: `${x.count / max * 100}%` }}/></div><strong>{x.count}</strong></div>)}</div> : <div className="ta-chart-empty">Chưa có điểm đã công bố để phân bố.</div>; }
function Trend({ data }: { data: StudentLearningAnalytics['scoreTrend'] }) { if (!data.length) return <div className="ta-chart-empty">Chưa có điểm đã công bố trong kỳ.</div>; const points = data.map((item, index) => `${data.length === 1 ? 50 : 8 + index * 84 / (data.length - 1)},${96 - Math.min(100, Math.max(0, item.scorePercent)) * .82}`).join(' '); return <div className="ta-trend"><svg viewBox="0 0 100 100" role="img" aria-label="Biểu đồ điểm theo thời gian"><line x1="8" y1="14" x2="92" y2="14"/><line x1="8" y1="55" x2="92" y2="55"/><line x1="8" y1="96" x2="92" y2="96"/><polyline points={points}/>{data.map((item, index) => <circle key={`${item.date}-${index}`} cx={data.length === 1 ? 50 : 8 + index * 84 / (data.length - 1)} cy={96 - Math.min(100, Math.max(0, item.scorePercent)) * .82} r="1.7"/> )}</svg><div className="ta-trend-labels">{data.map((x, i) => <span key={`${x.date}-${i}`} title={x.title}>{new Date(x.date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}<b>{percent(x.scorePercent)}</b></span>)}</div></div>; }
export default TeacherAIAnalyticsPage;
