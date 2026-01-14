import { Timestamp } from 'firebase/firestore';

/**
 * User Identity (Firebase Auth + minimal profile)
 * This is separate from company membership
 */
export interface UserIdentity {
  id: string; // Firebase Auth UID
  email: string;
  displayName: string;
  phone?: string;
  isActive: boolean; // Account active/deactivated
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Company Member Role
 * OWNER: Company creator, full access
 * ADMIN: User management, settings, reports
 * MANAGER: Inventory, sales, staff management
 * CASHIER: Sales operations only
 * VIEWER: Read-only access
 */
export enum CompanyMemberRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  CASHIER = 'CASHIER',
  VIEWER = 'VIEWER',
}

/**
 * Company Membership Status
 */
export enum MembershipStatus {
  PENDING = 'pending', // Invitation sent, not yet accepted
  ACTIVE = 'active', // Active member
  SUSPENDED = 'suspended', // Temporarily disabled
}

/**
 * Company Membership
 * Links a User (identity) to a Company with role and permissions
 */
export interface CompanyMember {
  id: string; // Document ID
  userId: string; // Reference to users/{uid}
  companyId: string; // Reference to companies/{companyId}
  branchId?: string; // Reference to branches/{branchId}, null for company-wide access
  role: CompanyMemberRole;
  permissions: string[]; // Granular permissions array
  status: MembershipStatus;
  invitedBy?: string; // User ID who sent invitation
  invitedAt?: Timestamp;
  joinedAt?: Timestamp; // When invitation was accepted
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * User Invitation
 * Tokenized, expiring invitations for onboarding
 */
export interface UserInvitation {
  id: string; // Document ID (usually the token)
  token: string; // Secure, one-time use token
  email: string; // Invited email address
  companyId: string;
  branchId?: string;
  role: CompanyMemberRole;
  invitedBy: string; // User ID who sent invitation
  expiresAt: Timestamp; // Invitation expiry (24-72 hours)
  accepted: boolean; // Whether invitation was accepted
  acceptedAt?: Timestamp;
  acceptedBy?: string; // User ID who accepted (if accepted)
  createdAt: Timestamp;
}

/**
 * Permission string format: "resource:action"
 * Examples:
 * - "users:create"
 * - "users:edit"
 * - "inventory:edit"
 * - "sales:view"
 * - "reports:view"
 * - "*" (wildcard for all permissions)
 */
export type Permission = string;

/**
 * Role-based permission mapping
 * Backend-enforced, never trust frontend
 */
export const ROLE_PERMISSIONS: Record<CompanyMemberRole, Permission[]> = {
  [CompanyMemberRole.OWNER]: ['*'], // Full access
  [CompanyMemberRole.ADMIN]: [
    'users:create',
    'users:edit',
    'users:view',
    'users:suspend',
    'users:remove',
    'settings:edit',
    'reports:view',
    'inventory:view',
    'sales:view',
    'branches:view',
    'branches:edit',
  ],
  [CompanyMemberRole.MANAGER]: [
    'inventory:edit',
    'inventory:view',
    'sales:view',
    'sales:edit',
    'staff:view',
    'reports:view',
    'branches:view',
  ],
  [CompanyMemberRole.CASHIER]: [
    'sales:create',
    'sales:view',
    'products:view',
    'customers:view',
    'customers:create',
  ],
  [CompanyMemberRole.VIEWER]: [
    'reports:view',
    'sales:view',
    'inventory:view',
    'products:view',
  ],
};

/**
 * Check if a permission string matches a required permission
 * Supports wildcard (*) and exact matches
 */
export function hasPermission(
  userPermissions: Permission[],
  requiredPermission: Permission
): boolean {
  // If user has wildcard, they have all permissions
  if (userPermissions.includes('*')) {
    return true;
  }

  // Exact match
  if (userPermissions.includes(requiredPermission)) {
    return true;
  }

  // Check for resource-level wildcard (e.g., "users:*" matches "users:create")
  const [resource, action] = requiredPermission.split(':');
  if (resource && action) {
    const resourceWildcard = `${resource}:*`;
    if (userPermissions.includes(resourceWildcard)) {
      return true;
    }
  }

  return false;
}

/**
 * Get permissions for a role
 */
export function getRolePermissions(role: CompanyMemberRole): Permission[] {
  return ROLE_PERMISSIONS[role] || [];
}

