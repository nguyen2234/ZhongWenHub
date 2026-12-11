import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Clock3, LoaderCircle, RefreshCw, Save } from 'lucide-react';
import { useLearningState } from '../../learning';
import { studentLearningPreferencesService } from '../services/student-learning-preferences.service';
import '../../student-account-pages.css';
import './student-settings-page.css';

const hskLevels = Array.from({ length: 9 }, (_, index) => index + 1);

export const SettingsPage = () => {
  const { syncWithServer } = useLearningState();
  const [selectedHskLevel, setSelectedHskLevel] = useState(1);
  const [dailyMinutes, setDailyMinutes] = useState(30);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const loadPreferences = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const state = await studentLearningPreferencesService.get();
      setSelectedHskLevel(state.selectedHskLevel);
      setDailyMinutes(state.dailyGoal.targetMinutes);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Không thể tải mục tiêu học tập.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadPreferences(); }, [loadPreferences]);

  const savePreferences = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    if (!Number.isInteger(selectedHskLevel) || selectedHskLevel < 1 || selectedHskLevel > 9 || !Number.isFinite(dailyMinutes) || dailyMinutes < 1) {
      setSaveError('Chọn cấp độ HSK từ 1 đến 9 và mục tiêu thời gian lớn hơn 0.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setSaved(false);
    setSaveError(null);
    try {
      const updated = await studentLearningPreferencesService.update({ selectedHskLevel, targetDailyMinutes: dailyMinutes });
      setSelectedHskLevel(updated.selectedHskLevel);
      setDailyMinutes(updated.dailyGoal.targetMinutes);
      await syncWithServer?.();
      setSaved(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Không thể lưu mục tiêu học tập. Thay đổi chưa được xác nhận.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (loading) return <main className="student-content-container student-settings-page"><div className="account-page-state" role="status"><LoaderCircle className="account-spin" size={22} />Đang tải mục tiêu học tập…</div></main>;
  if (loadError) return <main className="student-content-container student-settings-page"><section className="account-page-state account-page-error" role="alert"><RefreshCw size={23} /><h1>Chưa tải được cài đặt</h1><p>{loadError}</p><button type="button" onClick={() => void loadPreferences()}>Thử lại</button></section></main>;

  return (
    <main className="student-content-container student-settings-page">
      <header className="student-account-heading"><div><p className="student-account-eyebrow">CÁ NHÂN HÓA VIỆC HỌC</p><h1>Mục tiêu học tập</h1><p>Các mục tiêu này được lưu trong hồ sơ học tập của bạn.</p></div><Link className="account-page-link" to="/profile">Hồ sơ cá nhân <ArrowRight size={16} /></Link></header>
      <form className="settings-preferences-panel" onSubmit={(event) => void savePreferences(event)}>
        <div className="account-section-heading"><div><p className="student-account-eyebrow">LỘ TRÌNH CỦA BẠN</p><h2>Ưu tiên học tập</h2><p>Những giá trị hiện tại được tải từ hồ sơ học tập trên máy chủ.</p></div><BookOpen size={21} /></div>
        {saveError && <div className="account-form-error" role="alert">{saveError}</div>}
        {saved && <div className="account-form-success" role="status">Mục tiêu đã được lưu vào hồ sơ học tập.</div>}
        <div className="settings-fields-grid">
          <label className="account-field"><span>Cấp độ đang học</span><select value={selectedHskLevel} disabled={saving} onChange={(event) => { setSelectedHskLevel(Number(event.target.value)); setSaved(false); setSaveError(null); }}>{hskLevels.map((level) => <option key={level} value={level}>HSK {level}</option>)}</select><small>Chọn cấp độ hiện tại để điều chỉnh lộ trình và nội dung gợi ý.</small></label>
          <label className="account-field"><span>Mục tiêu học mỗi ngày</span><div className="settings-number-field"><input type="number" min={1} step={1} value={dailyMinutes} disabled={saving} onChange={(event) => { setDailyMinutes(Number(event.target.value)); setSaved(false); setSaveError(null); }} /><span>phút / ngày</span><Clock3 size={16} /></div><small>Đây là số phút mục tiêu đã lưu; hệ thống không tạo nhắc giờ cố định.</small></label>
        </div>
        <div className="settings-current-summary"><span>Cấp độ hiện tại</span><strong>HSK {selectedHskLevel}</strong><span className="settings-summary-divider" aria-hidden="true" /><span>Mục tiêu mỗi ngày</span><strong>{dailyMinutes} phút</strong></div>
        <footer className="account-form-footer"><span>Các thay đổi sẽ được đồng bộ với lộ trình học sau khi máy chủ xác nhận.</span><button className="account-primary-button" type="submit" disabled={saving}>{saving ? <><LoaderCircle size={16} className="account-spin" />Đang lưu…</> : <><Save size={16} />Lưu mục tiêu</>}</button></footer>
      </form>
    </main>
  );
};

export default SettingsPage;
