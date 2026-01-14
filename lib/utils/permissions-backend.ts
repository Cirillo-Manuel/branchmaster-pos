/**
 * Backend Permission Checking Utilities
 * 
 * These functions are used in API routes to enforce permissions.
 * NEVER trust frontend role/permission checks - always validate on the backend.
 */

import {
  CompanyMemberRole,
  Permission,
  hasPermission,
  getRolePermissions,
  ROLE_PERMISSIONS,
} from '@/types/membership';

/**
 * Check if a role can perform a specific action
 */
export function roleCanPerform(role: CompanyMemberRole, requiredPermission: Permission): boolean {
  const rolePermissions = getRolePermissions(role);
  return hasPermission(rolePermissions, requiredPermission);
}

/**
 * Check if a role can manage another role
 * OWNER can manage all
 * ADMIN can manage MANAGER, CASHIER, VIEWER
 * MANAGER can manage CASHIER, VIEWER (within their branch)
 * CASHIER and VIEWER cannot manage anyone
 */
export function canManageRole(
  managerRole: CompanyMemberRole,
  targetRole: CompanyMemberRole
): boolean {
  // OWNER can manage everyone (except themselves - must be handled separately)
  if (managerRole === CompanyMemberRole.OWNER) {
    return true;
  }

  // ADMIN can manage MANAGER, CASHIER, VIEWER (not OWNER, not ADMIN)
  if (managerRole === CompanyMemberRole.ADMIN) {
    return [
      CompanyMemberRole.MANAGER,
      CompanyMemberRole.CASHIER,
      CompanyMemberRole.VIEWER,
    ].includes(targetRole);
  }

  // MANAGER can manage CASHIER, VIEWER (within their branch)
  if (managerRole === CompanyMemberRole.MANAGER) {
    return [CompanyMemberRole.CASHIER, CompanyMemberRole.VIEWER].includes(targetRole);
  }

  // CASHIER and VIEWER cannot manage anyone
  return false;
}

/**
 * Check if a role can invite users
 */
export function canInviteUsers(role: CompanyMemberRole): boolean {
  return [
    CompanyMemberRole.OWNER,
    CompanyMemberRole.ADMIN,
  ].includes(role);
}

/**
 * Check if a role can suspend/activate users
 */
export function canSuspendUsers(role: CompanyMemberRole): boolean {
  return [
    CompanyMemberRole.OWNER,
    CompanyMemberRole.ADMIN,
  ].includes(role);
}

/**
 * Check if a role can remove users
 */
export function canRemoveUsers(role: CompanyMemberRole): boolean {
  return [
    CompanyMemberRole.OWNER,
    CompanyMemberRole.ADMIN,
  ].includes(role);
}

/**
 * Check if a role can edit company settings
 */
export function canEditCompanySettings(role: CompanyMemberRole): boolean {
  return [
    CompanyMemberRole.OWNER,
    CompanyMemberRole.ADMIN,
  ].includes(role);
}

/**
 * Get the highest role that a manager can assign
 * Returns null if manager cannot assign any roles
 */
export function getMaxAssignableRole(managerRole: CompanyMemberRole): CompanyMemberRole | null {
  if (managerRole === CompanyMemberRole.OWNER) {
    return CompanyMemberRole.ADMIN; // OWNER can assign up to ADMIN
  }
  if (managerRole === CompanyMemberRole.ADMIN) {
    return CompanyMemberRole.MANAGER; // ADMIN can assign up to MANAGER
  }
  if (managerRole === CompanyMemberRole.MANAGER) {
    return CompanyMemberRole.CASHIER; // MANAGER can assign up to CASHIER
  }
  return null; // CASHIER and VIEWER cannot assign roles
}

