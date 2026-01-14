/**
 * Client-Side RBAC Guards
 * 
 * React components and hooks for UI-level access control.
 * NOTE: These are for UX only - server-side validation is authoritative.
 */

'use client';

import { useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { UserRole } from '@/types';
import { hasPermission, canAccessBranch, canAccessCompany } from './permissions';

// ==================== TYPES ====================

interface PermissionGuardProps {
  resource: string;
  action: string;
  children: ReactNode;
  fallback?: ReactNode;
  redirectTo?: string;
}

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: ReactNode;
  fallback?: ReactNode;
  redirectTo?: string;
}

interface BranchGuardProps {
  branchId?: string | null;
  companyId?: string;
  children: ReactNode;
  fallback?: ReactNode;
  redirectTo?: string;
}

// ==================== PERMISSION GUARD ====================

/**
 * Guard component that checks if user has permission for a resource/action.
 * Hides content if permission is missing.
 */
export function PermissionGuard({
  resource,
  action,
  children,
  fallback = null,
  redirectTo,
}: PermissionGuardProps) {
  const { userProfile, loading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!loading && redirectTo && userProfile) {
      const hasAccess = hasPermission(userProfile.role, resource, action);
      if (!hasAccess) {
        router.push(redirectTo);
      }
    }
  }, [userProfile, loading, resource, action, redirectTo, router]);

  if (loading || !userProfile) {
    return null;
  }

  const hasAccess = hasPermission(userProfile.role, resource, action);

  if (!hasAccess) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

// ==================== ROLE GUARD ====================

/**
 * Guard component that checks if user has one of the allowed roles.
 */
export function RoleGuard({
  allowedRoles,
  children,
  fallback = null,
  redirectTo,
}: RoleGuardProps) {
  const { userProfile, loading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!loading && redirectTo && userProfile) {
      const hasAccess = allowedRoles.includes(userProfile.role);
      if (!hasAccess) {
        router.push(redirectTo);
      }
    }
  }, [userProfile, loading, allowedRoles, redirectTo, router]);

  if (loading || !userProfile) {
    return null;
  }

  const hasAccess = allowedRoles.includes(userProfile.role);

  if (!hasAccess) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

// ==================== BRANCH GUARD ====================

/**
 * Guard component that checks if user can access a branch.
 */
export function BranchGuard({
  branchId,
  companyId,
  children,
  fallback = null,
  redirectTo,
}: BranchGuardProps) {
  const { userProfile, loading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!loading && redirectTo && userProfile && branchId !== undefined) {
      const hasAccess = canAccessBranch(
        userProfile.role,
        userProfile.branchId,
        branchId,
        userProfile.companyId,
        companyId
      );
      if (!hasAccess) {
        router.push(redirectTo);
      }
    }
  }, [userProfile, loading, branchId, companyId, redirectTo, router]);

  if (loading || !userProfile || branchId === undefined) {
    return null;
  }

  // Also check company access
  if (companyId && !canAccessCompany(userProfile.role, userProfile.companyId, companyId)) {
    return <>{fallback}</>;
  }

  const hasAccess = canAccessBranch(
    userProfile.role,
    userProfile.branchId,
    branchId,
    userProfile.companyId,
    companyId
  );

  if (!hasAccess) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

// ==================== HOOKS ====================

/**
 * Hook to check if user has permission.
 */
export function useHasPermission(resource: string, action: string): boolean {
  const { userProfile } = useAuthStore();

  if (!userProfile) {
    return false;
  }

  return hasPermission(userProfile.role, resource, action);
}

/**
 * Hook to check if user has one of the allowed roles.
 */
export function useHasRole(allowedRoles: UserRole[]): boolean {
  const { userProfile } = useAuthStore();

  if (!userProfile) {
    return false;
  }

  return allowedRoles.includes(userProfile.role);
}

/**
 * Hook to check if user can access a branch.
 */
export function useCanAccessBranch(
  branchId: string | null | undefined,
  companyId?: string
): boolean {
  const { userProfile } = useAuthStore();

  if (!userProfile) {
    return false;
  }

  // Check company first
  if (companyId && !canAccessCompany(userProfile.role, userProfile.companyId, companyId)) {
    return false;
  }

  return canAccessBranch(
    userProfile.role,
    userProfile.branchId,
    branchId,
    userProfile.companyId,
    companyId
  );
}

/**
 * Hook to check if user can access a company.
 */
export function useCanAccessCompany(companyId: string): boolean {
  const { userProfile } = useAuthStore();

  if (!userProfile) {
    return false;
  }

  return canAccessCompany(userProfile.role, userProfile.companyId, companyId);
}

