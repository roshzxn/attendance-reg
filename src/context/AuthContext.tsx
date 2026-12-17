import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AuthUser, LoginResult, UserRole } from '../types/auth';
import {
  verifyCurrentSession,
  isAuthLoginInProgress,
  loginStudent,
  loginCR,
  loginAdmin,
  loginFaculty,
  logoutUser,
} from '../services/authService';
import { syncOfflineQueueNow } from '../services/offlineSyncService';

export interface AuthContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  isAuthenticated: boolean;
  realIsAdmin: boolean;
  effectiveRole: UserRole | null;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  isAdmin: boolean;
  isCR: boolean;
  isFaculty: boolean;
  isStudent: boolean;
  loginAsStudent: (identifier: string, pass: string) => Promise<LoginResult>;
  loginAsCR: (identifier: string, pass: string) => Promise<LoginResult>;
  loginAsFaculty: (identifier: string, pass: string) => Promise<LoginResult>;
  loginAsAdmin: (identifier: string, pass: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [previewRoleState, setPreviewRoleState] = useState<UserRole | null>(null);

  useEffect(() => {
    let mounted = true;

    const bootstrapSession = async () => {
      try {
        const verified = await verifyCurrentSession();
        if (mounted) {
          setUser(verified);
        }
      } finally {
        if (mounted) {
          setAuthLoading(false);
        }
      }
    };

    bootstrapSession();

    if (!isSupabaseConfigured()) {
      return () => {
        mounted = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!mounted) return;

      if (event === 'SIGNED_OUT') {
        setUser(null);
        setPreviewRoleState(null);
        setAuthLoading(false);
        return;
      }

      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') &&
        !isAuthLoginInProgress()
      ) {
        verifyCurrentSession().then((verified) => {
          if (!mounted) return;
          setUser(verified);
          if (!verified || verified.role !== 'admin') {
            setPreviewRoleState(null);
          }
          setAuthLoading(false);
        });
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleLoginStudent = useCallback(
    async (id: string, pass: string): Promise<LoginResult> => {
      const result = await loginStudent(id, pass);
      if (result.success && result.user) {
        setPreviewRoleState(null);
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const handleLoginCR = useCallback(
    async (id: string, pass: string): Promise<LoginResult> => {
      const result = await loginCR(id, pass);
      if (result.success && result.user) {
        setPreviewRoleState(null);
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const handleLoginFaculty = useCallback(
    async (id: string, pass: string): Promise<LoginResult> => {
      const result = await loginFaculty(id, pass);
      if (result.success && result.user) {
        setPreviewRoleState(null);
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const handleLoginAdmin = useCallback(
    async (id: string, pass: string): Promise<LoginResult> => {
      const result = await loginAdmin(id, pass);
      if (result.success && result.user) {
        setPreviewRoleState(null);
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const handleLogout = useCallback(async () => {
    setPreviewRoleState(null);
    setUser(null);
    await logoutUser();
  }, []);

  // Flush any queued offline attendance rows as soon as an admin/CR session becomes active
  useEffect(() => {
    if (user && (user.role === 'admin' || user.role === 'cr')) {
      void syncOfflineQueueNow();
    }
  }, [user?.id, user?.role]);

  const realIsAdmin = user?.role === 'admin';

  const setPreviewRole = useCallback(
    (role: UserRole | null) => {
      if (!realIsAdmin) {
        setPreviewRoleState(null);
        return;
      }
      setPreviewRoleState(role === 'admin' ? null : role);
    },
    [realIsAdmin]
  );

  const previewRole = realIsAdmin ? previewRoleState : null;
  const effectiveRole: UserRole | null = user ? previewRole ?? user.role : null;

  const value: AuthContextValue = {
    user,
    authLoading,
    isAuthenticated: Boolean(user),
    realIsAdmin,
    effectiveRole,
    previewRole,
    setPreviewRole,
    isAdmin: effectiveRole === 'admin',
    isCR: effectiveRole === 'cr' || effectiveRole === 'admin',
    isFaculty: effectiveRole === 'faculty',
    isStudent: effectiveRole === 'student',
    loginAsStudent: handleLoginStudent,
    loginAsCR: handleLoginCR,
    loginAsFaculty: handleLoginFaculty,
    loginAsAdmin: handleLoginAdmin,
    logout: handleLogout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
