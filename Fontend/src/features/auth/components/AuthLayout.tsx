import type { ReactNode } from 'react';
import { AuthVisualPanel } from './AuthVisualPanel';
import '../auth-experience.css';
export interface AuthLayoutProps { children: ReactNode; activeRoute?: 'login' | 'register' | 'forgot-password'; onNavigate?: (route: 'login' | 'register' | 'forgot-password' | 'dashboard') => void }
export function AuthLayout({ children, onNavigate }: AuthLayoutProps) {
  return <div className="auth-split-layout"><AuthVisualPanel/><main className="auth-content-panel"><div className="auth-mobile-header"><button type="button" onClick={() => onNavigate?.('dashboard')} className="auth-brand" aria-label="Về trang chủ ZhongWenHub"><span className="auth-brand-mark">中</span><span>ZhongWenHub</span></button></div><div className="auth-form-slot">{children}</div><footer className="auth-form-footer">© ZhongWenHub</footer></main></div>;
}
