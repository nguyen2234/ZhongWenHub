import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { LoginForm } from '../components/LoginForm';
import { useAuthContext } from '../context/AuthContext';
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
  const { user, isAuthenticated, isLoading } = useAuthContext();

  const existingRole =
    user?.role &&
    user.role in ROLE_DEFAULT_PATHS &&
    (!user.roles?.length || (user.roles.length === 1 && user.roles[0] === user.role))
      ? (user.role as UserRole)
      : null;

  if (!onSuccessLogin && !isLoading && isAuthenticated && existingRole) {
    return <Navigate to={ROLE_DEFAULT_PATHS[existingRole]} replace />;
  }

  const handleSuccess = (loggedInUser: AuthUser) => {
    if (onSuccessLogin) {
      onSuccessLogin(loggedInUser);
    }
    const role = loggedInUser.role as UserRole | undefined;
    const hasAmbiguousRoles =
      Array.isArray(loggedInUser.roles) &&
      loggedInUser.roles.length > 0 &&
      (loggedInUser.roles.length > 1 || loggedInUser.roles[0] !== role);
    if (!role || !(role in ROLE_DEFAULT_PATHS) || hasAmbiguousRoles) {
      routerNavigate('/login', { replace: true, state: { authError: 'Tài khoản chưa có vai trò đơn hợp lệ.' } });
      return;
    }
    const fromState = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const fromPath = fromState?.pathname && fromState.pathname.startsWith('/') && !fromState.pathname.startsWith('//')
      ? `${fromState.pathname}${fromState.search ?? ''}`
      : null;
    const rolePrefix: Record<UserRole, string> = {
      ADMIN: '/management/admin',
      CONTENT_MANAGER: '/management/content-manager',
      TEACHER: '/management/teacher',
      STUDENT: '/',
    };
    const fromIsSamePortal = role === 'STUDENT'
      ? !fromState?.pathname?.startsWith('/management')
      : Boolean(fromState?.pathname?.startsWith(rolePrefix[role]));
    const isValidFromForRole = Boolean(
      fromPath
      && !['/login', '/register', '/forgot-password', '/reset-password'].includes(fromState!.pathname!)
      && fromIsSamePortal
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

