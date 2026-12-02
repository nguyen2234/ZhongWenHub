import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { AuthCard } from './AuthCard';
import { AuthHeader } from './AuthHeader';
import { AuthInput } from './AuthInput';
import { PasswordInput } from './PasswordInput';
import { useAuth } from '../hooks/useAuth';
import type { AuthUser, LoginRequest } from '../types/auth.types';

export interface LoginFormProps {
  onSuccess: (user: AuthUser) => void;
  onNavigateToRegister: () => void;
  onNavigateToForgotPassword: () => void;
}

export function LoginForm({ onSuccess, onNavigateToRegister, onNavigateToForgotPassword }: LoginFormProps) {
  const { isSubmitting, apiError, apiSuccess, login } = useAuth();
  const [formData, setFormData] = useState<LoginRequest>({ email: '', password: '', rememberMe: false });
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    const identifier = formData.email.trim();
    if (!identifier) nextErrors.email = 'Nhập email hoặc tên đăng nhập để tiếp tục.';
    else if (identifier.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) nextErrors.email = 'Email cần có tên người dùng và tên miền hợp lệ.';
    if (!formData.password) nextErrors.password = 'Nhập mật khẩu của tài khoản.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    void login({ ...formData, email: identifier }, onSuccess);
  };

  return (
    <AuthCard>
      <AuthHeader badge="TÀI KHOẢN ZHONGWENHUB" title="Đăng nhập" subtitle="Tiếp tục từ nơi bạn đã dừng lại trong hành trình học tiếng Trung." />

      {apiError && <div className="auth-message auth-message-error" role="alert"><AlertCircle size={17} /><span>{apiError}</span></div>}
      {apiSuccess && <div className="auth-message auth-message-success" role="status"><CheckCircle2 size={17} /><span>{apiSuccess}</span></div>}

      <form onSubmit={handleSubmit} noValidate className="auth-fields">
        <AuthInput
          id="login-email"
          label="Email hoặc tên đăng nhập"
          type="text"
          isRequired
          placeholder="Email hoặc tên đăng nhập"
          value={formData.email}
          onChange={(event) => {
            setFormData((previous) => ({ ...previous, email: event.target.value }));
            setErrors((previous) => ({ ...previous, email: undefined }));
          }}
          error={errors.email}
          iconLeft={<Mail size={16} />}
          disabled={isSubmitting}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />

        <div>
          <div className="auth-password-row">
            <label className="ds-label" htmlFor="login-password">Mật khẩu <span aria-hidden="true">*</span></label>
            <button type="button" className="auth-link-button" onClick={onNavigateToForgotPassword}>Quên mật khẩu?</button>
          </div>
          <PasswordInput
            id="login-password"
            label=""
            isRequired
            placeholder="Nhập mật khẩu"
            value={formData.password}
            onChange={(event) => {
              setFormData((previous) => ({ ...previous, password: event.target.value }));
              setErrors((previous) => ({ ...previous, password: undefined }));
            }}
            error={errors.password}
            disabled={isSubmitting}
            autoComplete="current-password"
          />
        </div>

        <label className="auth-checkbox">
          <input
            type="checkbox"
            checked={Boolean(formData.rememberMe)}
            onChange={(event) => setFormData((previous) => ({ ...previous, rememberMe: event.target.checked }))}
            disabled={isSubmitting}
          />
          <span>Ghi nhớ đăng nhập trên thiết bị này</span>
        </label>

        <button type="submit" className="ds-btn ds-btn-primary auth-submit" disabled={isSubmitting}>
          <span>{isSubmitting ? 'Đang xác thực…' : 'Đăng nhập'}</span>
          {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>

      <div className="auth-switch"><span>Chưa có tài khoản?</span><button type="button" onClick={onNavigateToRegister}>Tạo tài khoản học viên</button></div>
    </AuthCard>
  );
}
