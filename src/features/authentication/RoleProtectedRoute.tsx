import { AccessDeniedPage } from './AccessDeniedPage';
import type { UserRole } from './types';
import { useAuth } from './useAuth';
import type { ReactNode } from 'react';

interface RoleProtectedRouteProps {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}

export function RoleProtectedRoute({
  allowedRoles,
  children,
}: RoleProtectedRouteProps) {
  const { role, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (!allowedRoles.includes(role)) {
    return <AccessDeniedPage requiredRoles={allowedRoles} />;
  }

  return <>{children}</>;
}
