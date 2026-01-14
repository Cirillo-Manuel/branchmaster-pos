/**
 * Clerk Authentication Utilities
 * 
 * This module provides functions to work with Clerk authentication
 * and link Clerk users to Firestore user documents using Admin SDK.
 */

import { getAdminFirestore } from '@/lib/firebase/admin';
import { User, UserRole } from '@/types';
import { getCompanyMemberByUserId } from '@/lib/services/company-members';

/**
 * Ensure user profile exists in Firestore for a Clerk user
 * This function creates a user document if it doesn't exist
 * 
 * @param clerkUserId - Clerk user ID
 * @param email - User email address
 * @returns User profile data
 */
export async function ensureUserProfile({
  clerkUserId,
  email,
  displayName,
}: {
  clerkUserId: string;
  email?: string;
  displayName?: string;
}): Promise<User> {
  const adminDb = getAdminFirestore();
  const userRef = adminDb.doc(`users/${clerkUserId}`);
  const userSnap = await userRef.get();

  if (!userSnap.exists) {
    // Create new user profile
    const { Timestamp } = await import('firebase-admin/firestore');
    const now = Timestamp.now();
    const userData = {
      email: email?.trim().toLowerCase() || '',
      displayName: displayName || email?.split('@')[0] || 'User',
      companyId: '', // Will be set when user joins a company
      role: UserRole.CASHIER, // Default role
      isActive: true,
      permissions: [],
      createdAt: now,
      updatedAt: now,
    };

    await userRef.set(userData);
    console.log('[ensureUserProfile] ✅ Created user profile for Clerk user:', clerkUserId);
    
    return {
      id: clerkUserId,
      ...userData,
    } as User;
  }

  // User exists, return existing data
  const userData = userSnap.data()!;
  return {
    id: userSnap.id,
    ...userData,
  } as User;
}

/**
 * Get user profile from Firestore (server-side only)
 * Uses Admin SDK
 */
export async function getUserProfile(clerkUserId: string): Promise<User | null> {
  try {
    const adminDb = getAdminFirestore();
    const userSnap = await adminDb.doc(`users/${clerkUserId}`).get();
    
    if (!userSnap.exists) {
      console.log('[getUserProfile] User document not found for Clerk user:', clerkUserId);
      return null;
    }

    const userData = userSnap.data()!;
    console.log('[getUserProfile] User document found:', { 
      hasCompanyId: !!userData.companyId, 
      email: userData.email 
    });
    
    // Check if user has companyId (backward compatibility)
    if (userData.companyId) {
      return {
        id: userSnap.id,
        ...userData,
      } as User;
    }

    // New system: Get company membership from companyMembers collection
    // Note: This requires the client SDK version for now
    // TODO: Implement Admin SDK version if needed
    console.log('[getUserProfile] No companyId in user document, checking companyMembers...');
    
    return {
      id: userSnap.id,
      ...userData,
    } as User;
  } catch (error: any) {
    console.error('[getUserProfile] Error fetching user profile:', error.message);
    return null;
  }
}

// Helper to map CompanyMemberRole to UserRole (for backward compatibility)
function mapCompanyMemberRoleToUserRole(role: string): UserRole {
  const roleMap: Record<string, UserRole> = {
    'OWNER': UserRole.COMPANY_ADMIN,
    'ADMIN': UserRole.COMPANY_ADMIN,
    'MANAGER': UserRole.BRANCH_MANAGER,
    'CASHIER': UserRole.CASHIER,
    'VIEWER': UserRole.CASHIER, // VIEWER doesn't exist in old UserRole, map to CASHIER
  };
  return roleMap[role] || UserRole.CASHIER;
}
