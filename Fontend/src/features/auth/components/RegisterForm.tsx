import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Mail, UserRound } from 'lucide-react';
import { AuthCard } from './AuthCard';
import { AuthHeader } from './AuthHeader';
import { AuthInput } from './AuthInput';
import { PasswordInput } from './PasswordInput';
import { PasswordStrength } from './PasswordStrength';
import { useAuth } from '../hooks/useAuth';
import { usePasswordStrength } from '../hooks/usePasswordStrength';
import type { AuthUser, RegisterRequest } from '../types/auth.types';

export interface RegisterFormProps {
  onSuccess: (user: AuthUser) => void;
  onNavigateToLogin: () => void;
}

export function RegisterForm({ onSuccess, onNavigateToLogin }: RegisterFormProps) {
  const { isSubmitting, apiError, apiSuccess, register } = useAuth();
  const [formData, setFormData] = useState<RegisterRequest>({ fullName: '', email: '', password: '', confirmPassword: '', agreeTerms: false });
  const [errors, setErrors] = useState<{ fullName?: string; email?: string; password?: string; confirmPassword?: string; agreeTerms?: string }>({});
  const passwordStrength = usePasswordStrength(formData.password);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    const fullName = formData.fullName.trim();
    const email = formData.email.trim();
    if (fullName.length < 2 || fullName.length > 100) nextErrors.fullName = 'Họ và tên cần có từ 2 đến 100 ký tự.';
    if (!email) nextErrors.email = 'Nhập email để tạo tài khoản.';
    else if (email.length > 256 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = 'Nhập email có tên người dùng và tên miền hợp lệ.';
    if (formData.password.length < 8 || formData.password.length > 100) nextErrors.password = 'Mật khẩu cần có từ 8 đến 100 ký tự.';
    else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/.test(formData.password)) nextErrors.password = 'Thêm ít nhất một chữ hoa, một chữ thường và một chữ số.';
    if (!formData.confirmPassword) nextErrors.confirmPassword = 'Nhập lại mật khẩu để xác nhận.';
    else if (formData.password !== formData.confirmPassword) nextErrors.confirmPassword = 'Mật khẩu xác nhận chưa khớp.';
    if (!formData.agreeTerms) nextErrors.agreeTerms = 'Xác nhận bạn đồng ý với điều khoản sử dụng.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    void register({ ...formData, fullName, email }, onSuccess);
  };

  const update = (field: keyof RegisterRequest, value: string | boolean) => {
    setFormData((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  return (
    <AuthCard>
      <AuthHeader badge="BẮT ĐẦU HỌC TIẾNG TRUNG" title="Tạo tài khoản" subtitle="Đăng ký tài khoản học viên để lưu tiến độ và tiếp tục học trên các thiết bị." />
      {apiError && <div className="auth-message auth-message-error" role="alert"><AlertCircle size={17} /><span>{apiError}</span></div>}
      {apiSuccess && <div className="auth-message auth-message-success" role="status"><CheckCircle2 size={17} /><span>{apiSuccess}</span></div>}

      <form onSubmit={handleSubmit} noValidate className="auth-fields">
        <AuthInput
          id="register-fullname" label="Họ và tên" type="text" isRequired placeholder="Tên bạn muốn dùng trong lớp học"
          value={formData.fullName} onChange={(event) => update('fullName', event.target.value)} error={errors.fullName}
          iconLeft={<UserRound size={16} />} disabled={isSubmitting} autoComplete="name" maxLength={100}
        />
        <AuthInput
          id="register-email" label="Email" type="email" isRequired placeholder="ban@example.com"
          value={formData.email} onChange={(event) => update('email', event.target.value)} error={errors.email}
          iconLeft={<Mail size={16} />} disabled={isSubmitting} autoComplete="email" maxLength={256} autoCapitalize="none" spellCheck={false}
        />
        <div>
          <PasswordInput
            id="register-password" label="Mật khẩu" isRequired placeholder="Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và số"
            value={formData.password} onChange={(event) => update('password', event.target.value)} error={errors.password}
            disabled={isSubmitting} autoComplete="new-password" maxLength={100}
          />
          {formData.password && <div className="auth-password-strength"><PasswordStrength strength={passwordStrength} showChecklist /></div>}
        </div>
        <PasswordInput
          id="register-confirm-password" label="Xác nhận mật khẩu" isRequired placeholder="Nhập lại mật khẩu"
          value={formData.confirmPassword} onChange={(event) => update('confirmPassword', event.target.value)} error={errors.confirmPassword}
          disabled={isSubmitting} autoComplete="new-password" maxLength={100}
        />

        <div>
          <label className="auth-terms">
            <input type="checkbox" checked={Boolean(formData.agreeTerms)} onChange={(event) => update('agreeTerms', event.target.checked)} disabled={isSubmitting} />
            <span>Tôi đồng ý với Điều khoản dịch vụ và Chính sách bảo mật của ZhongWenHub.</span>
          </label>
          {errors.agreeTerms && <p className="ds-error-text" role="alert">{errors.agreeTerms}</p>}
        </div>

        <button type="submit" className="ds-btn ds-btn-primary auth-submit" disabled={isSubmitting}>
          <span>{isSubmitting ? 'Đang tạo tài khoản…' : 'Tạo tài khoản học viên'}</span>
          {!isSubmitting && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>

      <div className="auth-switch"><span>Đã có tài khoản?</span><button type="button" onClick={onNavigateToLogin}>Đăng nhập</button></div>
    </AuthCard>
  );
}
