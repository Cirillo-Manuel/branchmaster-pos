/**
 * Helper function to combine user identity with company membership
 * This creates a unified user profile object compatible with the existing User type
 * but sourced from the new architecture (users + companyMembers)
 */

import { User } from '@/types';
import { getUserIdentity } from '@/lib/services/user-identities';
import { getCompanyMember } from '@/lib/services/company-members';
import { UserRole } from '@/types';

/**
 * Convert CompanyMemberRole to UserRole for backward compatibility
 */
function mapToUserRole(memberRole: string): UserRole {
  const roleMap: Record<string, UserRole> = {
    'OWNER': UserRole.COMPANY_ADMIN,
    'ADMIN': UserRole.COMPANY_ADMIN,
    'MANAGER': UserRole.BRANCH_MANAGER,
    'CASHIER': UserRole.CASHIER,
    'VIEWER': UserRole.CASHIER, // Map VIEWER to CASHIER for backward compatibility
  };
  return roleMap[memberRole] || UserRole.CASHIER;
}

/**
 * Convert old UserRole to CompanyMemberRole for permission checks
 */
export function mapUserRoleToCompanyMemberRole(userRole: string): string {
  const roleMap: Record<string, string> = {
    'company_admin': 'ADMIN',
    'super_admin': 'ADMIN',
    'branch_manager': 'MANAGER',
    'cashier': 'CASHIER',
    'stock_clerk': 'CASHIER',
    'accountant': 'CASHIER',
  };
  return roleMap[userRole] || 'CASHIER';
}

/**
 * Get user profile with membership data
 * Combines user identity (users/{uid}) with company membership (companyMembers)
 */
export async function getUserProfileWithMembership(
  userId: string,
  companyId?: string
): Promise<User | null> {
  try {
    // Get user identity
    const identity = await getUserIdentity(userId);
    if (!identity) {
      return null;
    }

    // Get company membership
    // If companyId is provided, use it; otherwise, get the first active membership
    let membership;
    if (companyId) {
      membership = await getCompanyMember(userId, companyId);
    } else {
      // Get all active memberships and use the first one
      const { getCompanyMembers } = await import('@/lib/services/company-members');
      // We need to query by userId - let's create a helper in company-members service
      // For now, we'll use a direct query
      const { collection, query, where, getDocs, limit } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase/config');
      const membersRef = collection(db, 'companyMembers');
      const q = query(
        membersRef,
        where('userId', '==', userId),
        where('status', '==', 'active'),
        limit(1)
      );
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const memberDoc = snapshot.docs[0];
        membership = { id: memberDoc.id, ...memberDoc.data() } as any;
      }
    }

    if (!membership) {
      // User exists but has no active membership
      // Return basic profile without company info
      return {
        id: identity.id,
        email: identity.email,
        displayName: identity.displayName,
        phone: identity.phone,
        companyId: '',
        role: UserRole.CASHIER,
        isActive: identity.isActive,
        permissions: [],
        createdAt: identity.createdAt,
        updatedAt: identity.updatedAt,
      };
    }

    // Combine identity + membership
    return {
      id: identity.id,
      email: identity.email,
      displayName: identity.displayName,
      phone: identity.phone,
      companyId: membership.companyId,
      branchId: membership.branchId,
      role: mapToUserRole(membership.role),
      isActive: identity.isActive && membership.status === 'active',
      permissions: membership.permissions || [],
      createdAt: identity.createdAt,
      updatedAt: membership.updatedAt || identity.updatedAt,
    };
  } catch (error: any) {
    console.error('Error getting user profile with membership:', error);
    return null;
  }
}

