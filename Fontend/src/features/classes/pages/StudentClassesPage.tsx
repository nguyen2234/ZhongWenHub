import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  ClipboardList,
  BookOpen,
  Loader2,
  AlertCircle,
  RefreshCw,
  Calendar,
  ExternalLink,
  Award,
  GraduationCap,
} from 'lucide-react';
import { teacherPortalService } from '../../../management/teacher/services/teacher-portal.service';
import type { StudentEnrolledClassDTO } from '../../../management/teacher/types/class.types';
import { studentHomeworkService } from '../../homework/services/student-homework.service';
import type { StudentHomeworkSummaryDTO } from '../../homework/types/student-homework.types';
import { useAuthContext } from '../../auth/context/AuthContext';
import '../student-classes-page.css';

interface StudentCalendarItem {
  id: string;
  classId: string;
  className: string;
  classCode: string;
  sessionDate: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  status: string;
  locationType: string;
  meetingUrl?: string | null;
  roomLocation?: string | null;
  topic?: string | null;
  lessonPlanId?: string | null;
  lessonPlanTitle?: string | null;
}

export const StudentClassesPage: React.FC = () => {
  const navigate = useNavigate();
  const { isLoading: authLoading, isAuthenticated } = useAuthContext();
  const [classes, setClasses] = useState<StudentEnrolledClassDTO[]>([]);
  const [calendarItems, setCalendarItems] = useState<StudentCalendarItem[]>([]);
  const [assignments, setAssignments] = useState<StudentHomeworkSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const today = new Date();
      const from = today.toISOString().slice(0, 10);
      const nextMonth = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const [classesData, calData, hwData] = await Promise.all([
        teacherPortalService.getMyEnrolledClasses(),
        teacherPortalService.getStudentCalendar(from, nextMonth).catch(() => []),
        studentHomeworkService.getMyAssignments().catch(() => []),
      ]);
      setClasses(classesData);
      setCalendarItems(calData);
      setAssignments(hwData);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải danh sách lớp học của bạn. Vui lòng thử lại.');
      setClasses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    void loadClasses();
  }, [authLoading, isAuthenticated, loadClasses]);

  const calendarByClass = useMemo(() => {
    const map = new Map<string, StudentCalendarItem[]>();
    for (const item of calendarItems) {
      const list = map.get(item.classId) || [];
      list.push(item);
      map.set(item.classId, list);
    }
    return map;
  }, [calendarItems]);

  const assignmentsByClass = useMemo(() => {
    const map = new Map<string, StudentHomeworkSummaryDTO[]>();
    for (const hw of assignments) {
      const list = map.get(hw.classId) || [];
      list.push(hw);
      map.set(hw.classId, list);
    }
    return map;
  }, [assignments]);

  return (
    <div className="student-classes-page" style={{ maxWidth: '1280px', margin: '0 auto', padding: '24px 24px 48px 24px' }}>
      {/* Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #4338ca 0%, #3730a3 100%)',
          borderRadius: '20px',
          padding: '28px 32px',
          color: '#ffffff',
          marginBottom: '28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
        }}
      >
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(255,255,255,0.15)', padding: '4px 12px', borderRadius: '9999px', fontSize: '11px', fontWeight: 700, marginBottom: '8px' }}>
            <Users size={14} />
            <span>KHÔNG GIAN LỚP HỌC HỌC VIÊN</span>
          </div>
          <h1 style={{ margin: '0 0 8px 0', fontSize: '26px', fontWeight: 800 }}>
            Lớp Học Của Tôi
          </h1>
          <p style={{ margin: 0, fontSize: '13px', opacity: 0.9, maxWidth: '640px', lineHeight: 1.5 }}>
            Theo dõi lịch học trực tiếp với giảng viên, thông báo lớp học và các bài tập được giao theo từng môn.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ backgroundColor: 'rgba(255,255,255,0.12)', backdropFilter: 'blur(8px)', padding: '12px 20px', borderRadius: '14px', textAlign: 'center' }}>
            <div style={{ fontSize: '22px', fontWeight: 800 }}>{classes.length} Lớp</div>
            <div style={{ fontSize: '11px', opacity: 0.8 }}>Đang theo học</div>
          </div>
        </div>
      </div>

      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '48px 0' }}>
          <Loader2 size={28} className="animate-spin" style={{ color: '#4338ca' }} />
        </div>
      )}

      {!loading && error && (
        <div style={{ padding: '16px 20px', borderRadius: '14px', backgroundColor: '#FFF0F1', border: '1px solid #fed7da', color: '#c92a2a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadClasses()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #fca5a5', backgroundColor: '#ffffff', color: '#b91c1c', fontWeight: 600, fontSize: '12px', cursor: 'pointer' }}
          >
            <RefreshCw size={14} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {!loading && !error && classes.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px 24px', borderRadius: '20px', backgroundColor: '#ffffff', border: '1.5px solid #e2e8f0' }}>
          <Users size={36} style={{ color: '#94a3b8', margin: '0 auto 12px auto' }} />
          <h3 style={{ margin: '0 0 6px 0', fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>Bạn chưa tham gia lớp học nào</h3>
          <p style={{ margin: '0 0 18px 0', fontSize: '13px', color: '#64748b' }}>
            Đăng ký gói học cùng giáo viên để tham gia lớp học trực tiếp, nhận bài giảng và làm bài tập được giao.
          </p>
          <button
            type="button"
            onClick={() => navigate('/packages')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 20px',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#4338ca',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <GraduationCap size={16} />
            <span>Đăng ký lớp học ngay</span>
          </button>
        </div>
      )}

      {/* Classes List */}
      {!loading && !error && classes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {classes.map((cls) => (
            <div
              key={cls.id}
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                border: '1.5px solid #e2e8f0',
                padding: '24px 28px',
                display: 'flex',
                flexDirection: 'column',
                gap: '18px',
                boxShadow: '0 4px 6px -1px rgba(0,0,0,0.03)',
              }}
            >
              {/* Top row */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, padding: '3px 8px', borderRadius: '6px', backgroundColor: '#eef2ff', color: '#4338ca' }}>
                      {cls.hskLevelName || cls.hskLevelId}
                    </span>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
                      Mã lớp: {cls.code}
                    </span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>
                    {cls.name}
                  </h3>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: cls.status === 'ACTIVE' ? '#16a34a' : '#475569', backgroundColor: cls.status === 'ACTIVE' ? '#dcfce7' : '#f1f5f9', padding: '6px 12px', borderRadius: '10px' }}>
                    {cls.status}
                  </span>
                </div>
              </div>

              {/* Teacher and schedule details */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', backgroundColor: '#f8fafc', padding: '16px 20px', borderRadius: '14px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>Giảng viên phụ trách:</div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>{cls.teacherName}</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>{cls.teacherEmail}</div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>Lịch học cố định:</div>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>{cls.schedulesSummary || 'Chưa cập nhật lịch'}</div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>{cls.roomLocation || cls.meetingUrl || cls.locationType}</div>
                </div>
              </div>

              {/* Upcoming Sessions + Attached Lesson */}
              {(() => {
                const classSessions = (calendarByClass.get(cls.id) || []).slice(0, 3);
                const classHw = assignmentsByClass.get(cls.id) || [];
                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
                    <div style={{ padding: '14px 16px', borderRadius: '14px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: '#1e293b', marginBottom: '10px' }}>
                        <Calendar size={15} color="#4338ca" />
                        <span>Lịch học sắp tới ({classSessions.length})</span>
                      </div>
                      {classSessions.length === 0 ? (
                        <div style={{ fontSize: '12px', color: '#64748b' }}>Chưa có buổi học mới trong 30 ngày tới.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {classSessions.map((s) => (
                            <div key={s.id} style={{ padding: '8px 10px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '12px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#0f172a' }}>
                                <span>{s.sessionDate} · {s.startTime}–{s.endTime}</span>
                                <span style={{ color: s.status === 'CANCELLED' ? '#dc2626' : '#059669' }}>{s.status}</span>
                              </div>
                              {s.topic && <div style={{ color: '#334155', marginTop: '2px' }}>Chủ đề: {s.topic}</div>}
                              {s.lessonPlanTitle && (
                                <div style={{ color: '#4338ca', fontWeight: 600, marginTop: '2px' }}>
                                  Bài giảng đính kèm: {s.lessonPlanTitle}
                                </div>
                              )}
                              {s.meetingUrl && (
                                <a
                                  href={s.meetingUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '4px', color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}
                                >
                                  <span>Vào phòng học</span>
                                  <ExternalLink size={11} />
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ padding: '14px 16px', borderRadius: '14px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: '#1e293b', marginBottom: '10px' }}>
                        <ClipboardList size={15} color="#059669" />
                        <span>Bài tập của lớp ({classHw.length})</span>
                      </div>
                      {classHw.length === 0 ? (
                        <div style={{ fontSize: '12px', color: '#64748b' }}>Chưa có bài tập nào được giao cho lớp này.</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {classHw.slice(0, 4).map((hw) => (
                            <div key={hw.assignmentId} style={{ padding: '8px 10px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hw.title}</div>
                                <div style={{ color: '#64748b', marginTop: '2px' }}>
                                  Lượt: {hw.attemptsUsed}/{hw.maxAttempts}
                                  {typeof hw.bestScore === 'number' && (
                                    <span style={{ marginLeft: '8px', color: '#059669', fontWeight: 700 }}>
                                      <Award size={11} style={{ display: 'inline', verticalAlign: 'middle' }} /> Điểm: {hw.bestScore}/{hw.totalPoints}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => navigate(`/homework/${hw.assignmentId}`)}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '8px',
                                  border: 'none',
                                  backgroundColor: hw.canStartAttempt ? '#4338ca' : '#e2e8f0',
                                  color: hw.canStartAttempt ? '#ffffff' : '#334155',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                }}
                              >
                                {hw.canStartAttempt ? 'Làm bài' : 'Xem chi tiết'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Actions */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', borderTop: '1px solid #f1f5f9', paddingTop: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => navigate('/homework')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <ClipboardList size={14} />
                  <span>Bài tập được giao</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/learning-path')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 16px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#4338ca',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <BookOpen size={14} />
                  <span>Vào học lộ trình</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default StudentClassesPage;
