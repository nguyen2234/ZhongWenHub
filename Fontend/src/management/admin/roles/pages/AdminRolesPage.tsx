import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { AlertTriangle, LockKeyhole, RefreshCw } from 'lucide-react';
import { PageHeader, ConfirmDialog, ToastNotification, type ToastMessage } from '../../../shared/components';
import {
  RoleList,
  RoleDetailHeader,
  UnsavedChangesBar,
} from '../components';
import { adminRolePermissionService } from '../services/role-permission.service';
import type { SystemRoleCode } from '../types/role-permission.types';
import '../components/role-permission-management.css';

const ROLE_SCOPE_SUMMARIES: Record<SystemRoleCode, string[]> = {
  ADMIN: [
    'Quản trị toàn bộ tài khoản người dùng, gán/đổi vai trò, khóa/mở khóa và đặt lại mật khẩu.',
    'Theo dõi nhật ký bảo mật xác thực (Auth Audit) và cấu hình vận hành hệ thống.',
  ],
  CONTENT_MANAGER: [
    'Quản lý kho học liệu HSK, ngân hàng câu hỏi, phê duyệt và xuất bản bài học.',
    'Xử lý báo cáo lỗi nội dung và xem lịch sử kiểm duyệt học liệu.',
  ],
  TEACHER: [
    'Quản lý lớp học, lịch giảng dạy, bài tập, chấm điểm và điểm danh học viên.',
    'Theo dõi tiến độ học tập của các lớp được phân công.',
  ],
  STUDENT: [
    'Truy cập lộ trình học cá nhân, giáo trình HSK đã xuất bản, luyện tập và hồ sơ cá nhân.',
  ],
};

export const AdminRolesPage: React.FC = () => {
  const [rolesVersion, setRolesVersion] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(true);

  const triggerRefresh = useCallback(() => {
    setIsSyncing(true);
    setSyncError(null);
    adminRolePermissionService
      .syncFromBackend()
      .then((res) => {
        if (!res.success) {
          setSyncError(res.error || 'Lỗi tải danh sách vai trò từ máy chủ.');
        } else {
          setSyncError(null);
        }
      })
      .catch((err) => {
        setSyncError(err?.message || 'Lỗi kết nối máy chủ.');
      })
      .finally(() => {
        setIsSyncing(false);
        setRolesVersion((v) => v + 1);
      });
  }, []);

  useEffect(() => {
    triggerRefresh();
  }, [triggerRefresh]);

  const roles = useMemo(() => {
    void rolesVersion;
    return adminRolePermissionService.getRoles();
  }, [rolesVersion]);

  const [selectedRoleCode, setSelectedRoleCode] = useState<SystemRoleCode>('ADMIN');
  const [draftDescriptions, setDraftDescriptions] = useState<Record<SystemRoleCode, string>>(() => {
    const initial: Record<string, string> = {};
    adminRolePermissionService.getRoles().forEach((r) => {
      initial[r.code] = r.description;
    });
    return initial as Record<SystemRoleCode, string>;
  });

  const dirtyRoles = useMemo(() => {
    const set = new Set<SystemRoleCode>();
    roles.forEach((savedRole) => {
      if (savedRole.code === 'ADMIN') return;
      const currentDesc = draftDescriptions[savedRole.code] ?? '';
      if (currentDesc.trim() !== savedRole.description.trim()) {
        set.add(savedRole.code);
      }
    });
    return set;
  }, [roles, draftDescriptions]);

  const isCurrentRoleDirty = dirtyRoles.has(selectedRoleCode);
  const [pendingSwitchRoleCode, setPendingSwitchRoleCode] = useState<SystemRoleCode | null>(null);
  const [isSwitchDialogOpen, setIsSwitchDialogOpen] = useState(false);

  const handleSelectRole = useCallback(
    (targetCode: SystemRoleCode) => {
      if (targetCode === selectedRoleCode) return;
      if (isCurrentRoleDirty) {
        setPendingSwitchRoleCode(targetCode);
        setIsSwitchDialogOpen(true);
      } else {
        setSelectedRoleCode(targetCode);
      }
    },
    [selectedRoleCode, isCurrentRoleDirty]
  );

  const handleConfirmDiscardAndSwitch = useCallback(() => {
    if (!pendingSwitchRoleCode) return;
    const currentSavedRole = roles.find((r) => r.code === selectedRoleCode);
    if (currentSavedRole) {
      setDraftDescriptions((prev) => ({
        ...prev,
        [selectedRoleCode]: currentSavedRole.description,
      }));
    }
    setSelectedRoleCode(pendingSwitchRoleCode);
    setPendingSwitchRoleCode(null);
    setIsSwitchDialogOpen(false);
  }, [pendingSwitchRoleCode, roles, selectedRoleCode]);

  const handleCancelSwitch = useCallback(() => {
    setPendingSwitchRoleCode(null);
    setIsSwitchDialogOpen(false);
  }, []);

  const handleDescriptionChange = useCallback(
    (newDesc: string) => {
      if (selectedRoleCode === 'ADMIN') return;
      setDraftDescriptions((prev) => ({
        ...prev,
        [selectedRoleCode]: newDesc,
      }));
    },
    [selectedRoleCode]
  );

  const [isSaving, setIsSaving] = useState(false);

  const handleSave = useCallback(async () => {
    if (selectedRoleCode === 'ADMIN') return;
    setIsSaving(true);
    try {
      const currentDraftDesc = draftDescriptions[selectedRoleCode] || '';
      await adminRolePermissionService.updateRoleDescription(selectedRoleCode, currentDraftDesc);
      setToast({
        type: 'success',
        message: `Đã lưu mô tả cho vai trò ${selectedRoleCode} vào hệ thống thành công!`,
      });
      setRolesVersion((v) => v + 1);
    } catch (err: any) {
      setToast({
        type: 'error',
        message: err.message || 'Không thể lưu thay đổi vai trò.',
      });
    } finally {
      setIsSaving(false);
    }
  }, [selectedRoleCode, draftDescriptions]);

  const handleCancel = useCallback(() => {
    const currentSavedRole = roles.find((r) => r.code === selectedRoleCode);
    if (!currentSavedRole) return;
    setDraftDescriptions((prev) => ({
      ...prev,
      [selectedRoleCode]: currentSavedRole.description,
    }));
  }, [roles, selectedRoleCode]);

  const currentRole = useMemo(() => {
    return roles.find((r) => r.code === selectedRoleCode) || roles[0];
  }, [roles, selectedRoleCode]);

  const currentRoleDraftDesc = draftDescriptions[selectedRoleCode] ?? currentRole.description;
  const scopeItems = ROLE_SCOPE_SUMMARIES[currentRole.code] ?? [];

  return (
    <div className="rpm-page-container">
      <PageHeader
        title="Quản lý vai trò hệ thống"
        subtitle="Theo dõi 4 vai trò chuẩn (RBAC) được đồng bộ từ ASP.NET Core Identity và cập nhật mô tả vai trò."
      />

      {syncError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '12px 16px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 'var(--radius-md)',
            color: '#991b1b',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={17} aria-hidden="true" />
            <span style={{ fontSize: '13px', fontWeight: 600 }}>{syncError}</span>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-sm"
            onClick={triggerRefresh}
            disabled={isSyncing}
            style={{
              padding: '6px 14px',
              backgroundColor: '#ffffff',
              border: '1px solid #fca5a5',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            <RefreshCw size={14} className={isSyncing ? 'rpm-spin' : undefined} />
            {isSyncing ? 'Đang thử lại...' : 'Thử lại'}
          </button>
        </div>
      )}

      <div className="rpm-layout">
        <aside>
          <RoleList
            roles={roles}
            selectedRoleCode={selectedRoleCode}
            dirtyRoles={dirtyRoles}
            onSelectRole={handleSelectRole}
          />
        </aside>

        <main className="rpm-detail-pane">
          <RoleDetailHeader
            role={currentRole}
            totalSystemPermissions={0}
            assignedCount={0}
            draftDescription={currentRoleDraftDesc}
            onDescriptionChange={handleDescriptionChange}
          />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: 'var(--radius-md)',
              fontSize: '12px',
              color: '#1e40af',
              marginBottom: '16px',
            }}
          >
            <LockKeyhole size={16} aria-hidden="true" />
            <span>
              <strong>Phân quyền RBAC thuần:</strong> Hệ thống áp dụng 4 vai trò chuẩn theo chính sách ASP.NET Core Authorization Policy. Quản trị viên phân quyền trực tiếp thông qua việc gán vai trò cho từng tài khoản.
            </span>
          </div>

          <section
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid var(--border, #E8E2E4)',
              borderRadius: 'var(--radius-md)',
              padding: '16px 20px',
            }}
          >
            <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700, color: '#292527' }}>
              Phạm vi truy cập của vai trò {currentRole.code}
            </h3>
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', color: '#4b5563', fontSize: '13.5px' }}>
              {scopeItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          {isCurrentRoleDirty && selectedRoleCode !== 'ADMIN' && (
            <UnsavedChangesBar
              roleName={currentRole.name}
              isSaving={isSaving}
              onCancel={handleCancel}
              onSave={handleSave}
            />
          )}
        </main>
      </div>

      <ConfirmDialog
        isOpen={isSwitchDialogOpen}
        title="Xác nhận chuyển vai trò"
        message={`Bạn có thay đổi chưa lưu cho vai trò "${currentRole.name}". Nếu chuyển vai trò, các thay đổi chưa lưu này sẽ bị hủy bỏ.`}
        confirmLabel="Hủy thay đổi và chuyển"
        cancelLabel="Ở lại"
        isDestructive={true}
        onConfirm={handleConfirmDiscardAndSwitch}
        onCancel={handleCancelSwitch}
      />

      <ToastNotification toast={toast} onClose={() => setToast(null)} />
    </div>
  );
};
