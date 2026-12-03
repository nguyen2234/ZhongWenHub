import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CircleUserRound, Crown, KeyRound, LoaderCircle, LogOut, RefreshCw, Save, ShieldCheck, Wallet as WalletIcon } from 'lucide-react';
import { authService } from '../../auth/services/authService';
import { useAuthContext } from '../../auth/context/AuthContext';
import type { AuthUser } from '../../auth/types/auth.types';
import { subscriptionService, type UserSubscriptionSummaryDto } from '../../subscription/services/subscription.service';
import '../../student-account-pages.css';
import './student-profile-page.css';

const initialsFrom = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('vi') || 'ZH';

const joinedDate = (date?: string) => {
  if (!date) return null;
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? null : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long' }).format(parsed);
};

export const ProfilePage = () => {
  const navigate = useNavigate();
  const { logout } = useAuthContext();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [subscription, setSubscription] = useState<UserSubscriptionSummaryDto | null>(null);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setSubscriptionError(null);
    try {
      const [currentUser, currentSubscription] = await Promise.all([
        authService.getCurrentUser(),
        subscriptionService.getMySubscription().catch((error: unknown) => {
          setSubscriptionError(error instanceof Error ? error.message : 'Không thể tải thông tin gói hiện tại.');
          return null;
        }),
      ]);
      if (!currentUser) throw new Error('Không thể xác minh hồ sơ tài khoản. Vui lòng đăng nhập lại hoặc thử tải lại.');
      setUser(currentUser);
      setName(currentUser.fullName);
      setSubscription(currentSubscription);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Không thể tải hồ sơ tài khoản.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadProfile(); }, [loadProfile]);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    const displayName = name.trim();
    if (displayName.length < 2 || displayName.length > 100) {
      setSaveError('Tên hiển thị cần có từ 2 đến 100 ký tự.');
      setSaved(false);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const updated = await authService.updateProfile({ displayName });
      setUser(updated);
      setName(updated.fullName);
      setSaved(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Không thể cập nhật hồ sơ. Nội dung đang nhập vẫn được giữ lại.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (loading) return <main className="student-content-container student-profile-page"><div className="account-page-state" role="status"><LoaderCircle className="account-spin" size={22} />Đang tải hồ sơ của bạn…</div></main>;
  if (loadError || !user) return <main className="student-content-container student-profile-page"><section className="account-page-state account-page-error" role="alert"><RefreshCw size={23} /><h1>Chưa tải được hồ sơ</h1><p>{loadError || 'Không tìm thấy hồ sơ tài khoản.'}</p><button type="button" onClick={() => void loadProfile()}>Thử lại</button></section></main>;

  return (
    <main className="student-content-container student-profile-page">
      <header className="student-account-heading"><div><p className="student-account-eyebrow">TÀI KHOẢN CỦA BẠN</p><h1>Hồ sơ cá nhân</h1><p>Quản lý thông tin, bảo mật và gói đang dùng.</p></div><nav className="student-account-actions" aria-label="Tác vụ tài khoản"><Link className="account-page-link" to="/wallet"><WalletIcon size={15} />Ví của tôi</Link><Link className="account-page-link" to="/change-password"><KeyRound size={15} />Đổi mật khẩu</Link><Link className="account-page-link" to="/settings">Cài đặt <ArrowRight size={16} /></Link></nav></header>
      <section className="profile-identity-panel" aria-label="Thông tin tài khoản">
        {user.avatarUrl ? <img className="profile-avatar-image" src={user.avatarUrl} alt={`Ảnh đại diện ${user.fullName || name}`} /> : <div className="profile-avatar">{initialsFrom(user.fullName || name)}</div>}
        <div className="profile-identity-copy"><span><ShieldCheck size={14} />Tài khoản đã đăng nhập</span><h2>{user.fullName || 'Học viên'}</h2><p>{user.email}</p></div>
        <CircleUserRound className="profile-identity-mark" size={22} aria-hidden="true" />
      </section>

      <section className="profile-membership-panel" aria-labelledby="profile-membership-title">
        <div className="profile-membership-title"><span><Crown size={17} /></span><div><p className="student-account-eyebrow">GÓI DỊCH VỤ</p><h2 id="profile-membership-title">{subscriptionError ? 'Chưa tải được gói hiện tại' : subscription?.effectivePlan || subscription?.plan || 'Thông tin gói'}</h2></div></div>
        <div className="profile-membership-meta">{subscriptionError ? <p role="alert">{subscriptionError}</p> : subscription ? <><span>{subscription.isActive ? 'Đang có hiệu lực' : 'Không có gói trả phí đang hoạt động'}</span><span>{subscription.endDate ? `Hết hạn ${new Date(subscription.endDate).toLocaleDateString('vi-VN')}` : 'Không có ngày hết hạn'}</span></> : <span>Thông tin gói chưa sẵn sàng.</span>}</div>
        <nav aria-label="Ví và gói dịch vụ"><Link className="account-page-link" to="/wallet"><WalletIcon size={15} />Số dư ví</Link><Link className="account-page-link" to="/subscription">Quản lý gói VIP <ArrowRight size={15} /></Link></nav>
        <p className="profile-membership-note">Lịch sử đăng ký và thanh toán chưa có API dành cho tài khoản học viên.</p>
      </section>

      <form className="profile-edit-panel" onSubmit={(event) => void saveProfile(event)}>
        <div className="account-section-heading"><div><p className="student-account-eyebrow">THÔNG TIN CƠ BẢN</p><h2>Thông tin cá nhân</h2></div></div>
        {saveError && <div className="account-form-error" role="alert">{saveError}</div>}
        {saved && <div className="account-form-success" role="status">Thông tin hiển thị đã được cập nhật.</div>}
        <div className="profile-form-grid">
          <label className="account-field"><span>Tên hiển thị</span><input name="displayName" type="text" value={name} minLength={2} maxLength={100} autoComplete="name" required disabled={saving} onChange={(event) => { setName(event.target.value); setSaved(false); setSaveError(null); }} /><small>Tên này xuất hiện trong lớp học và các hoạt động của bạn.</small></label>
          <label className="account-field"><span>Email đăng nhập</span><input type="email" value={user.email} disabled readOnly /><small>Email được quản lý bởi hệ thống xác thực.</small></label>
        </div>
        {joinedDate(user.createdAt) && <p className="profile-joined-date">Tham gia từ {joinedDate(user.createdAt)}</p>}
        <footer className="account-form-footer"><span>Thay đổi tên sẽ được lưu vào hồ sơ tài khoản.</span><button className="account-primary-button" type="submit" disabled={saving || name.trim() === user.fullName}>{saving ? <><LoaderCircle size={16} className="account-spin" />Đang lưu…</> : <><Save size={16} />Lưu hồ sơ</>}</button></footer>
      </form>
      <footer className="profile-security-footer"><span><ShieldCheck size={16} />Bảo mật tài khoản</span><Link to="/change-password"><KeyRound size={15} />Đổi mật khẩu</Link><button type="button" onClick={async () => { await logout(); navigate('/login', { replace: true }); }}><LogOut size={15} />Đăng xuất</button></footer>
    </main>
  );
};

export default ProfilePage;
