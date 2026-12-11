import React, { useState } from 'react';
import { AlertCircle, CalendarDays, CheckCircle2, Clock3, Target } from 'lucide-react';
import type { LearningGoal, UpdateLearningGoalRequest } from '../services/learning-path.service';

interface GoalSetupCardProps {
  initialGoal?: LearningGoal | null;
  selectedHskLevel?: number;
  onSaveGoal: (goal: UpdateLearningGoalRequest) => Promise<void>;
  isLoading?: boolean;
}

const SKILL_OPTIONS = [
  { id: 'vocabulary', label: 'Từ vựng', description: 'Chữ Hán và ngữ nghĩa' },
  { id: 'grammar', label: 'Ngữ pháp', description: 'Cấu trúc và cách dùng' },
  { id: 'reading', label: 'Đọc hiểu', description: 'Đọc và nắm ý chính' },
  { id: 'listening', label: 'Nghe hiểu', description: 'Âm thanh và hội thoại' },
  { id: 'pinyin', label: 'Pinyin', description: 'Phát âm và thanh điệu' },
];
const DAYS_OPTIONS = [3, 4, 5, 6, 7];
const INTENSITIES = [
  { id: 'light', title: 'Nhẹ nhàng', detail: 'Duy trì đều đặn' },
  { id: 'balanced', title: 'Cân bằng', detail: 'Nhịp học ổn định' },
  { id: 'intensive', title: 'Tập trung', detail: 'Tăng cường độ học' },
];

export const GoalSetupCard: React.FC<GoalSetupCardProps> = ({ initialGoal, selectedHskLevel = 1, onSaveGoal, isLoading = false }) => {
  const [targetHskLevel, setTargetHskLevel] = useState(initialGoal?.targetHskLevel ?? Math.min(6, selectedHskLevel + 1));
  const [dailyMinutes, setDailyMinutes] = useState(initialGoal?.dailyStudyMinutes ?? 30);
  const [daysPerWeek, setDaysPerWeek] = useState(initialGoal?.studyDaysPerWeek ?? 5);
  const [intensityMode, setIntensityMode] = useState(initialGoal?.intensityMode ?? 'balanced');
  const [targetDate, setTargetDate] = useState(() => initialGoal?.targetDate ? new Date(initialGoal.targetDate).toISOString().slice(0, 10) : '');
  const [selectedSkills, setSelectedSkills] = useState(initialGoal?.prioritySkills?.length ? initialGoal.prioritySkills : ['vocabulary', 'grammar']);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const toggleSkill = (skill: string) => setSelectedSkills((current) => current.includes(skill)
    ? current.length > 1 ? current.filter((item) => item !== skill) : current
    : [...current, skill]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaved(false);
    try {
      await onSaveGoal({ targetHskLevel, dailyStudyMinutes: dailyMinutes, studyDaysPerWeek: daysPerWeek, targetDate: targetDate ? `${targetDate}T00:00:00.000Z` : null, prioritySkills: selectedSkills, intensityMode });
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể lưu mục tiêu học tập.');
    }
  };

  return (
    <section className="goal-setup" aria-labelledby="goal-setup-title">
      <header className="goal-setup-heading"><span><Target size={18} /></span><div><p className="path-eyebrow">CÀI ĐẶT CÁ NHÂN</p><h2 id="goal-setup-title">Mục tiêu học tập</h2><p>Điều chỉnh kế hoạch theo thời gian và kỹ năng bạn muốn ưu tiên.</p></div></header>
      {error && <div className="goal-feedback is-error" role="alert"><AlertCircle size={16} />{error}</div>}
      {saved && <div className="goal-feedback is-success" role="status"><CheckCircle2 size={16} />Đã lưu mục tiêu và cập nhật lộ trình.</div>}
      <form className="goal-form" onSubmit={submit}>
        <fieldset className="goal-fieldset"><legend>Cấp độ HSK mục tiêu</legend><p className="goal-field-hint">Cấp độ đang học: HSK {selectedHskLevel}</p><div className="goal-choice-grid goal-level-grid">{[1, 2, 3, 4, 5, 6].map((level) => <button key={level} type="button" aria-pressed={targetHskLevel === level} onClick={() => setTargetHskLevel(level)}>HSK {level}</button>)}</div></fieldset>
        <div className="goal-form-row">
          <fieldset className="goal-fieldset"><legend><Clock3 size={15} /> Thời gian mỗi ngày</legend><div className="goal-choice-grid goal-minute-grid">{[15, 30, 45, 60].map((minutes) => <button key={minutes} type="button" aria-pressed={dailyMinutes === minutes} onClick={() => setDailyMinutes(minutes)}>{minutes} phút</button>)}</div></fieldset>
          <fieldset className="goal-fieldset"><legend><CalendarDays size={15} /> Ngày học mỗi tuần</legend><div className="goal-choice-grid goal-days-grid">{DAYS_OPTIONS.map((days) => <button key={days} type="button" aria-pressed={daysPerWeek === days} onClick={() => setDaysPerWeek(days)}>{days}</button>)}</div></fieldset>
        </div>
        <div className="goal-date-field"><label htmlFor="goal-target-date">Ngày mục tiêu <span>(không bắt buộc)</span></label><input id="goal-target-date" type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} /></div>
        <fieldset className="goal-fieldset"><legend>Cường độ</legend><div className="goal-choice-grid goal-intensity-grid">{INTENSITIES.map((choice) => <button key={choice.id} type="button" aria-pressed={intensityMode === choice.id} onClick={() => setIntensityMode(choice.id)}><strong>{choice.title}</strong><small>{choice.detail}</small></button>)}</div></fieldset>
        <fieldset className="goal-fieldset"><legend>Kỹ năng ưu tiên</legend><p className="goal-field-hint">Chọn ít nhất một kỹ năng.</p><div className="goal-skill-grid">{SKILL_OPTIONS.map((skill) => <label key={skill.id} className={selectedSkills.includes(skill.id) ? 'is-selected' : ''}><input type="checkbox" checked={selectedSkills.includes(skill.id)} onChange={() => toggleSkill(skill.id)} /><span><strong>{skill.label}</strong><small>{skill.description}</small></span></label>)}</div></fieldset>
        <div className="goal-form-footer"><span>Thay đổi sẽ được dùng để tạo lại lộ trình cá nhân.</span><button type="submit" disabled={isLoading || selectedSkills.length === 0}>{isLoading ? 'Đang cập nhật…' : 'Lưu và cập nhật lộ trình'}</button></div>
      </form>
    </section>
  );
};
