import React, { useState, useEffect, useCallback } from 'react';
import {
  BookOpen,
  Plus,
  Bot,
  Search,
  Copy,
  Archive,
  Edit3,
  Eye,
  Save,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Sparkles,
  FileCheck2,
  Calendar,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader, Pagination } from '../../shared/components';
import {
  EMPTY_LESSON_SECTIONS,
  teacherLessonService,
  type TeacherLessonSections,
  type TeacherLessonSummary,
} from '../services/teacher-lesson.service';

const HSK_OPTIONS = [
  { id: 'level-hsk-1', label: 'HSK 1' },
  { id: 'level-hsk-2', label: 'HSK 2' },
  { id: 'level-hsk-3', label: 'HSK 3' },
  { id: 'level-hsk-4', label: 'HSK 4' },
  { id: 'level-hsk-5', label: 'HSK 5' },
  { id: 'level-hsk-6', label: 'HSK 6' },
  { id: 'level-hsk-79', label: 'HSK 7-9' },
];

type Mode = 'library' | 'manual' | 'ai';

export const TeacherLessonsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialMode = (searchParams.get('mode') as Mode) || 'library';
  const initialLessonId = searchParams.get('lessonId');
  const initialTopic = searchParams.get('topic') || '';
  const initialObjectives = searchParams.get('objectives') || '';

  const [mode, setMode] = useState<Mode>(initialMode);
  const [search, setSearch] = useState('');
  const [hskFilter, setHskFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [lessons, setLessons] = useState<TeacherLessonSummary[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [hskLevelId, setHskLevelId] = useState('level-hsk-1');
  const [topic, setTopic] = useState(initialTopic);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [status, setStatus] = useState<'DRAFT' | 'READY' | 'ARCHIVED'>('DRAFT');
  const [sourceType, setSourceType] = useState<'MANUAL' | 'AI' | 'DUPLICATED'>('MANUAL');
  const [sections, setSections] = useState<TeacherLessonSections>(() => ({ ...EMPTY_LESSON_SECTIONS }));
  const [isPreview, setIsPreview] = useState(false);
  const [saving, setSaving] = useState(false);

  // AI generator inputs
  const [aiObjectives, setAiObjectives] = useState(initialObjectives);
  const [aiWeakAreas, setAiWeakAreas] = useState('');
  const [aiAudience, setAiAudience] = useState('');
  const [aiInstructions, setAiInstructions] = useState('');
  const [generatingAI, setGeneratingAI] = useState(false);
  const [aiMeta, setAiMeta] = useState<{ provider: string; model: string; latencyMs: number } | null>(null);

  const loadLessons = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await teacherLessonService.getLessons({
        search,
        hskLevelId: hskFilter,
        status: statusFilter,
        page,
        pageSize: 12,
      });
      setLessons(res.items);
      setTotalItems(res.totalItems);
      setTotalPages(res.totalPages);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải kho bài giảng.');
    } finally {
      setLoading(false);
    }
  }, [search, hskFilter, statusFilter, page]);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  const openLessonForEdit = useCallback(async (id: string) => {
    try {
      setLoading(true);
      const detail = await teacherLessonService.getLessonById(id);
      setEditingId(detail.id);
      setTitle(detail.title);
      setHskLevelId(detail.hskLevelId);
      setTopic(detail.topic);
      setDurationMinutes(detail.durationMinutes);
      setStatus(detail.status);
      setSourceType(detail.sourceType);
      setSections(detail.sections || { ...EMPTY_LESSON_SECTIONS });
      setIsPreview(false);
      setMode('manual');
    } catch (err: any) {
      setError(err?.message || 'Không thể mở bài giảng.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialLessonId) {
      void openLessonForEdit(initialLessonId);
    }
  }, [initialLessonId, openLessonForEdit]);

  const resetEditor = (targetMode: Mode) => {
    setEditingId(null);
    setTitle('');
    setHskLevelId('level-hsk-1');
    setTopic('');
    setDurationMinutes(45);
    setStatus('DRAFT');
    setSourceType(targetMode === 'ai' ? 'AI' : 'MANUAL');
    setSections({ ...EMPTY_LESSON_SECTIONS });
    setAiMeta(null);
    setIsPreview(false);
    setMode(targetMode);
  };

  const handleSave = async (targetStatus: 'DRAFT' | 'READY') => {
    if (!title.trim() || !topic.trim()) {
      setError('Vui lòng nhập tên bài giảng và chủ đề.');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      const payload = {
        title: title.trim(),
        hskLevelId,
        topic: topic.trim(),
        durationMinutes,
        status: targetStatus,
        sourceType,
        sections,
      };
      const saved = editingId
        ? await teacherLessonService.updateLesson(editingId, payload)
        : await teacherLessonService.createLesson(payload);
      setEditingId(saved.id);
      setStatus(saved.status);
      setToast(targetStatus === 'READY' ? 'Đã xác nhận bài giảng sẵn sàng.' : 'Đã lưu bản nháp bài giảng.');
      await loadLessons();
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu bài giảng.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setError('Vui lòng nhập chủ đề để AI soạn bài.');
      return;
    }
    try {
      setGeneratingAI(true);
      setError(null);
      const res = await teacherLessonService.generateWithAI({
        topic: topic.trim(),
        hskLevelId,
        durationMinutes,
        objectives: aiObjectives || undefined,
        weakAreasToReinforce: aiWeakAreas || undefined,
        targetAudience: aiAudience || undefined,
        customInstructions: aiInstructions || undefined,
      });
      setTitle(res.title);
      setSections(res.sections);
      setSourceType('AI');
      setStatus('DRAFT');
      setAiMeta({ provider: res.provider, model: res.model, latencyMs: res.latencyMs });
      setToast('AI đã sinh bản nháp bài giảng. Vui lòng rà soát và nhấn Lưu để xác nhận.');
    } catch (err: any) {
      setError(err?.message || 'AI Provider gặp sự cố khi sinh bài giảng.');
    } finally {
      setGeneratingAI(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      const cloned = await teacherLessonService.duplicateLesson(id);
      setToast(`Đã nhân bản bài giảng "${cloned.title}".`);
      await loadLessons();
    } catch (err: any) {
      setError(err?.message || 'Không thể nhân bản bài giảng.');
    }
  };

  const handleArchive = async (id: string) => {
    if (!window.confirm('Xác nhận lưu trữ hoặc xóa bài giảng này?')) return;
    try {
      await teacherLessonService.deleteOrArchiveLesson(id);
      setToast('Đã cập nhật trạng thái bài giảng.');
      await loadLessons();
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu trữ bài giảng.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Soạn bài & Kho bài giảng"
        subtitle="Kho bài giảng riêng của giáo viên — tách biệt hoàn toàn với giáo trình HSK chính thức."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setMode('library')}
              className={mode === 'library' ? 'ds-btn ds-btn-primary ds-btn-sm' : 'ds-btn ds-btn-outline ds-btn-sm'}
              style={{ gap: '6px' }}
            >
              <BookOpen size={14} /> Kho bài giảng
            </button>
            <button
              type="button"
              onClick={() => resetEditor('manual')}
              className={mode === 'manual' ? 'ds-btn ds-btn-primary ds-btn-sm' : 'ds-btn ds-btn-outline ds-btn-sm'}
              style={{ gap: '6px' }}
            >
              <Plus size={14} /> Soạn bài thủ công
            </button>
            <button
              type="button"
              onClick={() => resetEditor('ai')}
              className={mode === 'ai' ? 'ds-btn ds-btn-primary ds-btn-sm' : 'ds-btn ds-btn-outline ds-btn-sm'}
              style={{ gap: '6px' }}
            >
              <Bot size={14} /> Soạn bài bằng AI
            </button>
          </div>
        }
      />

      {toast && (
        <div style={{ padding: '10px 14px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>×</button>
        </div>
      )}

      {error && (
        <div style={{ padding: '10px 14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {mode === 'library' ? (
        <>
          <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
              <input
                type="text"
                className="ds-input ds-input-sm"
                style={{ paddingLeft: '30px', width: '100%' }}
                placeholder="Tìm theo tên bài giảng hoặc chủ đề..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
            <select className="ds-input ds-input-sm" value={hskFilter} onChange={(e) => { setHskFilter(e.target.value); setPage(1); }}>
              <option value="ALL">Tất cả HSK</option>
              {HSK_OPTIONS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
            </select>
            <select className="ds-input ds-input-sm" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
              <option value="ALL">Tất cả trạng thái</option>
              <option value="DRAFT">Bản nháp (DRAFT)</option>
              <option value="READY">Sẵn sàng (READY)</option>
              <option value="ARCHIVED">Lưu trữ (ARCHIVED)</option>
            </select>
          </div>

          <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflowX: 'auto' }}>
            {loading ? (
              <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>Đang tải kho bài giảng...</div>
            ) : lessons.length === 0 ? (
              <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>
                Chưa có bài giảng nào. Hãy nhấn &ldquo;Soạn bài thủ công&rdquo; hoặc &ldquo;Soạn bài bằng AI&rdquo; để bắt đầu.
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-sm)' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--muted)', fontSize: 'var(--text-xs)' }}>
                    <th style={{ padding: '12px 16px' }}>Tên bài giảng</th>
                    <th style={{ padding: '12px 16px' }}>HSK</th>
                    <th style={{ padding: '12px 16px' }}>Chủ đề</th>
                    <th style={{ padding: '12px 16px' }}>Thời lượng</th>
                    <th style={{ padding: '12px 16px' }}>Trạng thái</th>
                    <th style={{ padding: '12px 16px' }}>Phiên bản / Sử dụng</th>
                    <th style={{ padding: '12px 16px', textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {lessons.map((l) => (
                    <tr key={l.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 600 }}>
                        {l.title}
                        {l.sourceType === 'AI' && <span style={{ marginLeft: '6px', fontSize: '10px', padding: '2px 5px', borderRadius: '4px', backgroundColor: '#eff6ff', color: '#1d4ed8' }}>AI</span>}
                      </td>
                      <td style={{ padding: '12px 16px' }}>{HSK_OPTIONS.find((h) => h.id === l.hskLevelId)?.label || l.hskLevelId}</td>
                      <td style={{ padding: '12px 16px', color: 'var(--muted)' }}>{l.topic}</td>
                      <td style={{ padding: '12px 16px' }}>{l.durationMinutes} phút</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '999px', backgroundColor: l.status === 'READY' ? '#dcfce7' : '#f1f5f9', color: l.status === 'READY' ? '#166534' : '#475569' }}>
                          {l.status}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
                        v{l.currentVersion} • {l.usageCount} lượt dùng
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button type="button" onClick={() => openLessonForEdit(l.id)} className="ds-btn ds-btn-outline ds-btn-sm" title="Chỉnh sửa">
                            <Edit3 size={13} />
                          </button>
                          <button type="button" onClick={() => navigate(`/management/teacher/assignments?fromLessonId=${l.id}`)} className="ds-btn ds-btn-outline ds-btn-sm" title="Tạo bài tập từ bài giảng">
                            <FileCheck2 size={13} /> Tạo đề
                          </button>
                          <button type="button" onClick={() => navigate('/management/teacher/calendar')} className="ds-btn ds-btn-outline ds-btn-sm" title="Gắn vào lịch">
                            <Calendar size={13} />
                          </button>
                          <button type="button" onClick={() => handleDuplicate(l.id)} className="ds-btn ds-btn-outline ds-btn-sm" title="Nhân bản">
                            <Copy size={13} />
                          </button>
                          <button type="button" onClick={() => handleArchive(l.id)} className="ds-btn ds-btn-outline ds-btn-sm" title="Lưu trữ / Xóa">
                            <Archive size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <Pagination currentPage={page} totalPages={totalPages} totalItems={totalItems} pageSize={12} onPageChange={setPage} />
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {mode === 'ai' && (
            <form onSubmit={handleGenerateAI} style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={16} /> Yêu cầu AI soạn bài giảng theo khung chuẩn
                </h3>
                {aiMeta && (
                  <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                    {aiMeta.provider} / {aiMeta.model} ({aiMeta.latencyMs}ms)
                  </span>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Chủ đề bài giảng *</label>
                  <input type="text" className="ds-input ds-input-sm" style={{ width: '100%' }} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="VD: Mua sắm ở siêu thị" required />
                </div>
                <div>
                  <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Trình độ HSK</label>
                  <select className="ds-input ds-input-sm" style={{ width: '100%' }} value={hskLevelId} onChange={(e) => setHskLevelId(e.target.value)}>
                    {HSK_OPTIONS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Thời lượng (phút)</label>
                  <input type="number" className="ds-input ds-input-sm" style={{ width: '100%' }} min={15} max={240} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
                </div>
                <div>
                  <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Đối tượng học sinh</label>
                  <input type="text" className="ds-input ds-input-sm" style={{ width: '100%' }} value={aiAudience} onChange={(e) => setAiAudience(e.target.value)} placeholder="VD: Người đi làm mới học" />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Mục tiêu học tập</label>
                  <input type="text" className="ds-input ds-input-sm" style={{ width: '100%' }} value={aiObjectives} onChange={(e) => setAiObjectives(e.target.value)} placeholder="Học sinh biết hỏi giá và mặc cả..." />
                </div>
                <div>
                  <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Kiến thức cần củng cố</label>
                  <input type="text" className="ds-input ds-input-sm" style={{ width: '100%' }} value={aiWeakAreas} onChange={(e) => setAiWeakAreas(e.target.value)} placeholder="VD: Lượng từ, cấu trúc câu chữ 把" />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Yêu cầu riêng</label>
                <textarea className="ds-input ds-input-sm" style={{ width: '100%' }} rows={2} value={aiInstructions} onChange={(e) => setAiInstructions(e.target.value)} placeholder="Thêm hội thoại thực tế, ít nhất 5 từ vựng trọng tâm..." />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" disabled={generatingAI} className="ds-btn ds-btn-primary ds-btn-sm" style={{ gap: '6px' }}>
                  <Bot size={14} /> {generatingAI ? 'Đang sinh bài giảng...' : 'Sinh bản nháp bằng AI'}
                </button>
              </div>
            </form>
          )}

          {/* Unified 14-Section Lesson Editor */}
          <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--text-base)' }}>
                {editingId ? 'Chỉnh sửa bài giảng' : 'Biên soạn nội dung bài giảng'} ({status})
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={() => setIsPreview((p) => !p)} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
                  <Eye size={14} /> {isPreview ? 'Chế độ sửa' : 'Xem trước'}
                </button>
                <button type="button" disabled={saving} onClick={() => handleSave('DRAFT')} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
                  <Save size={14} /> Lưu bản nháp
                </button>
                <button type="button" disabled={saving} onClick={() => handleSave('READY')} className="ds-btn ds-btn-primary ds-btn-sm" style={{ gap: '6px' }}>
                  <CheckCircle2 size={14} /> Xác nhận sẵn sàng
                </button>
              </div>
            </div>

            {isPreview ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <h2 style={{ margin: 0 }}>{title || '(Chưa đặt tên)'}</h2>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
                  {HSK_OPTIONS.find((h) => h.id === hskLevelId)?.label} • Chủ đề: {topic} • {durationMinutes} phút
                </div>
                <div><strong>Mục tiêu:</strong> {sections.objectives || '—'}</div>
                <div><strong>Kiến thức trọng tâm:</strong> {sections.keyKnowledge || '—'}</div>
                {sections.vocabularies.length > 0 && (
                  <div>
                    <strong>Từ vựng ({sections.vocabularies.length}):</strong>
                    <ul>
                      {sections.vocabularies.map((v, i) => (
                        <li key={i}>{v.hanzi} ({v.pinyin}) — {v.meaning}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {sections.grammarPoints.length > 0 && (
                  <div>
                    <strong>Ngữ pháp ({sections.grammarPoints.length}):</strong>
                    <ul>
                      {sections.grammarPoints.map((g, i) => (
                        <li key={i}><strong>{g.pattern}</strong>: {g.explanation}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div><strong>Tổng kết:</strong> {sections.summary || '—'}</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 120px', gap: '10px' }}>
                  <div>
                    <label htmlFor="lesson-title-input" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>1. Tên bài giảng *</label>
                    <input id="lesson-title-input" type="text" className="ds-input ds-input-sm" style={{ width: '100%' }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Bài 3 - Hỏi đường và phương hướng" />
                  </div>
                  <div>
                    <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>2. Trình độ HSK</label>
                    <select className="ds-input ds-input-sm" style={{ width: '100%' }} value={hskLevelId} onChange={(e) => setHskLevelId(e.target.value)}>
                      {HSK_OPTIONS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="lesson-topic-input" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>3. Chủ đề *</label>
                    <input id="lesson-topic-input" type="text" className="ds-input ds-input-sm" style={{ width: '100%' }} placeholder="VD: Giao tiếp hàng ngày" value={topic} onChange={(e) => setTopic(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>4. Thời lượng (phút)</label>
                    <input type="number" className="ds-input ds-input-sm" style={{ width: '100%' }} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>5. Mục tiêu bài học</label>
                    <textarea className="ds-input ds-input-sm" style={{ width: '100%' }} rows={3} value={sections.objectives} onChange={(e) => setSections((s) => ({ ...s, objectives: e.target.value }))} />
                  </div>
                  <div>
                    <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>6. Kiến thức trọng tâm</label>
                    <textarea className="ds-input ds-input-sm" style={{ width: '100%' }} rows={3} value={sections.keyKnowledge} onChange={(e) => setSections((s) => ({ ...s, keyKnowledge: e.target.value }))} />
                  </div>
                </div>

                {/* 7. Từ vựng */}
                <div style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <strong style={{ fontSize: 'var(--text-sm)' }}>7. Từ vựng ({sections.vocabularies.length})</strong>
                    <button
                      type="button"
                      className="ds-btn ds-btn-outline ds-btn-sm"
                      onClick={() => setSections((s) => ({ ...s, vocabularies: [...s.vocabularies, { hanzi: '', pinyin: '', meaning: '' }] }))}
                    >
                      + Thêm từ vựng
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {sections.vocabularies.map((v, idx) => (
                      <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr auto', gap: '6px' }}>
                        <input type="text" className="ds-input ds-input-sm" placeholder="Chữ Hán" value={v.hanzi} onChange={(e) => setSections((s) => ({ ...s, vocabularies: s.vocabularies.map((x, i) => (i === idx ? { ...x, hanzi: e.target.value } : x)) }))} />
                        <input type="text" className="ds-input ds-input-sm" placeholder="Pinyin" value={v.pinyin} onChange={(e) => setSections((s) => ({ ...s, vocabularies: s.vocabularies.map((x, i) => (i === idx ? { ...x, pinyin: e.target.value } : x)) }))} />
                        <input type="text" className="ds-input ds-input-sm" placeholder="Nghĩa tiếng Việt" value={v.meaning} onChange={(e) => setSections((s) => ({ ...s, vocabularies: s.vocabularies.map((x, i) => (i === idx ? { ...x, meaning: e.target.value } : x)) }))} />
                        <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setSections((s) => ({ ...s, vocabularies: s.vocabularies.filter((_, i) => i !== idx) }))}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 8. Ngữ pháp */}
                <div style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <strong style={{ fontSize: 'var(--text-sm)' }}>8. Ngữ pháp & Cấu trúc câu ({sections.grammarPoints.length})</strong>
                    <button
                      type="button"
                      className="ds-btn ds-btn-outline ds-btn-sm"
                      onClick={() => setSections((s) => ({ ...s, grammarPoints: [...s.grammarPoints, { pattern: '', explanation: '', examples: [] }] }))}
                    >
                      + Thêm ngữ pháp
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {sections.grammarPoints.map((g, idx) => (
                      <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr auto', gap: '6px' }}>
                        <input type="text" className="ds-input ds-input-sm" placeholder="Cấu trúc (VD: A 比 B + Adj)" value={g.pattern} onChange={(e) => setSections((s) => ({ ...s, grammarPoints: s.grammarPoints.map((x, i) => (i === idx ? { ...x, pattern: e.target.value } : x)) }))} />
                        <input type="text" className="ds-input ds-input-sm" placeholder="Giải thích" value={g.explanation} onChange={(e) => setSections((s) => ({ ...s, grammarPoints: s.grammarPoints.map((x, i) => (i === idx ? { ...x, explanation: e.target.value } : x)) }))} />
                        <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setSections((s) => ({ ...s, grammarPoints: s.grammarPoints.filter((_, i) => i !== idx) }))}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 9-14: Examples, Flow, Practice, Review, Summary, Notes */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>13. Tổng kết bài học</label>
                    <textarea className="ds-input ds-input-sm" style={{ width: '100%' }} rows={3} value={sections.summary} onChange={(e) => setSections((s) => ({ ...s, summary: e.target.value }))} />
                  </div>
                  <div>
                    <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>14. Ghi chú & Tài liệu tham khảo</label>
                    <textarea className="ds-input ds-input-sm" style={{ width: '100%' }} rows={3} value={sections.notesAndReferences} onChange={(e) => setSections((s) => ({ ...s, notesAndReferences: e.target.value }))} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherLessonsPage;
