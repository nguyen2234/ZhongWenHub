import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail, Send } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { AuthCard } from '../components/AuthCard';
import { AuthHeader } from '../components/AuthHeader';
import { AuthInput } from '../components/AuthInput';
import { useAuth } from '../hooks/useAuth';

export interface ForgotPasswordPageProps {
  onNavigate?: (route: 'login' | 'register' | 'forgot-password' | 'dashboard') => void;
}

export function ForgotPasswordPage({ onNavigate: customNav }: ForgotPasswordPageProps) {
  const navigate = useNavigate();
  const onNavigate = customNav ?? ((route: string) => navigate(`/${route}`));
  const { isSubmitting, apiError, apiSuccess, forgotPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailError('Nhập địa chỉ email có tên người dùng và tên miền hợp lệ.');
      return;
    }
    setEmailError(undefined);
    void forgotPassword(cleanEmail, () => setSubmittedEmail(cleanEmail));
  };

  return (
    <AuthLayout activeRoute="forgot-password" onNavigate={onNavigate}>
      <AuthCard>
        {!submittedEmail ? <>
          <AuthHeader badge="KHÔI PHỤC TÀI KHOẢN" title="Quên mật khẩu" subtitle="Nhập email đã đăng ký. Nếu tài khoản tồn tại, Backend sẽ gửi hướng dẫn đặt lại mật khẩu." />
          {apiError && <div className="auth-message auth-message-error" role="alert"><AlertCircle size={17} /><span>{apiError}</span></div>}
          <form onSubmit={handleSubmit} noValidate className="auth-fields">
            <AuthInput id="forgot-email" label="Email tài khoản" type="email" isRequired placeholder="ban@example.com" value={email}
              onChange={(event) => { setEmail(event.target.value); setEmailError(undefined); }} error={emailError}
              iconLeft={<Mail size={16} />} disabled={isSubmitting} autoComplete="email" autoCapitalize="none" spellCheck={false} />
            <button type="submit" className="ds-btn ds-btn-primary auth-submit" disabled={isSubmitting}>
              <span>{isSubmitting ? 'Đang gửi yêu cầu…' : 'Gửi hướng dẫn'}</span>{!isSubmitting && <Send size={16} aria-hidden="true" />}
            </button>
          </form>
          <button className="auth-back-link" type="button" onClick={() => onNavigate('login')}><ArrowLeft size={16} />Quay lại đăng nhập</button>
        </> : <section className="auth-success-state" aria-live="polite">
          <span className="auth-success-icon"><CheckCircle2 size={23} /></span>
          <AuthHeader badge="YÊU CẦU ĐÃ GỬI" title="Kiểm tra hộp thư" subtitle={apiSuccess || `Nếu ${submittedEmail} đã đăng ký, hướng dẫn khôi phục sẽ được gửi đến địa chỉ này.`} />
          <div className="auth-actions">
            <button type="button" className="ds-btn ds-btn-primary auth-submit" onClick={() => onNavigate('login')}>Quay lại đăng nhập</button>
            <button type="button" className="ds-btn ds-btn-outline" onClick={() => { setSubmittedEmail(null); setEmail(''); }}>Dùng email khác</button>
          </div>
        </section>}
      </AuthCard>
    </AuthLayout>
  );
}
