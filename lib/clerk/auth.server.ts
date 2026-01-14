/**
 * Clerk Authentication Utilities (SERVER-ONLY)
 * 
 * ⚠️ CRITICAL: This file must NEVER be imported in client components
 * 
 * This module provides server-side functions to work with Clerk authentication
 * and link Clerk users to Firestore user documents using Admin SDK.
 */

import { getAdminFirestore } from '@/lib/firebase/admin';
import { UserRole } from '@/types';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * Ensure user profile exists in Firestore for a Clerk user
 * This function creates a user document if it doesn't exist
 * 
 * @param clerkUserId - Clerk user ID
 * @param email - User email address
 * @param displayName - User display name
 */
export async function ensureUserProfileServer({
  clerkUserId,
  email,
  displayName,
}: {
  clerkUserId: string;
  email?: string;
  displayName?: string;
}): Promise<void> {
  const adminDb = getAdminFirestore();
  const userRef = adminDb.doc(`users/${clerkUserId}`);
  const userSnap = await userRef.get();

  if (!userSnap.exists) {
    // Create new user profile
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
    console.log('[ensureUserProfileServer] ✅ Created user profile for Clerk user:', clerkUserId);
  } else {
    // User exists, update email/displayName if provided
    if (email || displayName) {
      const updateData: any = {
        updatedAt: Timestamp.now(),
      };
      if (email) {
        updateData.email = email.trim().toLowerCase();
      }
      if (displayName) {
        updateData.displayName = displayName;
      }
      await userRef.update(updateData);
      console.log('[ensureUserProfileServer] ✅ Updated user profile for Clerk user:', clerkUserId);
    }
  }
}
