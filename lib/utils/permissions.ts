/**
 * @deprecated This file is deprecated. Use the new RBAC system from @/lib/rbac/permissions.ts
 * 
 * Migration:
 * - Import from '@/lib/rbac/permissions' instead
 * - Use Resource and Action enums
 * - Use hasPermission() from the new system
 * 
 * This file is kept for backward compatibility but will be removed in a future version.
 */

import { UserRole, Permission } from '@/types';

/**
 * @deprecated Use ROLE_PERMISSIONS from '@/lib/rbac/permissions' instead
 */
export const rolePermissions: Record<UserRole, Permission[]> = {
  [UserRole.SUPER_ADMIN]: [
    { resource: '*', actions: ['*'] },
  ],
  [UserRole.COMPANY_ADMIN]: [
    { resource: 'company', actions: ['read', 'update'] },
    { resource: 'branches', actions: ['create', 'read', 'update', 'delete'] },
    { resource: 'users', actions: ['create', 'read', 'update', 'delete'] },
    { resource: 'products', actions: ['create', 'read', 'update', 'delete'] },
    { resource: 'inventory', actions: ['read', 'update'] },
    { resource: 'sales', actions: ['read'] },
    { resource: 'reports', actions: ['read'] },
    { resource: 'subscription', actions: ['read', 'update'] },
  ],
  [UserRole.BRANCH_MANAGER]: [
    { resource: 'branch', actions: ['read', 'update'] },
    { resource: 'products', actions: ['read'] },
    { resource: 'inventory', actions: ['read', 'update'] },
    { resource: 'sales', actions: ['read', 'void'] },
    { resource: 'reports', actions: ['read'] },
    { resource: 'staff', actions: ['read', 'update'] },
    { resource: 'transfers', actions: ['create', 'read', 'approve'] },
  ],
  [UserRole.CASHIER]: [
    { resource: 'products', actions: ['read'] },
    { resource: 'sales', actions: ['create', 'read'] },
    { resource: 'customers', actions: ['read', 'create', 'update'] },
  ],
  [UserRole.STOCK_CLERK]: [
    { resource: 'products', actions: ['read'] },
    { resource: 'inventory', actions: ['read', 'update'] },
    { resource: 'transfers', actions: ['create', 'read', 'receive'] },
    { resource: 'purchases', actions: ['create', 'read'] },
  ],
  [UserRole.ACCOUNTANT]: [
    { resource: 'sales', actions: ['read'] },
    { resource: 'reports', actions: ['read'] },
    { resource: 'financial', actions: ['read', 'update'] },
    { resource: 'expenses', actions: ['create', 'read', 'update', 'delete'] },
    { resource: 'etims', actions: ['read', 'sync'] },
  ],
};

export const hasPermission = (
  userPermissions: Permission[],
  resource: string,
  action: string
): boolean => {
  return userPermissions.some((perm) => {
    // Check for wildcard resource
    if (perm.resource === '*' && perm.actions.includes('*')) {
      return true;
    }
    
    // Check for exact resource match or wildcard
    const resourceMatch =
      perm.resource === resource || perm.resource === '*';
    
    // Check for action match or wildcard
    const actionMatch =
      perm.actions.includes(action) || perm.actions.includes('*');
    
    return resourceMatch && actionMatch;
  });
};

export const checkPermission = (
  userRole: UserRole,
  resource: string,
  action: string
): boolean => {
  const permissions = rolePermissions[userRole] || [];
  return hasPermission(permissions, resource, action);
};

