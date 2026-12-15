import React, { useState } from 'react';
import { Calendar, Clock, Video, MapPin, Globe, ExternalLink, CheckCheck } from 'lucide-react';
import type { ClassSchedule, ClassScheduleInput, ClassMemberViewDTO, TeachingClass } from '../../types/class.types';
import { DAY_OF_WEEK_LABELS } from '../../types/class.types';
import { ClassAttendanceModal } from './ClassAttendanceModal';
import { ClassScheduleEditor } from './ClassScheduleEditor';

export interface ClassScheduleTabProps {
  schedules: ClassSchedule[];
  classInfo: TeachingClass;
  canEditSchedule: boolean;
  onScheduleSaved: (schedules: ClassScheduleInput[]) => Promise<void>;
  onEditClass: () => void;
  classId?: string;
  className?: string;
  members?: ClassMemberViewDTO[];
  onAttendanceSaved?: () => void;
  onScheduleConfirmed?: () => Promise<void>;
}

export const ClassScheduleTab: React.FC<ClassScheduleTabProps> = ({
  schedules,
  classInfo,
  canEditSchedule,
  onScheduleSaved,
  onEditClass,
  classId,
  className = 'Lớp học',
  members = [],
  onAttendanceSaved,
  onScheduleConfirmed,
}) => {
  const [isAttendanceOpen, setIsAttendanceOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const confirmed = Boolean(classInfo.isScheduleConfirmed && schedules.length > 0);

  return (
    <div className="tp-card">
      <div className="tp-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        <div>
          <h3 className="tp-card-title">
            <Calendar size={18} style={{ color: 'var(--primary)' }} />
            Thời Khóa Biểu Giảng Dạy Hàng Tuần
          </h3>
          <div className="tp-card-subtitle">
            Khung giờ cố định theo tuần, múi giờ Việt Nam (Asia/Ho_Chi_Minh)
          </div>
        </div>

        {classId && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {canEditSchedule && !confirmed && !editing && <button type="button" className="ds-btn ds-btn-sm ds-btn-outline" onClick={() => setEditing(true)}>
              {schedules.length ? 'Chỉnh sửa lịch tuần' : 'Thiết lập lịch tuần'}
            </button>}
            {confirmed && <span>Đã xác nhận lịch</span>}
            {onScheduleConfirmed && schedules.length > 0 && !confirmed && !editing && (
              <button type="button" className="ds-btn ds-btn-sm ds-btn-outline" disabled={confirming || !classInfo.endDate}
                onClick={async () => { setConfirming(true); setConfirmError(null); try { await onScheduleConfirmed(); } catch (err) { setConfirmError(err instanceof Error ? err.message : 'Không thể xác nhận thời khóa biểu.'); } finally { setConfirming(false); } }}>
                {confirming ? 'Đang xác nhận…' : 'Xác nhận lịch chính thức'}
              </button>
            )}
            <button type="button" className="ds-btn ds-btn-sm ds-btn-primary" onClick={() => setIsAttendanceOpen(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <CheckCheck size={14} /><span>Điểm danh buổi học</span>
            </button>
          </div>
        )}
      </div>
      {confirmError && <div role="alert" style={{ color: 'var(--danger, #b42318)', fontSize: 'var(--text-sm)', marginBottom: '8px' }}>{confirmError}</div>}

      {!confirmed && !editing && schedules.length > 0 && !classInfo.endDate && <p>Hãy cập nhật ngày kết thúc lớp trước khi xác nhận lịch. <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={onEditClass}>Chỉnh thông tin lớp</button></p>}
      {editing && <ClassScheduleEditor schedules={schedules} classInfo={classInfo} onCancel={() => setEditing(false)} onSave={async (items) => { await onScheduleSaved(items); setEditing(false); }} />}
      {!editing && (schedules.length === 0 ? (
        <div
          style={{
            padding: 'var(--space-8)',
            textAlign: 'center',
            color: 'var(--muted)',
            fontSize: 'var(--text-sm)',
          }}
        >
          Lớp học chưa được thiết lập thời khóa biểu cố định.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 'var(--space-4)',
          }}
        >
          {schedules.map((sch) => {
            const dayLabel = DAY_OF_WEEK_LABELS[sch.dayOfWeek];

            return (
              <div
                key={sch.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: 'var(--space-4)',
                  backgroundColor: 'var(--surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  {/* Day of Week Pill */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 'var(--space-3)',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 'var(--text-sm)',
                        fontWeight: 700,
                        color: 'var(--primary)',
                        backgroundColor: 'var(--primary-light)',
                        padding: '3px 10px',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      {dayLabel?.full || sch.dayOfWeek}
                    </span>

                    <span
                      style={{
                        fontSize: '11px',
                        color: 'var(--muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Globe size={12} /> {sch.timezone}
                    </span>
                  </div>

                  {/* Time Range */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                      fontSize: 'var(--text-base)',
                      fontWeight: 700,
                      color: 'var(--foreground)',
                      marginBottom: 'var(--space-3)',
                    }}
                  >
                    <Clock size={16} style={{ color: 'var(--primary)' }} />
                    <span>
                      {sch.startTime} – {sch.endTime}
                    </span>
                  </div>

                  {/* Location Info */}
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--muted)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      marginBottom: 'var(--space-4)',
                    }}
                  >
                    {sch.locationType === 'ONLINE' ? (
                      <>
                        <Video size={14} style={{ color: '#0284c7' }} />
                        <span>Trực tuyến qua Zoom / Google Meet</span>
                      </>
                    ) : (
                      <>
                        <MapPin size={14} style={{ color: '#ea580c' }} />
                        <span>{sch.roomLocation || 'Phòng học tại trung tâm'}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Meeting URL Button if Online */}
                {sch.meetingUrl && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: 'var(--space-3)' }}>
                    <a
                      href={sch.meetingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="ds-btn ds-btn-sm ds-btn-outline"
                      style={{ width: '100%', fontSize: '11px', gap: '6px' }}
                    >
                      <Video size={13} /> Mở phòng học <ExternalLink size={11} />
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {classId && (
        <ClassAttendanceModal
          isOpen={isAttendanceOpen}
          onClose={() => setIsAttendanceOpen(false)}
          classId={classId}
          className={className}
          members={members}
          onAttendanceSaved={onAttendanceSaved}
        />
      )}
    </div>
  );
};
