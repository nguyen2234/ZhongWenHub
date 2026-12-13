import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { AuthUser, LoginRequest, RegisterRequest, AuthResponse } from '../types/auth.types';
import { authService } from '../services/authService';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import { managementAuthService } from '../../../management/shared/services/management-auth.service';
import type { UserRole } from '../../../types/roles';

export interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (req: LoginRequest) => Promise<AuthResponse>;
  register: (req: RegisterRequest) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
  updateUser: (updated: Partial<AuthUser>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // Ignore a startup refresh that finishes after an interactive login/logout.
  const sessionChangeRef = useRef(0);

  const syncManagementSession = useCallback((authUser: AuthUser | null) => {
    if (!authUser) {
      managementAuthService.clearSession();
      return;
    }

    const primaryRole = authUser.role as UserRole;

    managementAuthService.setSession({
      id: authUser.id,
      name: authUser.fullName,
      email: authUser.email,
      role: primaryRole,
      permissions: [],
      avatarUrl: authUser.avatarUrl,
    });
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const currentUser = await authService.getCurrentUser();
      if (currentUser) {
        setUser(currentUser);
        syncManagementSession(currentUser);
        return currentUser;
      } else {
        setUser(null);
        syncManagementSession(null);
        return null;
      }
    } catch {
      setUser(null);
      syncManagementSession(null);
      return null;
    }
  }, [syncManagementSession]);

  useEffect(() => {
    let mounted = true;

    async function initSession() {
      const initialSessionChange = sessionChangeRef.current;
      try {
        const currentUser = await authService.getCurrentUser();
        if (mounted && sessionChangeRef.current === initialSessionChange) {
          if (currentUser) {
            setUser(currentUser);
            syncManagementSession(currentUser);
          } else {
            setUser(null);
            syncManagementSession(null);
          }
        }
      } catch {
        if (mounted && sessionChangeRef.current === initialSessionChange) {
          setUser(null);
          syncManagementSession(null);
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    initSession();

    // Listen to token expiration callbacks
    const unsubscribe = authTokenService.onExpired(() => {
      if (mounted) {
        setUser(null);
        syncManagementSession(null);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [syncManagementSession]);

  const login = useCallback(
    async (req: LoginRequest): Promise<AuthResponse> => {
      sessionChangeRef.current += 1;
      const res = await authService.login(req);
      if (res.success && res.user) {
        setUser(res.user);
        syncManagementSession(res.user);
      }
      return res;
    },
    [syncManagementSession]
  );

  const register = useCallback(
    async (req: RegisterRequest): Promise<AuthResponse> => {
      sessionChangeRef.current += 1;
      const res = await authService.register(req);
      if (res.success && res.user) {
        setUser(res.user);
        syncManagementSession(res.user);
      }
      return res;
    },
    [syncManagementSession]
  );

  const logout = useCallback(async (): Promise<void> => {
    sessionChangeRef.current += 1;
    try {
      await authService.logout();
    } finally {
      setUser(null);
      syncManagementSession(null);
    }
  }, [syncManagementSession]);

  const updateUser = useCallback(
    (updated: Partial<AuthUser>) => {
      setUser((prev) => {
        if (!prev) return null;
        const next = { ...prev, ...updated };
        syncManagementSession(next);
        return next;
      });
    },
    [syncManagementSession]
  );

  const value: AuthContextType = {
    user,
    isAuthenticated: Boolean(user && authTokenService.isAuthenticated()),
    isLoading,
    login,
    register,
    logout,
    refreshUser,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuthContext(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      user: null,
      isAuthenticated: false,
      isLoading: false,
      login: async (req: LoginRequest) => authService.login(req),
      register: async (req: RegisterRequest) => authService.register(req),
      logout: async () => authService.logout(),
      refreshUser: async () => authService.getCurrentUser(),
      updateUser: () => {},
    };
  }
  return context;
}
