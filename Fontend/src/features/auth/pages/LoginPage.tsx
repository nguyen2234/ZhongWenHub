import { useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { LoginForm } from '../components/LoginForm';
import type { AuthUser } from '../types/auth.types';
import type { UserRole } from '../../../types/roles';
import { ROLE_DEFAULT_PATHS } from '../../../types/roles';

export interface LoginPageProps {
  onSuccessLogin?: (user: AuthUser) => void;
  onNavigate?: (route: 'login' | 'register' | 'forgot-password' | 'dashboard' | 'onboarding') => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onSuccessLogin,
  onNavigate,
}) => {
  const routerNavigate = useNavigate();
  const location = useLocation();

  const handleSuccess = (user: AuthUser) => {
    if (onSuccessLogin) {
      onSuccessLogin(user);
    }
    const role = user.role as UserRole | undefined;
    if (!role || !(role in ROLE_DEFAULT_PATHS)) {
      routerNavigate('/login', { replace: true, state: { authError: 'Tài khoản chưa có vai trò hợp lệ.' } });
      return;
    }
    const fromState = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const fromPath = fromState?.pathname && fromState.pathname.startsWith('/') && !fromState.pathname.startsWith('//')
      ? `${fromState.pathname}${fromState.search ?? ''}`
      : null;
    const isValidFromForRole = Boolean(
      fromPath
      && !['/login', '/register', '/forgot-password', '/reset-password'].includes(fromState!.pathname!)
      && (role !== 'STUDENT' || !fromState!.pathname!.startsWith('/management'))
    );
    const targetPath = isValidFromForRole ? fromPath! : ROLE_DEFAULT_PATHS[role];
    if (onNavigate && !targetPath.startsWith('/management')) {
      onNavigate('dashboard');
    } else {
      routerNavigate(targetPath, { replace: true });
    }
  };

  const handleNav = onNavigate ?? ((r) => routerNavigate(`/${r}`));

  return (
    <AuthLayout
      activeRoute="login"
      onNavigate={(r) => handleNav(r)}
    >
      <LoginForm
        onSuccess={handleSuccess}
        onNavigateToRegister={() => handleNav('register')}
        onNavigateToForgotPassword={() => handleNav('forgot-password')}
      />
    </AuthLayout>
  );
};

