import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  BookOpen,
  Users,
  AlertCircle,
  RefreshCw,
  Edit3,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../shared/components';
import { teacherPortalService } from '../services';
import {
  teacherCalendarService,
  type CalendarSessionItem,
  type CreateCalendarSessionPayload,
} from '../services/teacher-calendar.service';
import type { ClassSummaryDTO } from '../types';

type ViewMode = 'month' | 'week' | 'day';

const WEEKDAY_HEADERS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];
const DAY_KEYS = [
  { key: 'MONDAY', label: 'T2' },
  { key: 'TUESDAY', label: 'T3' },
  { key: 'WEDNESDAY', label: 'T4' },
  { key: 'THURSDAY', label: 'T5' },
  { key: 'FRIDAY', label: 'T6' },
  { key: 'SATURDAY', label: 'T7' },
  { key: 'SUNDAY', label: 'CN' },
];

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

export const TeacherCalendarPage: React.FC = () => {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [classes, setClasses] = useState<ClassSummaryDTO[]>([]);
  const [sessions, setSessions] = useState<CalendarSessionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<CalendarSessionItem | null>(null);
  const [formClassId, setFormClassId] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(todayKey);
  const [formStartTime, setFormStartTime] = useState<string>('19:00');
  const [formEndTime, setFormEndTime] = useState<string>('20:30');
  const [formTopic, setFormTopic] = useState<string>('');
  const [formNotes, setFormNotes] = useState<string>('');
  const [formLocationType, setFormLocationType] = useState<string>('ONLINE');
  const [formMeetingUrl, setFormMeetingUrl] = useState<string>('');
  const [formRoomLocation, setFormRoomLocation] = useState<string>('');
  const [formRepeatDays, setFormRepeatDays] = useState<string[]>([]);
  const [formRepeatUntil, setFormRepeatUntil] = useState<string>('');
  const [applyToFuture, setApplyToFuture] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const dateRange = useMemo(() => {
    if (viewMode === 'month') {
      const start = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
      const end = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 0);
      return { from: toDateKey(start), to: toDateKey(end) };
    }
    if (viewMode === 'week') {
      const mon = getMondayOfWeek(cursorDate);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      return { from: toDateKey(mon), to: toDateKey(sun) };
    }
    return { from: selectedDateKey, to: selectedDateKey };
  }, [viewMode, cursorDate, selectedDateKey]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [calRes, clsRes] = await Promise.all([
        teacherCalendarService.getTeacherCalendar({
          from: dateRange.from,
          to: dateRange.to,
          classId: classFilter,
          status: statusFilter,
        }),
        teacherPortalService.getClasses(
          { search: '', hskLevelId: 'ALL', status: 'ALL', locationType: 'ALL' },
          { page: 1, pageSize: 100 }
        ),
      ]);
      setSessions(calRes);
      setClasses(clsRes.items);
      if (!formClassId && clsRes.items.length > 0) {
        setFormClassId(clsRes.items[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Không thể tải lịch giảng dạy.');
    } finally {
      setLoading(false);
    }
  }, [dateRange, classFilter, statusFilter, formClassId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Build month grid cells (Monday-first, exact days in month with leading/trailing padding)
  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstWeekday = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1; // 0=Mon..6=Sun

    const cells: Array<{ dateKey: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ dateKey: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateKey: toDateKey(new Date(year, month, d)),
        dayNum: d,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateKey: null, dayNum: null });
    }
    return cells;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      return { dateKey: toDateKey(d), label: `${WEEKDAY_HEADERS[i]} (${d.getDate()}/${d.getMonth() + 1})` };
    });
  }, [cursorDate]);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, CalendarSessionItem[]>();
    for (const s of sessions) {
      const arr = map.get(s.sessionDate) ?? [];
      arr.push(s);
      map.set(s.sessionDate, arr);
    }
    return map;
  }, [sessions]);

  const selectedDaySessions = useMemo(
    () => sessionsByDate.get(selectedDateKey) ?? [],
    [sessionsByDate, selectedDateKey]
  );

  const handlePrev = () => {
    if (viewMode === 'month') {
      setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() - 1, 1));
    } else if (viewMode === 'week') {
      const d = new Date(cursorDate);
      d.setDate(d.getDate() - 7);
      setCursorDate(d);
    } else {
      const d = new Date(selectedDateKey);
      d.setDate(d.getDate() - 1);
      setSelectedDateKey(toDateKey(d));
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      setCursorDate(new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 1));
    } else if (viewMode === 'week') {
      const d = new Date(cursorDate);
      d.setDate(d.getDate() + 7);
      setCursorDate(d);
    } else {
      const d = new Date(selectedDateKey);
      d.setDate(d.getDate() + 1);
      setSelectedDateKey(toDateKey(d));
    }
  };

  const handleToday = () => {
    setCursorDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
    setSelectedDateKey(todayKey);
  };

  const openCreateModal = (dateKey?: string) => {
    setEditingSession(null);
    setFormClassId(classes[0]?.id ?? '');
    setFormDate(dateKey || selectedDateKey || todayKey);
    setFormStartTime('19:00');
    setFormEndTime('20:30');
    setFormTopic('');
    setFormNotes('');
    setFormLocationType('ONLINE');
    setFormMeetingUrl('');
    setFormRoomLocation('');
    setFormRepeatDays([]);
    setFormRepeatUntil('');
    setApplyToFuture(false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (s: CalendarSessionItem) => {
    setEditingSession(s);
    setFormClassId(s.classId);
    setFormDate(s.sessionDate);
    setFormStartTime(s.startTime);
    setFormEndTime(s.endTime);
    setFormTopic(s.topic ?? '');
    setFormNotes(s.notes ?? '');
    setFormLocationType(s.locationType || 'ONLINE');
    setFormMeetingUrl(s.meetingUrl ?? '');
    setFormRoomLocation(s.roomLocation ?? '');
    setFormRepeatDays([]);
    setFormRepeatUntil('');
    setApplyToFuture(false);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClassId) {
      setFormError('Vui lòng chọn lớp học.');
      return;
    }
    if (formStartTime >= formEndTime) {
      setFormError('Giờ bắt đầu phải nhỏ hơn giờ kết thúc.');
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);
      if (editingSession && !editingSession.isRecurringTemplate) {
        await teacherCalendarService.updateSession(editingSession.id, {
          sessionDate: formDate,
          startTime: formStartTime,
          endTime: formEndTime,
          locationType: formLocationType,
          meetingUrl: formMeetingUrl || undefined,
          roomLocation: formRoomLocation || undefined,
          topic: formTopic || undefined,
          notes: formNotes || undefined,
          lessonPlanId: editingSession.lessonPlanId ?? undefined,
          applyToFutureInSeries: applyToFuture,
        });
      } else {
        const payload: CreateCalendarSessionPayload = {
          classId: formClassId,
          sessionDate: formDate,
          startTime: formStartTime,
          endTime: formEndTime,
          locationType: formLocationType,
          meetingUrl: formMeetingUrl || undefined,
          roomLocation: formRoomLocation || undefined,
          topic: formTopic || undefined,
          notes: formNotes || undefined,
          repeatDaysOfWeek: formRepeatDays.length > 0 ? formRepeatDays : undefined,
          repeatUntilDate: formRepeatUntil || undefined,
          sourceTemplateId: editingSession?.isRecurringTemplate ? editingSession.id : undefined,
          originalSessionDate: editingSession?.isRecurringTemplate ? editingSession.sessionDate : undefined,
        };
        await teacherCalendarService.createSession(payload);
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      setFormError(err?.message || 'Không thể lưu lịch tiết học.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (s: CalendarSessionItem, status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED') => {
    if (s.isRecurringTemplate) return;
    let reason: string | undefined;
    if (status === 'CANCELLED') {
      reason = window.prompt('Nhập lý do hủy tiết học (tùy chọn):') ?? undefined;
    }
    try {
      await teacherCalendarService.updateSessionStatus(s.id, status, reason);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Không thể cập nhật trạng thái tiết học.');
    }
  };

  const monthTitle = `Tháng ${cursorDate.getMonth() + 1} / ${cursorDate.getFullYear()}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Lịch giảng dạy"
        subtitle="Quản lý tiết học theo tháng, tuần, ngày (múi giờ Asia/Ho_Chi_Minh), kiểm tra trùng lịch và điểm danh."
        actions={
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={loadData} className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
              <RefreshCw size={14} /> Làm mới
            </button>
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="ds-btn ds-btn-primary ds-btn-sm"
              style={{ gap: '6px' }}
              disabled={classes.length === 0}
            >
              <Plus size={15} /> Tạo tiết học
            </button>
          </div>
        }
      />

      {/* Calendar Controls */}
    <div className="teacher-calendar-page"
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-3) var(--space-4)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button type="button" onClick={handlePrev} className="ds-btn ds-btn-outline ds-btn-sm" aria-label="Trước">
            <ChevronLeft size={16} />
          </button>
          <button type="button" onClick={handleToday} className="ds-btn ds-btn-outline ds-btn-sm">
            Hôm nay
          </button>
          <button type="button" onClick={handleNext} className="ds-btn ds-btn-outline ds-btn-sm" aria-label="Sau">
            <ChevronRight size={16} />
          </button>
          <span style={{ fontWeight: 700, fontSize: 'var(--text-base)', marginLeft: '6px' }}>
            {viewMode === 'day' ? selectedDateKey : monthTitle}
          </span>
          <select
            aria-label="Chọn năm"
            className="ds-input ds-input-sm"
            value={cursorDate.getFullYear()}
            onChange={(e) => setCursorDate(new Date(Number(e.target.value), cursorDate.getMonth(), 1))}
          >
            {[today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <select
            aria-label="Lọc lớp học"
            className="ds-input ds-input-sm"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="ALL">Tất cả lớp</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc trạng thái"
            className="ds-input ds-input-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="SCHEDULED">Dự kiến</option>
            <option value="COMPLETED">Hoàn thành</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>

          <div style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            {(['month', 'week', 'day'] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={viewMode === mode ? 'ds-btn ds-btn-primary ds-btn-sm' : 'ds-btn ds-btn-ghost ds-btn-sm'}
                style={{ borderRadius: 0 }}
              >
                {mode === 'month' ? 'Tháng' : mode === 'week' ? 'Tuần' : 'Ngày'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 'var(--radius-md)', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {/* Main Split: Calendar View + Selected Day Detail */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.2fr) minmax(300px, 1fr)', gap: 'var(--space-4)', alignItems: 'start' }}>
        <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 'var(--space-10)', textAlign: 'center', color: 'var(--muted)' }}>Đang tải lịch...</div>
          ) : viewMode === 'month' ? (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle, #f8fafc)' }}>
                {WEEKDAY_HEADERS.map((h) => (
                  <div key={h} style={{ padding: '10px 8px', textAlign: 'center', fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--muted)' }}>
                    {h}
                  </div>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
                {monthCells.map((cell, idx) => {
                  if (!cell.dateKey) {
                    return <div key={`empty-${idx}`} style={{ minHeight: '96px', borderRight: '1px solid var(--border)', borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle, #f8fafc)' }} />;
                  }
                  const daySessions = sessionsByDate.get(cell.dateKey) ?? [];
                  const isToday = cell.dateKey === todayKey;
                  const isSelected = cell.dateKey === selectedDateKey;
                  return (
                    <div
                      key={cell.dateKey}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedDateKey(cell.dateKey!)}
                      onKeyDown={(e) => e.key === 'Enter' && setSelectedDateKey(cell.dateKey!)}
                      style={{
                        minHeight: '96px',
                        padding: '6px',
                        borderRight: '1px solid var(--border)',
                        borderBottom: '1px solid var(--border)',
                        backgroundColor: isSelected ? 'rgba(37, 99, 235, 0.05)' : 'var(--surface)',
                        outline: isSelected ? '2px solid #2563eb' : undefined,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span
                          style={{
                            fontSize: 'var(--text-xs)',
                            fontWeight: 700,
                            width: '24px',
                            height: '24px',
                            borderRadius: '999px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: isToday ? '#2563eb' : 'transparent',
                            color: isToday ? '#ffffff' : 'var(--text)',
                          }}
                        >
                          {cell.dayNum}
                        </span>
                        {daySessions.length > 0 && (
                          <span style={{ fontSize: '10px', color: 'var(--muted)' }}>{daySessions.length} tiết</span>
                        )}
                      </div>
                      {daySessions.slice(0, 2).map((s) => (
                        <div
                          key={`${s.id}-${s.sessionDate}`}
                          style={{
                            fontSize: '11px',
                            padding: '2px 5px',
                            borderRadius: '4px',
                            backgroundColor: s.status === 'CANCELLED' ? '#fee2e2' : s.status === 'COMPLETED' ? '#dcfce7' : '#dbeafe',
                            color: s.status === 'CANCELLED' ? '#991b1b' : s.status === 'COMPLETED' ? '#166534' : '#1e40af',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                          title={`${s.startTime} ${s.className}`}
                        >
                          {s.startTime} {s.className}
                        </div>
                      ))}
                      {daySessions.length > 2 && (
                        <div style={{ fontSize: '10px', fontWeight: 600, color: '#2563eb' }}>
                          +{daySessions.length - 2} tiết khác
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === 'week' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
              {weekDays.map((wd) => {
                const daySessions = sessionsByDate.get(wd.dateKey) ?? [];
                return (
                  <div
                    key={wd.dateKey}
                    onClick={() => setSelectedDateKey(wd.dateKey)}
                    style={{
                      minHeight: '260px',
                      padding: '8px',
                      borderRight: '1px solid var(--border)',
                      cursor: 'pointer',
                      backgroundColor: wd.dateKey === selectedDateKey ? 'rgba(37,99,235,0.04)' : 'var(--surface)',
                    }}
                  >
                    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, marginBottom: '8px', color: wd.dateKey === todayKey ? '#2563eb' : 'var(--text)' }}>
                      {wd.label}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {daySessions.map((s) => (
                        <div key={`${s.id}-${s.sessionDate}`} style={{ padding: '6px', borderRadius: '6px', border: '1px solid var(--border)', fontSize: '11px' }}>
                          <div style={{ fontWeight: 700 }}>{s.startTime} - {s.endTime}</div>
                          <div>{s.className}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ padding: 'var(--space-5)' }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 'var(--text-base)' }}>Lịch ngày {selectedDateKey}</h3>
              {selectedDaySessions.length === 0 ? (
                <div style={{ color: 'var(--muted)', fontSize: 'var(--text-sm)' }}>Không có tiết học nào trong ngày này.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {selectedDaySessions.map((s) => (
                    <div key={`${s.id}-${s.sessionDate}`} style={{ padding: '12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
                      <div style={{ fontWeight: 700 }}>{s.className} ({s.startTime} - {s.endTime})</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>{s.topic || 'Chưa nhập chủ đề'}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected Day Detail Panel */}
        <aside style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CalendarIcon size={16} /> Ngày {selectedDateKey}
              </h3>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
                {selectedDaySessions.length} tiết học
              </span>
            </div>
            <button type="button" onClick={() => openCreateModal(selectedDateKey)} className="ds-btn ds-btn-outline ds-btn-sm">
              <Plus size={14} /> Thêm
            </button>
          </div>

          {selectedDaySessions.length === 0 ? (
            <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--muted)', fontSize: 'var(--text-sm)', border: '1px dashed var(--border)', borderRadius: 'var(--radius-md)' }}>
              Chưa có tiết học vào ngày này.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {selectedDaySessions.map((s) => (
                <div key={`${s.id}-${s.sessionDate}`} style={{ padding: '12px', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>{s.className}</span>
                    <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 6px', borderRadius: '4px', backgroundColor: 'var(--bg-subtle, #f1f5f9)' }}>
                      {s.status === 'COMPLETED' ? 'Hoàn thành' : s.status === 'CANCELLED' ? 'Đã hủy' : 'Dự kiến'}
                    </span>
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={12} /> {s.startTime} - {s.endTime} • {s.locationType}
                  </div>
                  {s.topic && <div style={{ fontSize: 'var(--text-xs)' }}>Chủ đề: {s.topic}</div>}
                  {s.lessonPlanTitle && (
                    <Link to={`/management/teacher/lessons?lessonId=${s.lessonPlanId}`} style={{ fontSize: 'var(--text-xs)', display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#2563eb' }}>
                      <BookOpen size={12} /> Bài giảng: {s.lessonPlanTitle}
                    </Link>
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                    <Link to={`/management/teacher/classes/${s.classId}?tab=attendance`} className="ds-btn ds-btn-outline ds-btn-sm" style={{ fontSize: '11px' }}>
                      <Users size={12} /> Điểm danh
                    </Link>
                    <button type="button" onClick={() => openEditModal(s)} className="ds-btn ds-btn-outline ds-btn-sm" style={{ fontSize: '11px' }}>
                      <Edit3 size={12} /> Sửa
                    </button>
                    {!s.isRecurringTemplate && s.status === 'SCHEDULED' && (
                      <>
                        <button type="button" onClick={() => handleStatusChange(s, 'COMPLETED')} className="ds-btn ds-btn-outline ds-btn-sm" style={{ fontSize: '11px' }}>
                          <CheckCircle2 size={12} /> Hoàn thành
                        </button>
                        <button type="button" onClick={() => handleStatusChange(s, 'CANCELLED')} className="ds-btn ds-btn-outline ds-btn-sm" style={{ fontSize: '11px', color: '#dc2626' }}>
                          <XCircle size={12} /> Hủy
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Create / Edit Session Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: '16px',
          }}
        >
          <form
            onSubmit={handleSubmit}
            style={{
              backgroundColor: 'var(--surface)',
              borderRadius: 'var(--radius-xl)',
              padding: 'var(--space-6)',
              width: '100%',
              maxWidth: '540px',
              maxHeight: '90vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: 'var(--text-lg)', fontWeight: 700 }}>
              {editingSession && !editingSession.isRecurringTemplate ? 'Chỉnh sửa tiết học' : 'Tạo tiết học mới'}
            </h3>

            {formError && (
              <div style={{ padding: '8px 12px', backgroundColor: '#fef2f2', color: '#b91c1c', borderRadius: '6px', fontSize: 'var(--text-xs)' }}>
                {formError}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Lớp học</label>
              <select
                className="ds-input ds-input-sm"
                value={formClassId}
                disabled={Boolean(editingSession && !editingSession.isRecurringTemplate)}
                onChange={(e) => setFormClassId(e.target.value)}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Ngày học</label>
                <input type="date" className="ds-input ds-input-sm" value={formDate} onChange={(e) => setFormDate(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Giờ bắt đầu</label>
                <input type="time" className="ds-input ds-input-sm" value={formStartTime} onChange={(e) => setFormStartTime(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Giờ kết thúc</label>
                <input type="time" className="ds-input ds-input-sm" value={formEndTime} onChange={(e) => setFormEndTime(e.target.value)} required />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Chủ đề tiết học</label>
              <input type="text" className="ds-input ds-input-sm" placeholder="VD: Bài 5 - Giao tiếp tại nhà hàng" value={formTopic} onChange={(e) => setFormTopic(e.target.value)} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Hình thức</label>
                <select className="ds-input ds-input-sm" value={formLocationType} onChange={(e) => setFormLocationType(e.target.value)}>
                  <option value="ONLINE">Trực tuyến (Online)</option>
                  <option value="OFFLINE">Tại lớp (Offline)</option>
                  <option value="HYBRID">Kết hợp (Hybrid)</option>
                </select>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Link học / Phòng học</label>
                <input
                  type="text"
                  className="ds-input ds-input-sm"
                  placeholder={formLocationType === 'OFFLINE' ? 'Phòng P.302' : 'https://meet...'}
                  value={formLocationType === 'OFFLINE' ? formRoomLocation : formMeetingUrl}
                  onChange={(e) => (formLocationType === 'OFFLINE' ? setFormRoomLocation(e.target.value) : setFormMeetingUrl(e.target.value))}
                />
              </div>
            </div>

            {!editingSession && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px', border: '1px solid var(--border)', borderRadius: '8px' }}>
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Lặp lại theo thứ trong tuần (tùy chọn)</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {DAY_KEYS.map((dk) => {
                    const active = formRepeatDays.includes(dk.key);
                    return (
                      <button
                        key={dk.key}
                        type="button"
                        onClick={() =>
                          setFormRepeatDays((prev) => (active ? prev.filter((x) => x !== dk.key) : [...prev, dk.key]))
                        }
                        className={active ? 'ds-btn ds-btn-primary ds-btn-sm' : 'ds-btn ds-btn-outline ds-btn-sm'}
                      >
                        {dk.label}
                      </button>
                    );
                  })}
                </div>
                {formRepeatDays.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                    <label style={{ fontSize: 'var(--text-xs)' }}>Lặp đến ngày</label>
                    <input type="date" className="ds-input ds-input-sm" value={formRepeatUntil} onChange={(e) => setFormRepeatUntil(e.target.value)} required />
                  </div>
                )}
              </div>
            )}

            {editingSession?.recurrenceGroupId && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-xs)' }}>
                <input type="checkbox" checked={applyToFuture} onChange={(e) => setApplyToFuture(e.target.checked)} />
                Áp dụng thay đổi giờ/chủ đề cho các tiết tương lai trong chuỗi lặp
              </label>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Ghi chú</label>
              <textarea className="ds-input ds-input-sm" rows={2} value={formNotes} onChange={(e) => setFormNotes(e.target.value)} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
              <button type="button" onClick={() => setIsModalOpen(false)} className="ds-btn ds-btn-outline ds-btn-sm">
                Hủy
              </button>
              <button type="submit" disabled={submitting} className="ds-btn ds-btn-primary ds-btn-sm">
                {submitting ? 'Đang lưu...' : 'Lưu tiết học'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default TeacherCalendarPage;
