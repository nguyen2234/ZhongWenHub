import React from 'react';
import { PageHeader } from '../../shared/components';
import { AdminAIManagementView } from './operations/AdminAIManagementView';
import { AdminSupportRequestsView } from './operations/AdminSupportRequestsView';
import { AdminSystemSettingsView } from './operations/AdminSystemSettingsView';
import { AdminVipPlansView } from './operations/AdminVipPlansView';
import { AdminTeachingPackagesView } from './operations/AdminTeachingPackagesView';
import './admin-operations.css';

export type PageKind = 'ai-management' | 'support-requests' | 'settings' | 'vip-plans' | 'teaching-packages';

export interface AdminOperationsPageProps {
  kind: PageKind;
}

export const AdminOperationsPage: React.FC<AdminOperationsPageProps> = ({ kind }) => {
  const titles: Record<PageKind, { title: string; subtitle: string }> = {
    'ai-management': {
      title: 'Quản lý AI Tutor & Provider',
      subtitle: 'Cấu hình provider, model routing, kiểm tra kết nối và giám sát AI usage thực tế.',
    },
    'support-requests': {
      title: 'Giám sát Xử lý Yêu cầu Hỗ trợ (Support Oversight)',
      subtitle: 'Theo dõi tiến độ giải quyết ticket toàn sàn, phân bổ nhân sự và xử lý khiếu nại vượt cấp (SLA Escalations).',
    },
    settings: {
      title: 'Cấu hình Hệ thống & Vận hành (System Settings)',
      subtitle: 'Thiết lập định danh nền tảng, bộ nhận diện thương hiệu, chính sách phiên đăng nhập và chế độ bảo trì.',
    },
    'vip-plans': {
      title: 'Quản lý 3 Gói VIP & Quyền lợi (Free / Basic / Premium)',
      subtitle: 'Chỉnh sửa tên, giá tiền, thời hạn, mô tả, trạng thái mở bán và ma trận quyền tính năng theo gói.',
    },
    'teaching-packages': {
      title: 'Quản lý Gói dạy học (Teaching Packages Oversight)',
      subtitle: 'Giám sát danh sách gói dạy học của giáo viên, học phí, số buổi, lớp liên kết và lượt đăng ký.',
    },
  };

  const { title, subtitle } = titles[kind] || {
    title: 'Vận hành Quản trị',
    subtitle: 'Khu vực quản lý và giám sát hoạt động hệ thống ZhongWenHub.',
  };

  return (
    <div className="ao-page">
      <PageHeader title={title} subtitle={subtitle} />

      {kind === 'ai-management' && <AdminAIManagementView />}
      {kind === 'support-requests' && <AdminSupportRequestsView />}
      {kind === 'settings' && <AdminSystemSettingsView />}
      {kind === 'vip-plans' && <AdminVipPlansView />}
      {kind === 'teaching-packages' && <AdminTeachingPackagesView />}
    </div>
  );
};

export default AdminOperationsPage;
