import type { TeacherSummaryKPIs } from '../types/teacher.types';
export interface TeacherSummaryStripProps { kpis: TeacherSummaryKPIs }
export function TeacherSummaryStrip({ kpis }: TeacherSummaryStripProps) {
  return <section className="a04-summary" aria-label="Thống kê nhanh giáo viên"><div><span>Tổng giáo viên</span><strong>{kpis.totalTeachers.toLocaleString('vi-VN')}</strong></div><div><span>Đang giảng dạy</span><strong>{kpis.activeTeaching.toLocaleString('vi-VN')}</strong></div><div><span>Tạm nghỉ</span><strong>{kpis.onLeaveTeaching.toLocaleString('vi-VN')}</strong></div><div><span>Lớp đang hoạt động</span><strong>{kpis.activeClasses.toLocaleString('vi-VN')}</strong></div></section>;
}
