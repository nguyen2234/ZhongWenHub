import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, ExternalLink, GraduationCap, MapPin, RefreshCw, Search, UsersRound, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import { teacherPortalService } from '../../../management/teacher/services/teacher-portal.service';
import type { StudentEnrolledClassDTO } from '../../../management/teacher/types/class.types';
import { studentHomeworkService } from '../../homework/services/student-homework.service';
import type { StudentHomeworkSummaryDTO } from '../../homework/types/student-homework.types';
import { useAuthContext } from '../../auth/context/AuthContext';
import { formatClassDate, getClassStatus, getEnrolledClassSearchText, getHcmDateKey, getHskLabel, getNextClassSession, groupSessionsByClass, resolveSafeMeetingUrl, shiftDateKey, sortClassSessions, type StudentCalendarSession } from '../classroom.utils';
import '../student-classes-page.css';

type ClassFilter = 'current' | 'completed';

export const StudentClassesPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { isLoading: authLoading, isAuthenticated } = useAuthContext();
  const [classes, setClasses] = useState<StudentEnrolledClassDTO[]>([]);
  const [sessions, setSessions] = useState<StudentCalendarSession[]>([]);
  const [assignments, setAssignments] = useState<StudentHomeworkSummaryDTO[]>([]);
  const [homeworkError, setHomeworkError] = useState<string | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ClassFilter>('current');
  const [search, setSearch] = useState('');
  const requestId = useRef(0);

  const loadData = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError(null);
    setHomeworkError(null);
    setCalendarError(null);
    const today = getHcmDateKey();
    const rangeEnd = shiftDateKey(today, 45);
    const [classResult, calendarResult, homeworkResult] = await Promise.allSettled([
      teacherPortalService.getMyEnrolledClasses(),
      teacherPortalService.getStudentCalendar(today, rangeEnd),
      studentHomeworkService.getMyAssignments(),
    ]);
    if (currentRequest !== requestId.current) return;
    if (classResult.status === 'rejected') {
      setClasses([]);
      setSessions([]);
      setAssignments([]);
      setError(classResult.reason instanceof Error ? classResult.reason.message : 'Không tải được danh sách lớp học.');
    } else {
      setClasses(classResult.value);
      setSessions(calendarResult.status === 'fulfilled' ? calendarResult.value as StudentCalendarSession[] : []);
      setAssignments(homeworkResult.status === 'fulfilled' ? homeworkResult.value : []);
      if (calendarResult.status === 'rejected') setCalendarError('Lịch buổi học chưa tải được. Hãy thử làm mới để xem lịch mới nhất.');
      if (homeworkResult.status === 'rejected') setHomeworkError('Chưa tải được danh sách bài tập lớp.');
    }
    setLoading(false);
  }, []);

  const retryCalendar = useCallback(async () => {
    setCalendarError(null);
    try {
      const today = getHcmDateKey();
      const items = await teacherPortalService.getStudentCalendar(today, shiftDateKey(today, 45));
      setSessions(items as StudentCalendarSession[]);
    } catch {
      setCalendarError('Lịch buổi học chưa tải được. Hãy thử lại để xem lịch mới nhất.');
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) return;
    const timer = setTimeout(() => { void loadData(); }, 0);
    return () => { clearTimeout(timer); requestId.current += 1; };
  }, [authLoading, isAuthenticated, loadData]);

  const authError = !authLoading && !isAuthenticated ? 'Phiên đăng nhập không còn hiệu lực. Hãy đăng nhập lại để xem các lớp của bạn.' : null;
  const pageError = authError ?? error;
  const pageLoading = authLoading || (isAuthenticated && loading);
  const sessionsByClass = useMemo(() => groupSessionsByClass(sessions), [sessions]);
  const assignmentsByClass = useMemo(() => {
    const map = new Map<string, StudentHomeworkSummaryDTO[]>();
    assignments.forEach((item) => map.set(item.classId, [...(map.get(item.classId) ?? []), item]));
    return map;
  }, [assignments]);
  const nextSession = useMemo(() => getNextClassSession(sessions), [sessions]);
  const visibleClasses = useMemo(() => classes.filter((item) => {
    const completed = item.status?.toUpperCase() === 'COMPLETED';
    const matchesFilter = filter === 'completed' ? completed : !completed;
    return matchesFilter && (!search.trim() || getEnrolledClassSearchText(item).includes(search.trim().toLocaleLowerCase('vi')));
  }), [classes, filter, search]);
  const completedCount = classes.filter((item) => item.status?.toUpperCase() === 'COMPLETED').length;
  const activeCount = classes.length - completedCount;
  const nextMeeting = nextSession ? resolveSafeMeetingUrl(nextSession.meetingUrl) : null;

  return <div className={`student-classes-page${embedded ? ' student-classes-embedded' : ''}`}>
    {!embedded && <header className="classroom-heading">
      <div>
        <p className="classroom-eyebrow">HỌC CÙNG GIÁO VIÊN</p>
        <h1>Lớp học của tôi</h1>
        <p>Theo dõi lịch học và những việc lớp đang chờ bạn.</p>
      </div>
      {!pageLoading && !pageError && <div className="classroom-count"><strong>{activeCount}</strong><span>lớp đang ghi danh</span></div>}
    </header>}

    {!pageLoading && !pageError && nextSession && <section className="classroom-next-session" aria-label="Buổi học sắp tới">
      <div className="classroom-next-icon"><CalendarDays size={20} /></div>
      <div className="classroom-next-copy">
        <span>BUỔI HỌC SẮP TỚI</span>
        <h2>{nextSession.className}</h2>
        <p><strong>{formatClassDate(nextSession.sessionDate, { weekday: 'long', day: 'numeric', month: 'long' })}</strong><span>·</span>{nextSession.startTime}–{nextSession.endTime}{nextSession.topic && <><span>·</span>{nextSession.topic}</>}</p>
      </div>
      <div className="classroom-next-actions">
        {nextMeeting && <a className="classroom-button classroom-button-primary" href={nextMeeting} target="_blank" rel="noopener noreferrer"><Video size={16} /> Vào lớp học <ExternalLink size={13} /></a>}
        <Link className="classroom-text-link" to={`/classes/${encodeURIComponent(nextSession.classId)}`}>Chi tiết lớp <ArrowRight size={15} /></Link>
      </div>
    </section>}
    {!pageLoading && !pageError && calendarError && <div className="classroom-data-note" role="alert"><span>{calendarError}</span><button type="button" className="classroom-text-link" onClick={() => void retryCalendar()}><RefreshCw size={14} /> Thử lại lịch</button></div>}

    <div className="classroom-list-toolbar">
      <div className="classroom-tabs" role="tablist" aria-label="Lọc lớp học">
        <button role="tab" aria-selected={filter === 'current'} type="button" onClick={() => setFilter('current')}>Còn hiệu lực <span>{activeCount}</span></button>
        <button role="tab" aria-selected={filter === 'completed'} type="button" onClick={() => setFilter('completed')}>Đã kết thúc <span>{completedCount}</span></button>
      </div>
      <label className="classroom-search"><Search size={17} aria-hidden="true" /><span className="classroom-sr-only">Tìm lớp học</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên lớp, mã lớp, giáo viên" /></label>
    </div>

    {pageLoading ? <div className="classroom-loading" aria-busy="true" role="status"><span className="classroom-spinner" /><span>Đang tải lớp học và lịch buổi học…</span></div>
      : pageError ? <section className="classroom-state classroom-state-error" role="alert"><h2>{authError ? 'Cần đăng nhập lại' : 'Không tải được lớp học'}</h2><p>{pageError}</p>{!authError && <button type="button" className="classroom-button classroom-button-primary" onClick={() => void loadData()}><RefreshCw size={15} /> Thử lại</button>}</section>
      : visibleClasses.length === 0 ? <section className="classroom-state"><UsersRound size={28} /><h2>{classes.length === 0 ? 'Chưa có lớp đang ghi danh' : search ? 'Không tìm thấy lớp phù hợp' : filter === 'completed' ? 'Chưa có lớp đã kết thúc' : 'Không có lớp còn hiệu lực'}</h2><p>{classes.length === 0 ? 'Lớp học được giáo viên ghi danh cho bạn sẽ hiển thị tại đây.' : 'Thay đổi từ khóa hoặc bộ lọc để xem các lớp khác.'}</p>{search && <button className="classroom-button" type="button" onClick={() => setSearch('')}>Xóa tìm kiếm</button>}</section>
      : <section className="classroom-card-list" aria-label="Danh sách lớp học">
        {visibleClasses.map((item) => {
          const status = getClassStatus(item.status);
          const classSessions = sortClassSessions(sessionsByClass.get(item.id) ?? []);
          const upcoming = getNextClassSession(classSessions);
          const classHomework = assignmentsByClass.get(item.id) ?? [];
          const joinUrl = upcoming ? resolveSafeMeetingUrl(upcoming.meetingUrl) : null;
          const hsk = getHskLabel(item.hskLevelId);
          return <article className="classroom-class-card" key={item.id}>
            <div className="classroom-class-main">
              <div className="classroom-class-meta"><span className={`classroom-status classroom-status-${status.tone}`}>{status.label}</span>{hsk && <span className="classroom-hsk">{hsk}</span>}<span className="classroom-code">{item.code}</span></div>
              <h2><Link to={`/classes/${encodeURIComponent(item.id)}`}>{item.name}</Link></h2>
              <div className="classroom-class-facts">
                <span><GraduationCap size={15} />{item.teacherName || 'Chưa cập nhật giáo viên'}</span>
                <span><CalendarDays size={15} />Bắt đầu {formatClassDate(item.startDate)}</span>
                <span><MapPin size={15} />{item.locationType === 'ONLINE' ? 'Trực tuyến' : item.locationType === 'OFFLINE' ? 'Tại lớp' : item.locationType === 'HYBRID' ? 'Kết hợp' : 'Chưa cập nhật hình thức'}</span>
              </div>
            </div>
            <div className="classroom-class-side">
              {upcoming ? <div className="classroom-class-session"><span>BUỔI TIẾP THEO</span><strong>{formatClassDate(upcoming.sessionDate, { weekday: 'short', day: 'numeric', month: 'short' })} · {upcoming.startTime}</strong><small>{upcoming.endTime}{upcoming.roomLocation ? ` · ${upcoming.roomLocation}` : ''}</small></div> : <div className="classroom-class-session classroom-class-session-empty"><span>LỊCH HỌC</span><strong>{classSessions.length ? 'Không có buổi sắp tới' : 'Chưa có lịch buổi học mới'}</strong></div>}
              <div className="classroom-class-links">
                <Link to={`/classes/${encodeURIComponent(item.id)}`} className="classroom-text-link">Mở lớp <ArrowRight size={15} /></Link>
                {joinUrl && <a className="classroom-text-link" href={joinUrl} target="_blank" rel="noopener noreferrer">Vào học <ExternalLink size={13} /></a>}
                <Link to={`/homework`} className="classroom-homework-link"><BookOpen size={14} />{classHomework.length} bài tập</Link>
              </div>
            </div>
          </article>;
        })}
      </section>}
    {!pageLoading && !pageError && homeworkError && <p className="classroom-data-note" role="status">{homeworkError} <Link to="/homework">Mở Homework</Link></p>}
  </div>;
};
