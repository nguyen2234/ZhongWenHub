import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { AuthCard } from '../components/AuthCard';
import { AuthHeader } from '../components/AuthHeader';
import { AuthInput } from '../components/AuthInput';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordStrength } from '../components/PasswordStrength';
import { useAuth } from '../hooks/useAuth';
import { usePasswordStrength } from '../hooks/usePasswordStrength';

export interface ResetPasswordPageProps {
  onNavigate?: (route: 'login' | 'register' | 'forgot-password' | 'dashboard') => void;
}

export function ResetPasswordPage({ onNavigate: customNav }: ResetPasswordPageProps) {
  const navigate = useNavigate();
  const onNavigate = customNav ?? ((route: string) => navigate(`/${route}`));
  const [searchParams] = useSearchParams();
  const { isSubmitting, apiError, apiSuccess, resetPassword } = useAuth();
  const [email, setEmail] = useState(searchParams.get('email') ?? '');
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; token?: string; password?: string; confirmPassword?: string }>({});
  const [isSuccess, setIsSuccess] = useState(false);
  const strength = usePasswordStrength(password);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) nextErrors.email = 'Nhập email có tên người dùng và tên miền hợp lệ.';
    if (!token.trim()) nextErrors.token = 'Mở liên kết trong email hoặc dán mã đặt lại mật khẩu.';
    if (password.length < 8 || password.length > 100) nextErrors.password = 'Mật khẩu cần có từ 8 đến 100 ký tự.';
    else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/.test(password)) nextErrors.password = 'Thêm ít nhất một chữ hoa, một chữ thường và một chữ số.';
    if (!confirmPassword) nextErrors.confirmPassword = 'Nhập lại mật khẩu mới để xác nhận.';
    else if (password !== confirmPassword) nextErrors.confirmPassword = 'Mật khẩu xác nhận chưa khớp.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    void resetPassword({ email: cleanEmail, token: token.trim(), newPassword: password, confirmPassword }, () => setIsSuccess(true));
  };

  const change = (field: keyof typeof errors, value: string) => {
    if (field === 'email') setEmail(value);
    if (field === 'token') setToken(value);
    if (field === 'password') setPassword(value);
    if (field === 'confirmPassword') setConfirmPassword(value);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  return (
    <AuthLayout activeRoute="login" onNavigate={onNavigate}>
      <AuthCard>
        {!isSuccess ? <>
          <AuthHeader badge="KHÔI PHỤC TÀI KHOẢN" title="Đặt lại mật khẩu" subtitle="Dùng mã trong email để chọn mật khẩu mới cho tài khoản." />
          {apiError && <div className="auth-message auth-message-error" role="alert"><AlertCircle size={17} /><span>{apiError}</span></div>}
          <form onSubmit={handleSubmit} noValidate className="auth-fields">
            <AuthInput id="reset-email" label="Email tài khoản" type="email" isRequired placeholder="ban@example.com" value={email}
              onChange={(event) => change('email', event.target.value)} error={errors.email} iconLeft={<Mail size={16} />}
              disabled={isSubmitting} autoComplete="email" autoCapitalize="none" spellCheck={false} />
            <AuthInput id="reset-token" label="Mã đặt lại mật khẩu" type="text" isRequired placeholder="Dán mã nhận được qua email" value={token}
              onChange={(event) => change('token', event.target.value)} error={errors.token} iconLeft={<KeyRound size={16} />}
              disabled={isSubmitting} autoComplete="one-time-code" />
            <div>
              <PasswordInput id="reset-new-password" label="Mật khẩu mới" isRequired placeholder="Ít nhất 8 ký tự" value={password}
                onChange={(event) => change('password', event.target.value)} error={errors.password} disabled={isSubmitting} autoComplete="new-password" />
              {password && <div className="auth-password-strength"><PasswordStrength strength={strength} /></div>}
            </div>
            <PasswordInput id="reset-confirm-password" label="Xác nhận mật khẩu mới" isRequired placeholder="Nhập lại mật khẩu mới" value={confirmPassword}
              onChange={(event) => change('confirmPassword', event.target.value)} error={errors.confirmPassword} disabled={isSubmitting} autoComplete="new-password" />
            <button type="submit" className="ds-btn ds-btn-primary auth-submit" disabled={isSubmitting}>{isSubmitting ? 'Đang cập nhật…' : 'Đặt lại mật khẩu'}</button>
          </form>
          <button type="button" className="auth-back-link" onClick={() => onNavigate('login')}><ArrowLeft size={16} />Quay lại đăng nhập</button>
        </> : <section className="auth-success-state" aria-live="polite">
          <span className="auth-success-icon"><CheckCircle2 size={23} /></span>
          <AuthHeader badge="CẬP NHẬT THÀNH CÔNG" title="Mật khẩu đã đổi" subtitle={apiSuccess || 'Bạn có thể dùng mật khẩu mới để đăng nhập.'} />
          <button type="button" className="ds-btn ds-btn-primary auth-submit" onClick={() => onNavigate('login')}>Đăng nhập</button>
        </section>}
      </AuthCard>
    </AuthLayout>
  );
}
