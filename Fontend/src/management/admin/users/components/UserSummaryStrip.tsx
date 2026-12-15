import type { UserSummaryKPIs } from '../types/user.types';

export interface UserSummaryStripProps { kpis: UserSummaryKPIs }

export function UserSummaryStrip({ kpis }: UserSummaryStripProps) {
  return <section className="a02-summary" aria-label="Thống kê nhanh học viên">
    <div className="a02-summary-main"><span>Tổng người dùng</span><strong>{kpis.totalLearners.toLocaleString('vi-VN')}</strong></div>
    <div><span>Đang hoạt động</span><strong>{kpis.activeLearners.toLocaleString('vi-VN')}</strong></div>
    <div><span>Bị khóa</span><strong>{kpis.lockedLearners.toLocaleString('vi-VN')}</strong></div>
    <div><span>Mới trong 30 ngày</span><strong>+{kpis.newLearners30d.toLocaleString('vi-VN')}</strong></div>
  </section>;
}
