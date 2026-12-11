import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, MapPin, RefreshCw, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../shared/components';
import '../components/teacher-portal.css';
import { teacherPortalService } from '../services';
import { teacherCalendarService, type CalendarSessionItem } from '../services/teacher-calendar.service';
import type { ClassSummaryDTO } from '../types';

type ViewMode = 'month' | 'week' | 'day';
const WEEKDAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const pad = (value: number) => String(value).padStart(2, '0');
const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parseKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const mondayOf = (date: Date) => {
  const value = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  value.setDate(value.getDate() + (value.getDay() === 0 ? -6 : 1 - value.getDay()));
  return value;
};
const addDays = (date: Date, days: number) => {
  const value = new Date(date);
  value.setDate(value.getDate() + days);
  return value;
};
const dateLabel = (key: string, options?: Intl.DateTimeFormatOptions) =>
  parseKey(key).toLocaleDateString('vi-VN', options ?? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function safeHttpUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

const statusLabel: Record<string, string> = {
  SCHEDULED: 'Sắp diễn ra',
  COMPLETED: 'Đã hoàn tất',
  CANCELLED: 'Đã hủy',
};

export const TeacherCalendarPage: React.FC = () => {
  const [view, setView] = useState<ViewMode>('month');
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const [classId, setClassId] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
  const [sessions, setSessions] = useState<CalendarSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(() => parseKey(selectedDate), [selectedDate]);
  const range = useMemo(() => {
    if (view === 'day') return { from: selectedDate, to: selectedDate };
    if (view === 'week') {
      const start = mondayOf(selected);
      return { from: dateKey(start), to: dateKey(addDays(start, 6)) };
    }
    const monthStart = new Date(selected.getFullYear(), selected.getMonth(), 1);
    const monthEnd = new Date(selected.getFullYear(), selected.getMonth() + 1, 0);
    const start = mondayOf(monthStart);
    const end = addDays(mondayOf(monthEnd), 6);
    return { from: dateKey(start), to: dateKey(end) };
  }, [selected, selectedDate, view]);

  const load = useCallback(async (active: () => boolean = () => true) => {
    setLoading(true);
    setError(null);
    try {
      const [calendarRows, classResponse] = await Promise.all([
        teacherCalendarService.getTeacherCalendar({ ...range, classId, status }),
        teacherPortalService.getClasses(
          { search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' },
          { page: 1, pageSize: 100 },
        ),
      ]);
      if (!active()) return;
      setSessions(calendarRows);
      setClasses(classResponse.items);
    } catch (failure) {
      if (!active()) return;
      setSessions([]);
      setError(failure instanceof Error ? failure.message : 'Không thể tải lịch giảng dạy.');
    } finally {
      if (active()) setLoading(false);
    }
  }, [classId, range, status]);

  useEffect(() => {
    let active = true;
    void load(() => active);
    return () => { active = false; };
  }, [load]);

  const sessionsByDate = useMemo(() => {
    const grouped = new Map<string, CalendarSessionItem[]>();
    sessions.forEach((session) => grouped.set(session.sessionDate, [...(grouped.get(session.sessionDate) ?? []), session]));
    grouped.forEach((rows) => rows.sort((a, b) => a.startTime.localeCompare(b.startTime)));
    return grouped;
  }, [sessions]);

  const monthCells = useMemo(() => {
    const start = mondayOf(new Date(selected.getFullYear(), selected.getMonth(), 1));
    return Array.from({ length: 42 }, (_, index) => addDays(start, index));
  }, [selected]);

  const shift = (direction: -1 | 1) => {
    const next = new Date(selected);
    if (view === 'month') next.setMonth(next.getMonth() + direction);
    else if (view === 'week') next.setDate(next.getDate() + 7 * direction);
    else next.setDate(next.getDate() + direction);
    setSelectedDate(dateKey(next));
  };

  const heading = view === 'month'
    ? selected.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })
    : view === 'week'
      ? `${dateLabel(range.from, { day: 'numeric', month: 'short' })} – ${dateLabel(range.to, { day: 'numeric', month: 'short', year: 'numeric' })}`
      : dateLabel(selectedDate);

  const agenda = useMemo(() => (sessionsByDate.get(selectedDate) ?? []).slice().sort((a, b) => a.startTime.localeCompare(b.startTime)), [sessionsByDate, selectedDate]);

  return (
    <div className="teacher-calendar-page tp-page">
      <PageHeader
        title="Lịch giảng dạy"
        subtitle="Theo dõi các buổi học đã được hệ thống xác lập cho lớp của bạn. Lịch này chỉ xem; thay đổi lịch ban đầu được quản lý trong hồ sơ lớp."
        actions={<button type="button" onClick={() => void load()} className="ds-btn ds-btn-outline ds-btn-sm" disabled={loading}><RefreshCw size={15} /> Làm mới</button>}
      />

      <section className="tp-calendar-workspace" aria-label="Lịch buổi học">
        <div className="tp-calendar-toolbar">
          <div className="tp-calendar-period">
            <div className="tp-calendar-nav" aria-label="Điều hướng lịch">
              <button type="button" className="ds-btn ds-btn-outline ds-btn-icon" aria-label="Khoảng trước" onClick={() => shift(-1)}><ChevronLeft size={17} /></button>
              <button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => setSelectedDate(dateKey(new Date()))}>Hôm nay</button>
              <button type="button" className="ds-btn ds-btn-outline ds-btn-icon" aria-label="Khoảng sau" onClick={() => shift(1)}><ChevronRight size={17} /></button>
            </div>
            <h2>{heading}</h2>
          </div>
          <div className="tp-calendar-filters">
            <label><span>Lớp</span><select className="ds-input ds-input-sm" value={classId} onChange={(event) => setClassId(event.target.value)}><option value="ALL">Tất cả lớp</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label><span>Trạng thái</span><select className="ds-input ds-input-sm" value={status} onChange={(event) => setStatus(event.target.value)}><option value="ALL">Tất cả</option><option value="SCHEDULED">Sắp diễn ra</option><option value="COMPLETED">Đã hoàn tất</option><option value="CANCELLED">Đã hủy</option></select></label>
          </div>
          <div className="tp-calendar-view-switch" role="group" aria-label="Kiểu hiển thị">
            {(['month', 'week', 'day'] as const).map((mode) => <button key={mode} type="button" aria-pressed={view === mode} className={view === mode ? 'is-active' : ''} onClick={() => setView(mode)}>{mode === 'month' ? 'Tháng' : mode === 'week' ? 'Tuần' : 'Ngày'}</button>)}
          </div>
        </div>

        {error ? (
          <div className="tp-state tp-state-error" role="alert"><strong>Không thể tải lịch</strong><span>{error}</span><button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => void load()}>Thử lại</button></div>
        ) : loading ? (
          <div className="tp-state" role="status" aria-live="polite"><RefreshCw className="tp-spin" size={18} /> Đang tải lịch từ máy chủ…</div>
        ) : view === 'month' ? (
          <div className="tp-calendar-grid" role="grid" aria-label={heading}>
            {WEEKDAYS.map((day) => <div key={day} className="tp-calendar-weekday" role="columnheader">{day}</div>)}
            {monthCells.map((date) => {
              const key = dateKey(date);
              const rows = sessionsByDate.get(key) ?? [];
              const outside = date.getMonth() !== selected.getMonth();
              return <button key={key} type="button" role="gridcell" aria-label={`${dateLabel(key)}${rows.length ? `, ${rows.length} buổi học` : ''}`} aria-pressed={selectedDate === key} className={`tp-calendar-date${outside ? ' is-outside' : ''}${selectedDate === key ? ' is-selected' : ''}${key === dateKey(new Date()) ? ' is-today' : ''}`} onClick={() => setSelectedDate(key)}>
                <span className="tp-calendar-day-number">{date.getDate()}</span>
                {rows.slice(0, 2).map((row) => <span className={`tp-calendar-event tp-event-${row.status.toLowerCase()}`} key={row.id}><b>{row.startTime}</b><span>{row.className}</span></span>)}
                {rows.length > 2 && <span className="tp-calendar-more">+{rows.length - 2} buổi khác</span>}
                {rows.length > 0 && <span className="tp-calendar-mobile-count" aria-hidden="true">{rows.length}</span>}
              </button>;
            })}
          </div>
        ) : view === 'week' ? (
          <div className="tp-calendar-week-list">
            {Array.from({ length: 7 }, (_, index) => dateKey(addDays(mondayOf(selected), index))).map((key) => <DayRow key={key} date={key} sessions={sessionsByDate.get(key) ?? []} selected={selectedDate === key} onSelect={setSelectedDate} />)}
          </div>
        ) : (
          <div className="tp-calendar-day-list"><DayRow date={selectedDate} sessions={agenda} selected onSelect={setSelectedDate} /></div>
        )}
      </section>

      <section className="tp-calendar-agenda" aria-labelledby="tp-agenda-title">
        <header><div><span className="tp-section-kicker">BUỔI HỌC TRONG NGÀY</span><h2 id="tp-agenda-title">{dateLabel(selectedDate)}</h2></div><span className="tp-agenda-count">{loading ? '…' : `${agenda.length} buổi`}</span></header>
        {error ? null : loading ? <div className="tp-agenda-empty" role="status">Đang tải dữ liệu buổi học…</div> : agenda.length === 0 ? <div className="tp-agenda-empty"><CalendarDays size={20} /><span>Không có buổi học trong ngày này.</span></div> : <div className="tp-agenda-list">{agenda.map((session) => <article className="tp-agenda-session" key={session.id}>
          <div className="tp-agenda-time"><strong>{session.startTime}</strong><span>{session.endTime}</span></div>
          <div className="tp-agenda-session-main"><div className="tp-agenda-title-row"><h3>{session.className}</h3><span className={`tp-session-status tp-status-${session.status.toLowerCase()}`}>{statusLabel[session.status] ?? session.status}</span></div><p>{session.classCode}{session.topic ? ` · ${session.topic}` : ''}</p><div className="tp-agenda-meta">{session.locationType === 'ONLINE' ? <Video size={14} /> : <MapPin size={14} />}<span>{session.locationType === 'ONLINE' ? 'Học trực tuyến' : session.roomLocation || 'Địa điểm theo lớp'}</span>{session.enrolledStudentsCount > 0 && <><span aria-hidden="true">·</span><span>{session.enrolledStudentsCount} học viên</span></>}</div>
            {session.status === 'CANCELLED' && session.cancelledReason && <p className="tp-session-note">Lý do hủy: {session.cancelledReason}</p>}
          </div>
          <div className="tp-agenda-actions">{safeHttpUrl(session.meetingUrl) && session.status === 'SCHEDULED' && <a className="ds-btn ds-btn-outline ds-btn-sm" href={safeHttpUrl(session.meetingUrl)!} target="_blank" rel="noreferrer">Vào phòng học</a>}<Link className="ds-btn ds-btn-ghost ds-btn-sm" to={`/management/teacher/classes/${session.classId}`}>Xem lớp</Link></div>
        </article>)}</div>}
      </section>
    </div>
  );
};

function DayRow({ date, sessions, selected, onSelect }: { date: string; sessions: CalendarSessionItem[]; selected: boolean; onSelect: (date: string) => void }) {
  return <button type="button" className={`tp-calendar-day-row${selected ? ' is-selected' : ''}`} aria-pressed={selected} onClick={() => onSelect(date)}><span className="tp-calendar-day-row-date">{dateLabel(date, { weekday: 'short', day: 'numeric', month: 'short' })}</span><span className="tp-calendar-day-row-items">{sessions.length ? sessions.map((session) => <span key={session.id}><Clock3 size={13} /> {session.startTime} · {session.className}</span>) : <span className="is-empty">Không có buổi học</span>}</span><span className="tp-calendar-day-row-count">{sessions.length || '—'}</span></button>;
}

export default TeacherCalendarPage;
