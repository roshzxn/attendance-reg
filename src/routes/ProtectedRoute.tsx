import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AuthUser, UserRole } from '../types/auth';
import { PageLoadingSkeleton } from '../components/common/Skeleton';

type ExtendedAuthContext = ReturnType<typeof useAuth> & {
  authLoading?: boolean;
  realIsAdmin?: boolean;
};

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

interface GuestOnlyRouteProps {
  children: React.ReactNode;
}

/**
 * Determine the canonical home route for an authenticated user.
 */
export function getRoleHomePath(user: AuthUser, isRealAdmin: boolean): string {
  if (isRealAdmin || user.role === 'admin') {
    return '/admin';
  }
  if (user.role === 'faculty') {
    const defaultSubj = user.defaultSubject || (user.assignedSubjects && user.assignedSubjects[0]);
    return defaultSubj
      ? `/faculty-report?subject=${encodeURIComponent(defaultSubj)}`
      : '/faculty-report';
  }
  if (user.role === 'student') {
    return '/student-portal';
  }
  return '/attendance';
}

/**
 * Determine which role-specific login page an unauthenticated visitor should be sent to.
 */
export function getLoginPathForRoute(pathname: string, allowedRoles?: UserRole[]): string {
  if (
    pathname.startsWith('/admin') ||
    (allowedRoles && allowedRoles.length === 1 && allowedRoles[0] === 'admin')
  ) {
    return '/login/admin';
  }

  if (
    pathname.startsWith('/faculty-report') ||
    pathname.startsWith('/subject-report') ||
    (allowedRoles &&
      allowedRoles.includes('faculty') &&
      !allowedRoles.includes('cr') &&
      !allowedRoles.includes('student'))
  ) {
    return '/login/faculty';
  }

  if (
    pathname.startsWith('/student-portal') ||
    (allowedRoles &&
      allowedRoles.includes('student') &&
      !allowedRoles.includes('cr') &&
      !allowedRoles.includes('faculty'))
  ) {
    return '/login/student';
  }

  return '/login/cr';
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles }) => {
  const { user, isAuthenticated, authLoading = false, realIsAdmin } =
    useAuth() as ExtendedAuthContext;
  const location = useLocation();

  if (authLoading) {
    return <PageLoadingSkeleton />;
  }

  if (!isAuthenticated || !user) {
    const loginPath = getLoginPathForRoute(location.pathname, allowedRoles);
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  const isRealAdmin = realIsAdmin ?? user.role === 'admin';
  const hasAccess = !allowedRoles || isRealAdmin || allowedRoles.includes(user.role);

  if (!hasAccess) {
    return <Navigate to={getRoleHomePath(user, isRealAdmin)} replace />;
  }

  return <>{children}</>;
};

export const GuestOnlyRoute: React.FC<GuestOnlyRouteProps> = ({ children }) => {
  const { user, isAuthenticated, authLoading = false, realIsAdmin } =
    useAuth() as ExtendedAuthContext;

  if (authLoading) {
    return <PageLoadingSkeleton />;
  }

  if (isAuthenticated && user) {
    const isRealAdmin = realIsAdmin ?? user.role === 'admin';
    return <Navigate to={getRoleHomePath(user, isRealAdmin)} replace />;
  }

  return <>{children}</>;
};

export const HomeRoute: React.FC = () => {
  const { user, isAuthenticated, authLoading = false, realIsAdmin } =
    useAuth() as ExtendedAuthContext;

  if (authLoading) {
    return <PageLoadingSkeleton />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  const isRealAdmin = realIsAdmin ?? user.role === 'admin';
  return <Navigate to={getRoleHomePath(user, isRealAdmin)} replace />;
};
