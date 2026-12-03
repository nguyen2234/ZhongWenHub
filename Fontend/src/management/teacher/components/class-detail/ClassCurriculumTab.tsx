import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BookOpen, Check, RefreshCw, Save } from 'lucide-react';
import { teacherPortalService } from '../../services';
import { teacherCurriculumService, type SystemCurriculumSummary, type TeacherCurriculum } from '../../services/teacher-curriculum.service';
import type { ClassCurriculumDTO } from '../../types/class.types';
import './class-curriculum-tab.css';

export interface ClassCurriculumTabProps { classId: string; className: string; }

export const ClassCurriculumTab: React.FC<ClassCurriculumTabProps> = ({ classId, className }) => {
  const [curriculum, setCurriculum] = useState<ClassCurriculumDTO | null>(null);
  const [systemRows, setSystemRows] = useState<SystemCurriculumSummary[]>([]);
  const [personalRows, setPersonalRows] = useState<TeacherCurriculum[]>([]);
  const [selection, setSelection] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [classData, systems, personal] = await Promise.all([
        teacherPortalService.getClassCurriculum(classId), teacherCurriculumService.getSystemCurricula(), teacherCurriculumService.getMyCurricula(),
      ]);
      setCurriculum(classData); setSystemRows(systems); setPersonalRows(personal);
      if (classData.teacherCurriculumId) setSelection(`personal:${classData.teacherCurriculumId}`);
      else if (classData.courseId) setSelection(`system:${classData.courseId}`);
      else setSelection('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể tải giáo trình lớp học.'); }
    finally { setLoading(false); }
  }, [classId]);

  useEffect(() => { void loadData(); }, [loadData]);

  const saveSelection = async () => {
    if (!selection || saving) return;
    const [type, id] = selection.split(':'); if (!id) return;
    setSaving(true); setError(null); setSuccess(false);
    try {
      await teacherPortalService.setClassCurriculum(classId, type === 'personal' ? { teacherCurriculumId: id } : { courseId: id });
      const refreshed = await teacherPortalService.getClassCurriculum(classId); setCurriculum(refreshed); setSuccess(true);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Không thể gán giáo trình cho lớp.'); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="tp-state">Đang tải giáo trình lớp học…</div>;
  return <section className="tc-class-tab">
    <header><div><span className="tc-class-kicker">CHƯƠNG TRÌNH LỚP</span><h3><BookOpen size={18}/> {className}</h3><p>Chọn phiên bản giáo trình cần gắn vào lớp. Backend lưu một snapshot để lịch sử lớp không bị đổi theo các lần chỉnh sửa sau.</p></div><button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => void loadData()} aria-label="Tải lại giáo trình"><RefreshCw size={15}/></button></header>
    {error && <div className="tc-class-alert" role="alert"><AlertCircle size={16}/>{error}<button className="ds-btn ds-btn-outline ds-btn-sm" type="button" onClick={() => void loadData()}>Thử lại</button></div>}
    {success && <div className="tc-class-success" role="status"><Check size={15}/> Đã lưu snapshot giáo trình cho lớp.</div>}
    {curriculum?.curriculumSourceType && <div className="tc-class-snapshot"><strong>Đang áp dụng:</strong> {curriculum.courseTitle || (curriculum.curriculumSourceType === 'PERSONAL' ? personalRows.find((row) => row.id === curriculum.teacherCurriculumId)?.title : systemRows.find((row) => row.id === curriculum.courseId)?.title) || 'Giáo trình đã gán'} <span>{curriculum.curriculumSourceType === 'PERSONAL' ? 'Bản cá nhân' : 'Hệ thống'}{curriculum.curriculumVersion ? ` · phiên bản ${curriculum.curriculumVersion}` : ''}</span></div>}
    <div className="tc-class-options"><fieldset><legend>Giáo trình hệ thống <span>Chỉ đọc</span></legend>{systemRows.length ? systemRows.map((row) => <label key={row.id} className="tc-class-option"><input type="radio" name="class-curriculum" value={`system:${row.id}`} checked={selection === `system:${row.id}`} onChange={(event) => setSelection(event.target.value)}/><span><strong>{row.title}</strong><small>HSK {row.hskLevel} · {row.unitCount} chương · {row.lessonCount} bài</small></span></label>) : <p>Không có giáo trình hệ thống.</p>}</fieldset><fieldset><legend>Giáo trình cá nhân <span>{personalRows.length} bản</span></legend>{personalRows.length ? personalRows.map((row) => <label key={row.id} className="tc-class-option"><input type="radio" name="class-curriculum" value={`personal:${row.id}`} checked={selection === `personal:${row.id}`} onChange={(event) => setSelection(event.target.value)}/><span><strong>{row.title}</strong><small>HSK {row.hskLevelId.replace('level-hsk-', '')} · {row.lessons.length} bài · v{row.version}</small></span></label>) : <p>Chưa có bản cá nhân. Tạo hoặc sao chép giáo trình tại mục Giáo trình.</p>}</fieldset></div>
    {curriculum?.units?.length ? <details className="tc-class-outline"><summary>Nội dung snapshot hiện tại · {curriculum.units.length} chương</summary>{curriculum.units.map((unit) => <div key={unit.id}><strong>Chương {unit.unitNumber}. {unit.title}</strong><span>{unit.lessons.map((lesson) => lesson.title).join(' · ')}</span></div>)}</details> : null}
    <footer><span>Thay đổi nguồn tạo phiên bản snapshot mới của lớp.</span><button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={!selection || saving} onClick={() => void saveSelection()}><Save size={14}/>{saving ? 'Đang lưu…' : 'Gán giáo trình'}</button></footer>
  </section>;
};
