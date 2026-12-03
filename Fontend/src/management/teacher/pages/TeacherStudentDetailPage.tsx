import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Bot, AlertCircle, Send } from 'lucide-react';
import { PageHeader } from '../../shared/components';
import { teacherStudentService, type TeacherStudentDetail } from '../services/teacher-student.service';

export const TeacherStudentDetailPage: React.FC = () => {
  const { studentId } = useParams<{ studentId: string }>();
  const [detail, setDetail] = useState<TeacherStudentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [noteCategory, setNoteCategory] = useState('GENERAL');
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!studentId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await teacherStudentService.getStudentDetail(studentId);
      setDetail(data);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải hồ sơ học sinh.');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !noteText.trim()) return;
    try {
      setSavingNote(true);
      await teacherStudentService.addNote(studentId, { category: noteCategory, note: noteText.trim() });
      setNoteText('');
      await loadDetail();
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu ghi chú.');
    } finally {
      setSavingNote(false);
    }
  };

  if (loading) {
    return <div style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--muted)' }}>Đang tải hồ sơ học sinh...</div>;
  }

  if (error || !detail) {
    return (
      <div style={{ padding: 'var(--space-8)', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)' }}>
        <div style={{ color: '#dc2626', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <AlertCircle size={18} /> {error || 'Không tìm thấy học sinh.'}
        </div>
        <Link to="/management/teacher/students" className="ds-btn ds-btn-outline ds-btn-sm">
          Quay lại danh sách
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title={detail.fullName}
        subtitle={`Tham gia từ ${new Date(detail.joinedAt).toLocaleDateString('vi-VN')} • ${detail.classes.map((c) => c.className).join(', ')}`}
        actions={
          <div style={{ display: 'flex', gap: '8px' }}>
            <Link to="/management/teacher/students" className="ds-btn ds-btn-outline ds-btn-sm" style={{ gap: '6px' }}>
              <ArrowLeft size={14} /> Danh sách
            </Link>
            <Link
              to={`/management/teacher/ai-analytics?studentId=${detail.studentId}`}
              className="ds-btn ds-btn-primary ds-btn-sm"
              style={{ gap: '6px' }}
            >
              <Bot size={14} /> Chuyển sang AI Phân tích
            </Link>
          </div>
        }
      />

      {/* Overview Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        <div style={{ padding: '16px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Bài tập hoàn thành</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{detail.completedCount}/{detail.assignedCount}</div>
        </div>
        <div style={{ padding: '16px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Điểm trung bình</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{detail.averageScore !== null && detail.averageScore !== undefined ? `${detail.averageScore}%` : 'Chưa có'}</div>
        </div>
        <div style={{ padding: '16px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Tỷ lệ chuyên cần</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{detail.attendanceRate !== null && detail.attendanceRate !== undefined ? `${detail.attendanceRate}%` : 'Chưa có'}</div>
        </div>
      </div>

      {/* Common Weaknesses */}
      {detail.commonWeaknesses.length > 0 && (
        <div style={{ padding: '16px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: 'var(--radius-lg)' }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 'var(--text-sm)', fontWeight: 700 }}>Điểm cần lưu ý (tổng hợp từ dữ liệu thực tế)</h3>
          <ul style={{ margin: 0, paddingLeft: '18px', fontSize: 'var(--text-sm)' }}>
            {detail.commonWeaknesses.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(280px, 1fr)', gap: 'var(--space-4)', alignItems: 'start' }}>
        {/* Left: Assignments & Attendance */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 'var(--text-base)', fontWeight: 700 }}>Bài tập & Lịch sử điểm</h3>
            {detail.assignments.length === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: 'var(--text-sm)' }}>Chưa có bài nộp nào.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {detail.assignments.map((a) => (
                  <div key={a.submissionId} style={{ padding: '10px', border: '1px solid var(--border)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{a.assignmentTitle}</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
                        {a.className} • {a.submittedAt ? new Date(a.submittedAt).toLocaleString('vi-VN') : 'Đang làm'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 700 }}>{a.score !== null && a.score !== undefined ? `${a.score}/${a.maxScore}` : a.status}</div>
                      <Link to={`/management/teacher/grading?submissionId=${a.submissionId}`} style={{ fontSize: '11px', color: 'var(--primary)' }}>
                        Xem bài làm
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 'var(--text-base)', fontWeight: 700 }}>Lịch sử điểm danh</h3>
            {detail.attendances.length === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: 'var(--text-sm)' }}>Chưa có dữ liệu điểm danh.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {detail.attendances.slice(0, 15).map((att) => (
                  <div key={att.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', padding: '6px 8px', borderBottom: '1px solid var(--border)' }}>
                    <span>{new Date(att.attendanceDate).toLocaleDateString('vi-VN')} • {att.className}</span>
                    <span style={{ fontWeight: 600 }}>{att.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Teacher Notes */}
        <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700 }}>Ghi chú chuyên môn của giáo viên</h3>
          <form onSubmit={handleAddNote} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <select className="ds-input ds-input-sm" value={noteCategory} onChange={(e) => setNoteCategory(e.target.value)}>
              <option value="GENERAL">Ghi chú chung</option>
              <option value="STRENGTH">Điểm mạnh</option>
              <option value="WEAKNESS">Cần củng cố</option>
              <option value="SUPPORT">Kế hoạch hỗ trợ</option>
            </select>
            <textarea
              className="ds-input ds-input-sm"
              rows={3}
              placeholder="Nhập nhận xét chuyên môn..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              required
            />
            <button type="submit" disabled={savingNote} className="ds-btn ds-btn-primary ds-btn-sm" style={{ gap: '6px', alignSelf: 'flex-end' }}>
              <Send size={13} /> {savingNote ? 'Đang lưu...' : 'Lưu ghi chú'}
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {detail.notes.length === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: 'var(--text-xs)' }}>Chưa có ghi chú nào.</div>
            ) : (
              detail.notes.map((n) => (
                <div key={n.id} style={{ padding: '10px', border: '1px solid var(--border)', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--muted)', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 700 }}>{n.category}</span>
                    <span>{new Date(n.createdAt).toLocaleDateString('vi-VN')}</span>
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)' }}>{n.note}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeacherStudentDetailPage;
