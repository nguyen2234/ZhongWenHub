import React, { useEffect, useState, type FormEvent } from 'react';
import { PageHeader } from '../../shared/components';
import { managementAuthService } from '../../shared/services/management-auth.service';
import { authService } from '../../../features/auth/services/authService';
import { useAuthContext } from '../../../features/auth/context/AuthContext';
import { resolveSafeAvatarUrl } from '../../../features/auth/services/avatar-url';

export const TeacherSettingsPage: React.FC = () => {
  const session = managementAuthService.getSession();
  const { user: authUser, updateUser } = useAuthContext();

  const [displayName, setDisplayName] = useState(authUser?.fullName || session?.name || '');
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(authUser?.avatarUrl || session?.avatarUrl);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    void authService.getCurrentUser().then((me) => {
      if (!active || !me) return;
      setDisplayName(me.fullName || '');
      setAvatarUrl(me.avatarUrl);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!avatarFile) { setAvatarPreview(null); return; }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      setProfileMsg({ type: 'err', text: 'Họ và tên cần có từ 2 đến 100 ký tự.' });
      return;
    }
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      const updated = await authService.updateProfile({ displayName: trimmed });
      updateUser({ fullName: updated.fullName, avatarUrl: updated.avatarUrl });
      const currentSession = managementAuthService.getSession();
      if (currentSession) {
        managementAuthService.setSession({ ...currentSession, name: updated.fullName });
      }
      setDisplayName(updated.fullName);
      setProfileMsg({ type: 'ok', text: 'Đã lưu thông tin giảng viên.' });
    } catch (err: unknown) {
      setProfileMsg({ type: 'err', text: err instanceof Error ? err.message : 'Không thể cập nhật thông tin.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleUploadAvatar = async () => {
    if (!avatarFile || avatarSaving) return;
    setAvatarSaving(true);
    setAvatarMsg(null);
    try {
      const updated = await authService.uploadAvatar(avatarFile);
      setAvatarUrl(updated.avatarUrl);
      updateUser({ avatarUrl: updated.avatarUrl });
      const currentSession = managementAuthService.getSession();
      if (currentSession) {
        managementAuthService.setSession({ ...currentSession, avatarUrl: updated.avatarUrl });
      }
      setAvatarFile(null);
      setAvatarMsg({ type: 'ok', text: 'Đã cập nhật ảnh đại diện.' });
    } catch (err: unknown) {
      setAvatarMsg({ type: 'err', text: err instanceof Error ? err.message : 'Không thể tải ảnh đại diện lên.' });
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwMsg({ type: 'err', text: 'Vui lòng nhập đầy đủ mật khẩu hiện tại, mật khẩu mới và xác nhận.' });
      return;
    }
    if (newPassword.length < 8) {
      setPwMsg({ type: 'err', text: 'Mật khẩu mới cần có ít nhất 8 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: 'err', text: 'Mật khẩu xác nhận chưa khớp.' });
      return;
    }
    setPwSaving(true);
    try {
      const res = await authService.changePassword({ currentPassword, newPassword, confirmPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ type: 'ok', text: res.message || 'Đổi mật khẩu thành công.' });
    } catch (err: unknown) {
      setPwMsg({ type: 'err', text: err instanceof Error ? err.message : 'Không thể đổi mật khẩu.' });
    } finally {
      setPwSaving(false);
    }
  };

  const safeAvatar = avatarPreview || resolveSafeAvatarUrl(avatarUrl);
  const initials = (displayName || 'GV').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'GV';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Cài đặt cá nhân"
        subtitle="Cập nhật hồ sơ giảng viên, ảnh đại diện và bảo mật tài khoản."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-4)', maxWidth: '960px' }}>
        <section style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>Hồ sơ & Ảnh đại diện</h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            {safeAvatar ? (
              <img src={safeAvatar} alt="Ảnh đại diện giảng viên" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border)' }} />
            ) : (
              <div style={{ width: 56, height: 56, borderRadius: '50%', backgroundColor: 'var(--accent)', color: 'var(--primary)', display: 'grid', placeItems: 'center', fontWeight: 700 }}>{initials}</div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <label className="ds-btn ds-btn-outline ds-btn-sm" style={{ cursor: 'pointer' }}>
                Chọn ảnh đại diện
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  disabled={avatarSaving}
                  onChange={(e) => {
                    setAvatarMsg(null);
                    setAvatarFile(e.currentTarget.files?.[0] || null);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              {avatarFile && (
                <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" disabled={avatarSaving} onClick={() => void handleUploadAvatar()}>
                  {avatarSaving ? 'Đang tải…' : 'Lưu ảnh đại diện'}
                </button>
              )}
            </div>
          </div>
          {avatarMsg && (
            <div role={avatarMsg.type === 'err' ? 'alert' : 'status'} style={{ fontSize: '13px', color: avatarMsg.type === 'err' ? 'var(--danger)' : 'var(--success)' }}>
              {avatarMsg.text}
            </div>
          )}

          <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 600 }}>
              Họ và tên
              <input
                name="teacherDisplayName"
                type="text"
                className="drawer-form-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
                disabled={profileSaving}
              />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Email</div>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{authUser?.email || session?.email || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>Vai trò · Múi giờ</div>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{authUser?.roles?.[0] || session?.role || 'TEACHER'} · GMT+7</div>
              </div>
            </div>
            {profileMsg && (
              <div role={profileMsg.type === 'err' ? 'alert' : 'status'} style={{ fontSize: '13px', color: profileMsg.type === 'err' ? 'var(--danger)' : 'var(--success)' }}>
                {profileMsg.text}
              </div>
            )}
            <div>
              <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={profileSaving}>
                {profileSaving ? 'Đang lưu…' : 'Lưu hồ sơ giảng viên'}
              </button>
            </div>
          </form>
        </section>

        <section style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h2 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>Đổi mật khẩu</h2>
          <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 600 }}>
              Mật khẩu hiện tại
              <input
                name="currentPassword"
                type="password"
                className="drawer-form-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={pwSaving}
                autoComplete="current-password"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 600 }}>
              Mật khẩu mới
              <input
                name="newPassword"
                type="password"
                className="drawer-form-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={pwSaving}
                autoComplete="new-password"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px', fontWeight: 600 }}>
              Xác nhận mật khẩu mới
              <input
                name="confirmPassword"
                type="password"
                className="drawer-form-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={pwSaving}
                autoComplete="new-password"
              />
            </label>
            {pwMsg && (
              <div role={pwMsg.type === 'err' ? 'alert' : 'status'} style={{ fontSize: '13px', color: pwMsg.type === 'err' ? 'var(--danger)' : 'var(--success)' }}>
                {pwMsg.text}
              </div>
            )}
            <div>
              <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={pwSaving}>
                {pwSaving ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};

export default TeacherSettingsPage;
