import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AuthVisualPanel } from './AuthVisualPanel';
import '../auth-experience.css';

export interface AuthLayoutProps {
  children: ReactNode;
  activeRoute?: 'login' | 'register' | 'forgot-password';
  onNavigate?: (route: 'login' | 'register' | 'forgot-password' | 'dashboard') => void;
}

export function AuthLayout({ children, onNavigate }: AuthLayoutProps) {
  return (
    <div className="auth-split-layout">
      <AuthVisualPanel />
      <main className="auth-content-panel">
        <header className="auth-mobile-header">
          <Link to="/login" onClick={() => onNavigate?.('login')} className="auth-brand" aria-label="ZhongWenHub — trang đăng nhập">
            <span className="auth-brand-mark" aria-hidden="true">中</span>
            <span>ZhongWenHub</span>
          </Link>
        </header>
        <div className="auth-form-slot">{children}</div>
        <footer className="auth-form-footer">Học tiếng Trung, theo nhịp của bạn</footer>
      </main>
    </div>
  );
}
