import React from 'react';
import { PageHeader } from '../../shared/components';
import { managementAuthService } from '../../shared/services/management-auth.service';

export const TeacherSettingsPage: React.FC = () => {
  const session = managementAuthService.getSession();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Cài đặt cá nhân"
        subtitle="Thông tin tài khoản giảng viên và cấu hình hiển thị không gian làm việc."
      />

      <div style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-5)', maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Họ và tên</div>
          <div style={{ fontWeight: 600, fontSize: 'var(--text-base)' }}>{session?.name || 'Giảng viên'}</div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Email</div>
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{session?.email || '—'}</div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Vai trò</div>
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{session?.role || 'TEACHER'}</div>
        </div>
        <div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Múi giờ giảng dạy mặc định</div>
          <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>Asia/Ho_Chi_Minh (GMT+7)</div>
        </div>
      </div>
    </div>
  );
};

export default TeacherSettingsPage;
