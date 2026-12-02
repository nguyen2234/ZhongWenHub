import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { AuthCard } from '../components/AuthCard';
import { AuthHeader } from '../components/AuthHeader';
import { PasswordInput } from '../components/PasswordInput';
import { useAuth } from '../hooks/useAuth';
import { useAuthContext } from '../context/AuthContext';

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, isLoading, logout } = useAuthContext();
  const { isSubmitting, apiError, apiSuccess, changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{ currentPassword?: string; newPassword?: string; confirmPassword?: string }>({});
  const [isSuccess, setIsSuccess] = useState(false);

  if (isLoading) {
    return <AuthLayout><AuthCard><p role="status">Đang xác minh phiên đăng nhập…</p></AuthCard></AuthLayout>;
  }
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (!currentPassword) nextErrors.currentPassword = 'Nhập mật khẩu hiện tại.';
    if (newPassword.length < 8 || newPassword.length > 100) nextErrors.newPassword = 'Mật khẩu cần có từ 8 đến 100 ký tự.';
    else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/.test(newPassword)) nextErrors.newPassword = 'Thêm ít nhất một chữ hoa, một chữ thường và một chữ số.';
    if (!confirmPassword) nextErrors.confirmPassword = 'Nhập lại mật khẩu mới để xác nhận.';
    else if (newPassword !== confirmPassword) nextErrors.confirmPassword = 'Mật khẩu xác nhận chưa khớp.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    const response = await changePassword({ currentPassword, newPassword, confirmPassword });
    if (response?.success) setIsSuccess(true);
  };

  const finish = async () => {
    await logout();
    navigate('/login', { replace: true, state: { message: apiSuccess || 'Hãy đăng nhập bằng mật khẩu mới.' } });
  };

  return (
    <AuthLayout>
      <AuthCard>
        {!isSuccess ? <>
          <AuthHeader badge="BẢO MẬT TÀI KHOẢN" title="Đổi mật khẩu" subtitle="Xác nhận mật khẩu hiện tại trước khi đặt mật khẩu mới." />
          {apiError && <div className="auth-message auth-message-error" role="alert"><AlertCircle size={17} /><span>{apiError}</span></div>}
          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="auth-fields">
            <PasswordInput id="change-current-password" label="Mật khẩu hiện tại" isRequired placeholder="Nhập mật khẩu hiện tại" value={currentPassword}
              onChange={(event) => { setCurrentPassword(event.target.value); setErrors((previous) => ({ ...previous, currentPassword: undefined })); }} error={errors.currentPassword}
              disabled={isSubmitting} autoComplete="current-password" />
            <PasswordInput id="change-new-password" label="Mật khẩu mới" isRequired placeholder="Ít nhất 8 ký tự" value={newPassword}
              onChange={(event) => { setNewPassword(event.target.value); setErrors((previous) => ({ ...previous, newPassword: undefined })); }} error={errors.newPassword}
              disabled={isSubmitting} autoComplete="new-password" maxLength={100} />
            <PasswordInput id="change-confirm-password" label="Xác nhận mật khẩu mới" isRequired placeholder="Nhập lại mật khẩu mới" value={confirmPassword}
              onChange={(event) => { setConfirmPassword(event.target.value); setErrors((previous) => ({ ...previous, confirmPassword: undefined })); }} error={errors.confirmPassword}
              disabled={isSubmitting} autoComplete="new-password" maxLength={100} />
            <button type="submit" className="ds-btn ds-btn-primary auth-submit" disabled={isSubmitting}>{isSubmitting ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}</button>
          </form>
        </> : <section className="auth-success-state" aria-live="polite">
          <span className="auth-success-icon"><CheckCircle2 size={23} /></span>
          <AuthHeader badge="BẢO MẬT ĐÃ CẬP NHẬT" title="Mật khẩu đã đổi" subtitle={apiSuccess || 'Các phiên đăng nhập trước đã được thu hồi. Đăng nhập lại bằng mật khẩu mới để tiếp tục.'} />
          <button type="button" className="ds-btn ds-btn-primary auth-submit" onClick={() => void finish()}>Đăng nhập lại</button>
        </section>}
      </AuthCard>
    </AuthLayout>
  );
}
