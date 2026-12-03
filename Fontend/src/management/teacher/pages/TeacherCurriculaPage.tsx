import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BookCopy, BookOpen, Check, ChevronRight, Loader2, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { PageHeader } from '../../shared/components';
import { teacherCurriculumService, type SystemCurriculumDetail, type SystemCurriculumSummary, type TeacherCurriculum, type TeacherCurriculumLesson } from '../services/teacher-curriculum.service';
import './teacher-curricula.css';

const hskOptions = [...[1, 2, 3, 4, 5, 6].map((level) => ({ id: `level-hsk-${level}`, label: `HSK ${level}` })), { id: 'level-hsk-79', label: 'HSK 7–9' }];

export const TeacherCurriculaPage: React.FC = () => {
  const [systemRows, setSystemRows] = useState<SystemCurriculumSummary[]>([]);
  const [personalRows, setPersonalRows] = useState<TeacherCurriculum[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [systemDetail, setSystemDetail] = useState<SystemCurriculumDetail | null>(null);
  const [detail, setDetail] = useState<TeacherCurriculum | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [hskLevelId, setHskLevelId] = useState('');
  const [lessonForm, setLessonForm] = useState({ unitNumber: '1', unitTitle: '', lessonNumber: '1', title: '', pinyinTitle: '', vietnameseTitle: '', contentSummary: '' });
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [system, personal] = await Promise.all([teacherCurriculumService.getSystemCurricula(), teacherCurriculumService.getMyCurricula()]);
      setSystemRows(system); setPersonalRows(personal);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể tải kho giáo trình.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const selectPersonal = async (id: string) => {
    setSelectedId(id); setSystemDetail(null); setError(null); setNotice(null);
    if (!id) { setDetail(null); return; }
    try {
      const selected = await teacherCurriculumService.getMyCurriculum(id);
      setDetail(selected); setTitle(selected.title); setDescription(selected.description); setHskLevelId(selected.hskLevelId);
    } catch (reason) { setDetail(null); setError(reason instanceof Error ? reason.message : 'Không thể mở giáo trình cá nhân.'); }
  };

  const openSystem = async (id: string) => {
    setSelectedId(id); setDetail(null); setError(null); setNotice(null);
    try { setSystemDetail(await teacherCurriculumService.getSystemCurriculum(id)); }
    catch (reason) { setSystemDetail(null); setError(reason instanceof Error ? reason.message : 'Không thể mở giáo trình hệ thống.'); }
  };

  const saveCurriculum = async (event: React.FormEvent) => {
    event.preventDefault(); if (saving || !title.trim() || !hskLevelId) return;
    setSaving(true); setError(null); setNotice(null);
    try {
      const payload = { title: title.trim(), description: description.trim(), hskLevelId };
      const saved = detail ? await teacherCurriculumService.update(detail.id, payload) : await teacherCurriculumService.create(payload);
      setDetail(saved); setSelectedId(saved.id); setTitle(saved.title); setDescription(saved.description); setHskLevelId(saved.hskLevelId);
      setNotice(detail ? 'Đã lưu thay đổi. Phiên bản giáo trình đã được cập nhật.' : 'Đã tạo giáo trình cá nhân.');
      await loadData();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể lưu giáo trình.'); }
    finally { setSaving(false); }
  };

  const startNew = () => { setSelectedId('new'); setDetail(null); setSystemDetail(null); setTitle(''); setDescription(''); setHskLevelId(''); setError(null); setNotice(null); };
  const copySystem = async (id: string) => {
    if (saving) return; setSaving(true); setError(null);
    try { const copied = await teacherCurriculumService.copySystemCurriculum(id); await loadData(); await selectPersonal(copied.id); setNotice('Đã sao chép thành giáo trình cá nhân. Bản hệ thống vẫn được giữ nguyên.'); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể sao chép giáo trình.'); }
    finally { setSaving(false); }
  };

  const editLesson = (lesson: TeacherCurriculumLesson) => {
    setEditingLessonId(lesson.id); setLessonForm({ unitNumber: String(lesson.unitNumber), unitTitle: lesson.unitTitle, lessonNumber: String(lesson.lessonNumber), title: lesson.title, pinyinTitle: lesson.pinyinTitle, vietnameseTitle: lesson.vietnameseTitle, contentSummary: lesson.contentSummary });
  };
  const saveLesson = async (event: React.FormEvent) => {
    event.preventDefault(); if (!detail || saving || !lessonForm.title.trim()) return;
    setSaving(true); setError(null); setNotice(null);
    try {
      const payload = { unitNumber: Math.max(1, Number(lessonForm.unitNumber) || 1), unitTitle: lessonForm.unitTitle.trim(), lessonNumber: Math.max(1, Number(lessonForm.lessonNumber) || 1), title: lessonForm.title.trim(), pinyinTitle: lessonForm.pinyinTitle.trim(), vietnameseTitle: lessonForm.vietnameseTitle.trim(), contentSummary: lessonForm.contentSummary.trim() };
      if (editingLessonId) await teacherCurriculumService.updateLesson(detail.id, editingLessonId, payload); else await teacherCurriculumService.addLesson(detail.id, payload);
      setDetail(await teacherCurriculumService.getMyCurriculum(detail.id)); setEditingLessonId(null); setLessonForm({ unitNumber: '1', unitTitle: '', lessonNumber: '1', title: '', pinyinTitle: '', vietnameseTitle: '', contentSummary: '' }); setNotice('Đã lưu nội dung bài học.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể lưu bài học.'); }
    finally { setSaving(false); }
  };
  const deleteLesson = async (lesson: TeacherCurriculumLesson) => {
    if (!detail || saving || !window.confirm(`Xóa bài “${lesson.title}” khỏi giáo trình cá nhân?`)) return;
    setSaving(true); setError(null);
    try { await teacherCurriculumService.deleteLesson(detail.id, lesson.id); setDetail(await teacherCurriculumService.getMyCurriculum(detail.id)); setNotice('Đã xóa bài học.'); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể xóa bài học.'); }
    finally { setSaving(false); }
  };

  const groupedLessons = (detail?.lessons ?? []).reduce<Record<string, TeacherCurriculumLesson[]>>((groups, lesson) => { const key = `${lesson.unitNumber} · ${lesson.unitTitle}`; (groups[key] ??= []).push(lesson); return groups; }, {});

  return <main className="teacher-curricula">
    <PageHeader title="Giáo trình" subtitle="Duyệt giáo trình hệ thống, tạo bản cá nhân và tổ chức nội dung cho lớp." actions={<><button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => void loadData()} disabled={loading}><RefreshCw size={14}/> Làm mới</button><button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={startNew}><Plus size={14}/> Tạo cá nhân</button></>} />
    {error && <div className="tc-alert tc-error" role="alert"><AlertCircle size={16}/>{error}<button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => void loadData()}>Tải lại</button></div>}
    {notice && <div className="tc-alert tc-success" role="status"><Check size={16}/>{notice}</div>}
    {loading ? <div className="tc-state"><Loader2 className="tc-spin"/>Đang tải giáo trình…</div> : <div className="tc-workspace">
      <aside className="tc-library"><section><div className="tc-list-heading"><div><h2>Giáo trình cá nhân</h2><span>{personalRows.length} giáo trình</span></div><button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={startNew} aria-label="Tạo giáo trình cá nhân"><Plus size={16}/></button></div>{personalRows.length ? personalRows.map((row) => <button type="button" key={row.id} className={`tc-list-item ${selectedId === row.id ? 'selected' : ''}`} onClick={() => void selectPersonal(row.id)}><BookOpen size={16}/><span><strong>{row.title}</strong><small>HSK {row.hskLevelId.replace('level-hsk-', '')} · {row.lessons.length} bài · v{row.version}</small></span><ChevronRight size={15}/></button>) : <p className="tc-muted">Bạn chưa tạo giáo trình cá nhân.</p>}</section>
        <section><div className="tc-list-heading"><div><h2>Giáo trình hệ thống</h2><span>Chỉ đọc · sao chép để tùy chỉnh</span></div></div>{systemRows.length ? systemRows.map((row) => <button type="button" key={row.id} className={`tc-list-item ${selectedId === row.id ? 'selected' : ''}`} onClick={() => void openSystem(row.id)}><BookOpen size={16}/><span><strong>{row.title}</strong><small>HSK {row.hskLevel} · {row.unitCount} chương · {row.lessonCount} bài</small></span><ChevronRight size={15}/></button>) : <p className="tc-muted">Kho hệ thống hiện chưa có giáo trình.</p>}</section></aside>
      <section className="tc-detail">{systemDetail ? <><div className="tc-detail-heading"><div><span className="tc-eyebrow">GIÁO TRÌNH HỆ THỐNG · CHỈ ĐỌC</span><h2>{systemDetail.title}</h2><p>{systemDetail.description || systemDetail.code} · HSK {systemDetail.hskLevel}</p></div><button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={saving} onClick={() => void copySystem(systemDetail.id)}><BookCopy size={15}/>{saving ? 'Đang sao chép…' : 'Sao chép thành bản cá nhân'}</button></div>{systemDetail.units.map((unit) => <details className="tc-unit" key={unit.id} open><summary>Chương {unit.unitNumber} · {unit.title}<span>{unit.lessons.length} bài</span></summary><div className="tc-lesson-list">{unit.lessons.map((lesson) => <div className="tc-system-lesson" key={lesson.id}><div><strong>Bài {lesson.lessonNumber}. {lesson.title}</strong><span>{lesson.pinyinTitle}{lesson.vietnameseTitle ? ` · ${lesson.vietnameseTitle}` : ''}</span></div><small>{lesson.isPublished ? 'Đã xuất bản' : 'Bản nháp'}</small></div>)}</div></details>)}</> : selectedId === 'new' || detail ? <><div className="tc-detail-heading"><div><span className="tc-eyebrow">KHÔNG ẢNH HƯỞNG BẢN HỆ THỐNG</span><h2>{detail ? detail.title : 'Giáo trình cá nhân mới'}</h2><p>{detail ? `Phiên bản ${detail.version} · ${detail.lessons.length} bài học` : 'Tạo cấu trúc riêng để điều chỉnh theo lớp bạn phụ trách.'}</p></div></div>
        <form className="tc-form" onSubmit={(event) => void saveCurriculum(event)}><label>Tên giáo trình<input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên giáo trình"/></label><label>Cấp độ<select required value={hskLevelId} onChange={(e) => setHskLevelId(e.target.value)}><option value="">Chọn cấp độ</option>{hskOptions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label className="tc-wide">Mô tả<textarea rows={2} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mục tiêu hoặc phạm vi nội dung"/></label><div className="tc-form-actions"><span>{detail ? 'Lưu thay đổi sẽ tạo phiên bản mới.' : 'Giáo trình mới thuộc tài khoản giáo viên hiện tại.'}</span><button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={saving}>{saving ? <Loader2 className="tc-spin" size={15}/> : <Save size={15}/>} Lưu giáo trình</button></div></form>
        {detail && <><div className="tc-subheading"><div><h3>Cấu trúc bài học</h3><span>Các thay đổi chỉ cập nhật bản cá nhân, không đổi snapshot lớp đã gán.</span></div></div>{Object.entries(groupedLessons).length ? Object.entries(groupedLessons).map(([unit, lessons]) => <section className="tc-unit" key={unit}><h4>Chương {unit}</h4>{lessons.sort((a,b) => a.lessonNumber - b.lessonNumber).map((lesson) => <div className="tc-personal-lesson" key={lesson.id}><div><strong>{lesson.lessonNumber}. {lesson.title}</strong><span>{[lesson.pinyinTitle, lesson.vietnameseTitle].filter(Boolean).join(' · ')}</span>{lesson.contentSummary && <p>{lesson.contentSummary}</p>}</div><div><button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => editLesson(lesson)}>Sửa</button><button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" disabled={saving} aria-label={`Xóa ${lesson.title}`} onClick={() => void deleteLesson(lesson)}><Trash2 size={14}/></button></div></div>)}</section>) : <div className="tc-muted">Giáo trình này chưa có bài học.</div>}
          <form className="tc-lesson-form" onSubmit={(event) => void saveLesson(event)}><h3>{editingLessonId ? 'Chỉnh sửa bài học' : 'Thêm bài học'}</h3><div className="tc-form-grid"><label>Chương số<input type="number" min="1" value={lessonForm.unitNumber} onChange={(e) => setLessonForm((v) => ({...v, unitNumber:e.target.value}))}/></label><label>Tên chương<input maxLength={200} value={lessonForm.unitTitle} onChange={(e) => setLessonForm((v) => ({...v, unitTitle:e.target.value}))}/></label><label>Bài số<input type="number" min="1" value={lessonForm.lessonNumber} onChange={(e) => setLessonForm((v) => ({...v, lessonNumber:e.target.value}))}/></label><label className="tc-wide">Tên bài<input required maxLength={200} value={lessonForm.title} onChange={(e) => setLessonForm((v) => ({...v, title:e.target.value}))}/></label><label>Pinyin<input maxLength={200} value={lessonForm.pinyinTitle} onChange={(e) => setLessonForm((v) => ({...v, pinyinTitle:e.target.value}))}/></label><label>Nghĩa tiếng Việt<input maxLength={200} value={lessonForm.vietnameseTitle} onChange={(e) => setLessonForm((v) => ({...v, vietnameseTitle:e.target.value}))}/></label><label className="tc-wide">Tóm tắt nội dung<textarea rows={2} maxLength={4000} value={lessonForm.contentSummary} onChange={(e) => setLessonForm((v) => ({...v, contentSummary:e.target.value}))}/></label></div><div className="tc-form-actions"><button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => { setEditingLessonId(null); setLessonForm({unitNumber:'1',unitTitle:'',lessonNumber:'1',title:'',pinyinTitle:'',vietnameseTitle:'',contentSummary:''}); }}>Làm mới biểu mẫu</button><button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={saving}>{saving ? 'Đang lưu…' : editingLessonId ? 'Lưu bài học' : 'Thêm bài'}</button></div></form></>}</> : <div className="tc-state"><BookOpen size={26}/><strong>Chọn một giáo trình</strong><span>Xem nội dung hệ thống hoặc mở bản cá nhân để chỉnh sửa.</span></div>}</section>
    </div>}
  </main>;
};

export default TeacherCurriculaPage;
