import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CalendarClock, CalendarDays, CheckCircle2, Clock3, ExternalLink, GraduationCap, MapPin, RefreshCw, Video } from 'lucide-react';
import { teacherPortalService } from '../../../management/teacher/services/teacher-portal.service';
import type { StudentEnrolledClassDTO } from '../../../management/teacher/types/class.types';
import { studentHomeworkService } from '../../homework/services/student-homework.service';
import type { StudentHomeworkSummaryDTO } from '../../homework/types/student-homework.types';
import { formatClassDate, getClassStatus, getHcmDateKey, getHskLabel, resolveSafeMeetingUrl, shiftDateKey, sortClassSessions, type StudentCalendarSession } from '../classroom.utils';
import '../student-classes-page.css';

function sessionStatus(status?: string): { label: string; tone: string } {
  switch ((status ?? '').toUpperCase()) {
    case 'SCHEDULED': return { label: 'Đã lên lịch', tone: 'scheduled' };
    case 'COMPLETED': return { label: 'Đã diễn ra', tone: 'completed' };
    case 'CANCELLED': return { label: 'Đã hủy', tone: 'cancelled' };
    default: return { label: 'Chưa cập nhật', tone: 'neutral' };
  }
}

export const StudentClassDetailPage: React.FC = () => {
  const { classId = '' } = useParams<{ classId: string }>();
  const [classInfo, setClassInfo] = useState<StudentEnrolledClassDTO | null>(null);
  const [sessions, setSessions] = useState<StudentCalendarSession[]>([]);
  const [assignments, setAssignments] = useState<StudentHomeworkSummaryDTO[]>([]);
  const [homeworkError, setHomeworkError] = useState<string | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const loadClass = useCallback(async () => {
    if (!classId) { setClassInfo(null); setError('Không tìm thấy lớp học.'); setLoading(false); return; }
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError(null);
    setHomeworkError(null);
    setCalendarError(null);
    setClassInfo(null);
    setSessions([]);
    setAssignments([]);
    const today = getHcmDateKey();
    const [detailResult, calendarResult, homeworkResult] = await Promise.allSettled([
      teacherPortalService.getMyEnrolledClassById(classId),
      teacherPortalService.getStudentCalendar(shiftDateKey(today, -30), shiftDateKey(today, 60)),
      studentHomeworkService.getMyAssignments(),
    ]);
    if (currentRequest !== requestId.current) return;
    if (detailResult.status === 'rejected') {
      setError(detailResult.reason instanceof Error ? detailResult.reason.message : 'Không thể mở thông tin lớp học.');
    } else {
      setClassInfo(detailResult.value);
      setSessions(calendarResult.status === 'fulfilled' ? (calendarResult.value as StudentCalendarSession[]).filter((item) => item.classId === detailResult.value.id) : []);
      if (calendarResult.status === 'rejected') setCalendarError('Lịch buổi học chưa tải được. Hãy thử làm mới để xem lịch mới nhất.');
      if (homeworkResult.status === 'fulfilled') setAssignments(homeworkResult.value.filter((item) => item.classId === detailResult.value.id));
      else setHomeworkError('Chưa tải được danh sách bài tập của lớp.');
    }
    setLoading(false);
  }, [classId]);

  const retryCalendar = useCallback(async () => {
    setCalendarError(null);
    try {
      const today = getHcmDateKey();
      const items = await teacherPortalService.getStudentCalendar(shiftDateKey(today, -30), shiftDateKey(today, 60));
      setSessions(items.filter((item) => item.classId === classId) as StudentCalendarSession[]);
    } catch {
      setCalendarError('Lịch buổi học chưa tải được. Hãy thử lại để xem lịch mới nhất.');
    }
  }, [classId]);

  useEffect(() => {
    const timer = setTimeout(() => { void loadClass(); }, 0);
    return () => { clearTimeout(timer); requestId.current += 1; };
  }, [loadClass]);

  const orderedSessions = useMemo(() => sortClassSessions(sessions), [sessions]);
  const status = classInfo ? getClassStatus(classInfo.status) : null;
  const hsk = classInfo ? getHskLabel(classInfo.hskLevelId) : null;
  const noLongerEnrolled = /404|không tìm thấy lớp|chưa được ghi danh|không có quyền/i.test(error ?? '');

  return <div className="student-classes-page student-class-detail-page">
    <Link to="/classes?tab=mine" className="classroom-back-link"><ArrowLeft size={16} /> Lớp học của tôi</Link>
    {loading ? <div className="classroom-loading classroom-detail-loading" role="status" aria-busy="true"><span className="classroom-spinner" />Đang tải chi tiết lớp học…</div>
      : error || !classInfo ? <section className="classroom-state classroom-state-error" role="alert"><h1>{noLongerEnrolled ? 'Không thể truy cập lớp này' : 'Không tải được lớp học'}</h1><p>{noLongerEnrolled ? 'Lớp không còn trong danh sách ghi danh của bạn hoặc đã được đóng.' : error}</p><div className="classroom-state-actions"><button type="button" className="classroom-button classroom-button-primary" onClick={() => void loadClass()}><RefreshCw size={15} /> Thử lại</button><Link className="classroom-button" to="/classes?tab=mine">Quay lại danh sách</Link></div></section>
      : <>
        <header className="classroom-detail-heading">
          <div className="classroom-detail-title">
            <div className="classroom-class-meta"><span className={`classroom-status classroom-status-${status?.tone ?? 'neutral'}`}>{status?.label}</span>{hsk && <span className="classroom-hsk">{hsk}</span>}<span className="classroom-code">{classInfo.code}</span></div>
            <h1>{classInfo.name}</h1>
            <p>Thông tin lớp học và các buổi học được giáo viên lên lịch.</p>
          </div>
          <span className="classroom-enrollment-state"><CheckCircle2 size={16} /> Đang ghi danh</span>
        </header>

        <section className="classroom-detail-facts" aria-label="Thông tin lớp">
          <div><GraduationCap size={18} /><span>Giáo viên</span><strong>{classInfo.teacherName || 'Chưa cập nhật'}</strong></div>
          <div><CalendarDays size={18} /><span>Ngày khai giảng</span><strong>{formatClassDate(classInfo.startDate, { day: 'numeric', month: 'long', year: 'numeric' })}</strong></div>
          <div><MapPin size={18} /><span>Hình thức</span><strong>{classInfo.locationType === 'ONLINE' ? 'Trực tuyến' : classInfo.locationType === 'OFFLINE' ? 'Tại lớp' : classInfo.locationType === 'HYBRID' ? 'Kết hợp' : 'Chưa cập nhật'}</strong></div>
          {hsk && <div><BookOpen size={18} /><span>Cấp độ</span><strong>{hsk}</strong></div>}
        </section>

        <div className="classroom-detail-grid">
          <section className="classroom-panel classroom-schedule-panel">
            <div className="classroom-panel-heading"><div><p className="classroom-eyebrow">THỜI KHÓA BIỂU</p><h2>Lịch các buổi học</h2></div><CalendarClock size={20} /></div>
            {classInfo.schedulesSummary && classInfo.schedulesSummary !== 'Chưa xếp lịch' && <p className="classroom-weekly-schedule"><Clock3 size={15} /> Lịch cố định: {classInfo.schedulesSummary}</p>}
            {calendarError && <div className="classroom-data-note" role="alert"><span>{calendarError}</span><button type="button" className="classroom-text-link" onClick={() => void retryCalendar()}><RefreshCw size={14} /> Thử lại lịch</button></div>}
            {!calendarError && orderedSessions.length === 0 ? <div className="classroom-inline-empty"><CalendarDays size={21} /><p>Chưa có buổi học trong khoảng thời gian gần đây.</p></div> : orderedSessions.length > 0 && <ol className="classroom-session-list">
              {orderedSessions.map((session) => {
                const sessionState = sessionStatus(session.status);
                const meetingUrl = session.status.toUpperCase() === 'SCHEDULED' ? resolveSafeMeetingUrl(session.meetingUrl) : null;
                return <li className="classroom-session-item" key={session.id}>
                  <div className="classroom-session-date"><strong>{formatClassDate(session.sessionDate, { day: 'numeric' })}</strong><span>{formatClassDate(session.sessionDate, { weekday: 'short', month: 'short' })}</span></div>
                  <div className="classroom-session-content">
                    <div className="classroom-session-top"><strong>{session.topic || session.lessonPlanTitle || 'Buổi học'}</strong><span className={`classroom-session-state classroom-session-state-${sessionState.tone}`}>{sessionState.label}</span></div>
                    <p><Clock3 size={14} />{session.startTime}–{session.endTime}{session.roomLocation && <><span>·</span><MapPin size={14} />{session.roomLocation}</>}</p>
                    {session.cancelledReason && session.status.toUpperCase() === 'CANCELLED' && <small className="classroom-cancel-note">{session.cancelledReason}</small>}
                    {session.lessonPlanTitle && session.topic && <small>{session.lessonPlanTitle}</small>}
                    {meetingUrl && <a className="classroom-text-link" href={meetingUrl} target="_blank" rel="noopener noreferrer"><Video size={14} /> Vào phòng học <ExternalLink size={12} /></a>}
                  </div>
                </li>;
              })}
            </ol>}
            <p className="classroom-data-note">Lịch hiển thị theo múi giờ Việt Nam (Asia/Ho_Chi_Minh).</p>
          </section>

          <aside className="classroom-panel classroom-homework-panel">
            <div className="classroom-panel-heading"><div><p className="classroom-eyebrow">CÔNG VIỆC CỦA LỚP</p><h2>Bài tập được giao</h2></div><BookOpen size={19} /></div>
            {homeworkError ? <div className="classroom-inline-error" role="status"><p>{homeworkError}</p><Link to="/homework">Mở Homework <ArrowUpRight size={14} /></Link></div>
              : assignments.length === 0 ? <div className="classroom-inline-empty"><BookOpen size={21} /><p>Chưa có bài tập nào được ghi nhận cho lớp này.</p></div>
              : <ul className="classroom-assignment-list">{assignments.slice(0, 5).map((assignment) => <li key={assignment.assignmentId}>
                <Link to={`/homework/${encodeURIComponent(assignment.assignmentId)}`}><strong>{assignment.title}</strong><ArrowUpRight size={15} /></Link>
                <div><span>{({ NOT_STARTED: 'Cần làm', IN_PROGRESS: 'Đang làm', SUBMITTED: 'Đã nộp', GRADING: 'Chờ chấm', GRADED: 'Đã chấm', LATE: 'Nộp muộn' } as Record<string, string>)[assignment.status.toUpperCase()] ?? assignment.status}</span>{assignment.dueDate && <span>Hạn {formatClassDate(assignment.dueDate)}</span>}</div>
              </li>)}</ul>}
            <Link className="classroom-homework-all" to="/homework">Xem tất cả bài tập <ArrowRight size={15} /></Link>
          </aside>
        </div>
      </>}
  </div>;
};
