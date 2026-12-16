import { useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { DAY_OF_WEEK_LABELS, type ClassSchedule, type ClassScheduleInput, type DayOfWeek, type LocationType, type TeachingClass } from '../../types/class.types';

interface Props {
  schedules: ClassSchedule[];
  classInfo: TeachingClass;
  onSave: (schedules: ClassScheduleInput[]) => Promise<void>;
  onCancel: () => void;
}

type Row = ClassScheduleInput & { key: number };

export function ClassScheduleEditor({ schedules, classInfo, onSave, onCancel }: Props) {
  const nextKey = useRef(schedules.length);
  const [rows, setRows] = useState<Row[]>(() => schedules.map((s, key) => ({
    key, dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime,
    timezone: s.timezone || 'Asia/Ho_Chi_Minh', locationType: s.locationType,
    meetingUrl: s.meetingUrl, roomLocation: s.roomLocation,
  })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addRow = () => {
    const key = nextKey.current++;
    setRows((current) => [...current, {
      key, dayOfWeek: 'MONDAY', startTime: '19:00', endTime: '20:30',
      timezone: 'Asia/Ho_Chi_Minh', locationType: classInfo.locationType || 'ONLINE',
      meetingUrl: classInfo.meetingUrl || '', roomLocation: classInfo.roomLocation || '',
    }]);
  };
  const changeRow = (key: number, patch: Partial<ClassScheduleInput>) =>
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!rows.length) { setError('Hãy thêm ít nhất một khung giờ học.'); return; }
    for (const row of rows) {
      const time = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
      if (!time.test(row.startTime) || !time.test(row.endTime) || row.startTime >= row.endTime) {
        setError('Giờ bắt đầu phải trước giờ kết thúc và có định dạng HH:mm.'); return;
      }
      if (row.meetingUrl?.trim()) {
        try {
          const url = new URL(row.meetingUrl.trim());
          if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error();
        } catch { setError('Liên kết phòng học phải là URL http hoặc https hợp lệ.'); return; }
      }
    }
    for (const day of Object.keys(DAY_OF_WEEK_LABELS)) {
      const sameDay = rows.filter((row) => row.dayOfWeek === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
      if (sameDay.some((row, index) => index > 0 && sameDay[index - 1].endTime > row.startTime)) {
        setError(`Khung giờ ${DAY_OF_WEEK_LABELS[day as DayOfWeek].full} bị trùng.`); return;
      }
    }
    setSaving(true);
    try {
      await onSave(rows.map((row) => ({
        dayOfWeek: row.dayOfWeek, startTime: row.startTime, endTime: row.endTime,
        timezone: row.timezone, locationType: row.locationType,
        meetingUrl: row.meetingUrl?.trim() || undefined, roomLocation: row.roomLocation?.trim() || undefined,
      })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu lịch học.');
    } finally { setSaving(false); }
  };

  return <form onSubmit={(event) => void submit(event)} style={{ display: 'grid', gap: '12px' }}>
    <p style={{ margin: 0, color: 'var(--muted)', fontSize: 'var(--text-sm)' }}>Chọn các khung giờ lặp lại hằng tuần theo giờ Việt Nam.</p>
    {rows.map((row, index) => <fieldset key={row.key} disabled={saving} style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '12px', display: 'grid', gap: '8px' }}>
      <legend>Buổi {index + 1}</legend>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'end' }}>
        <label>Ngày <select className="tp-select" value={row.dayOfWeek} onChange={(event) => changeRow(row.key, { dayOfWeek: event.target.value as DayOfWeek })}>
          {(Object.keys(DAY_OF_WEEK_LABELS) as DayOfWeek[]).map((day) => <option key={day} value={day}>{DAY_OF_WEEK_LABELS[day].full}</option>)}
        </select></label>
        <label>Bắt đầu <input className="tp-input" type="time" required value={row.startTime} onChange={(event) => changeRow(row.key, { startTime: event.target.value })} /></label>
        <label>Kết thúc <input className="tp-input" type="time" required value={row.endTime} onChange={(event) => changeRow(row.key, { endTime: event.target.value })} /></label>
        <label>Hình thức <select className="tp-select" value={row.locationType} onChange={(event) => changeRow(row.key, { locationType: event.target.value as LocationType })}>
          <option value="ONLINE">Trực tuyến</option><option value="OFFLINE">Tại lớp</option><option value="HYBRID">Kết hợp</option>
        </select></label>
        <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" aria-label={`Xóa buổi ${index + 1}`} onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}><Trash2 size={15} /></button>
      </div>
      {row.locationType !== 'OFFLINE' && <label>Liên kết phòng học <input className="tp-input" type="url" placeholder="https://..." value={row.meetingUrl || ''} onChange={(event) => changeRow(row.key, { meetingUrl: event.target.value })} /></label>}
      {row.locationType !== 'ONLINE' && <label>Địa điểm <input className="tp-input" value={row.roomLocation || ''} onChange={(event) => changeRow(row.key, { roomLocation: event.target.value })} /></label>}
    </fieldset>)}
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
      <button type="button" className="ds-btn ds-btn-outline ds-btn-sm" disabled={saving} onClick={addRow}><Plus size={15} /> Thêm buổi</button>
      <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={saving || !rows.length}>{saving ? 'Đang lưu…' : 'Lưu lịch tuần'}</button>
      <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" disabled={saving} onClick={onCancel}>Hủy</button>
    </div>
    {error && <p role="alert" style={{ color: 'var(--danger, #b42318)' }}>{error}</p>}
  </form>;
}
