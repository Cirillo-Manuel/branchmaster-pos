/**
 * ⚠️ DEPRECATED: Email checking utilities
 * 
 * DO NOT USE THESE FUNCTIONS - Firebase Auth is no longer used
 * Clerk is the source of truth for email existence.
 * 
 * These functions are kept for reference but will fail at runtime.
 * They should be removed or replaced with Clerk equivalents.
 */

import { collection, getDocs, query, where, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

/**
 * Check if an email already exists in Firestore users collection
 * Returns true if email exists in any user document
 * 
 * ⚠️ DEPRECATED: Use Clerk API to check email existence
 */
export const emailExistsInFirestore = async (email: string): Promise<boolean> => {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const usersRef = collection(db, 'users');
    const q = query(
      usersRef,
      where('email', '==', normalizedEmail),
      limit(1)
    );
    const snapshot = await getDocs(q);
    
    // Debug: Log the result
    const exists = !snapshot.empty;
    if (exists) {
      console.warn(`[emailExistsInFirestore] Email "${normalizedEmail}" found in Firestore users collection (${snapshot.size} document(s))`);
    } else {
      console.log(`[emailExistsInFirestore] Email "${normalizedEmail}" NOT found in Firestore users collection (collection may be empty or not exist)`);
    }
    
    // If collection doesn't exist or is empty, snapshot.empty will be true
    // So !snapshot.empty will be false, which is correct
    return exists;
  } catch (error: any) {
    console.error('[emailExistsInFirestore] Error checking email:', error);
    // On error (permission denied, network issue, etc.), return false
    // This allows signup to proceed - Clerk will catch actual duplicates
    // It's better to allow signup than to block legitimate users due to check failures
    return false;
  }
};

/**
 * Check if an email has a pending invitation
 * Returns true if there's a pending invitation for this email
 */
export const emailHasPendingInvitation = async (email: string): Promise<boolean> => {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    
    // Check new system (invitations collection)
    const invitationsRef = collection(db, 'invitations');
    const newInvitationsQuery = query(
      invitationsRef,
      where('email', '==', normalizedEmail),
      where('accepted', '==', false),
      limit(1)
    );
    const newSnapshot = await getDocs(newInvitationsQuery);
    if (!newSnapshot.empty) {
      return true;
    }

    // Check old system (userInvitations collection)
    const oldInvitationsRef = collection(db, 'userInvitations');
    const oldInvitationsQuery = query(
      oldInvitationsRef,
      where('email', '==', normalizedEmail),
      where('status', '==', 'pending'),
      limit(1)
    );
    const oldSnapshot = await getDocs(oldInvitationsQuery);
    return !oldSnapshot.empty;
  } catch (error) {
    console.error('[emailHasPendingInvitation] Error checking invitations:', error);
    // On error, assume invitation exists (safer)
    return true;
  }
};

/**
 * ⚠️ DEPRECATED: emailExistsInAuth is no longer available
 * Firebase Auth has been replaced with Clerk
 */
export const emailExistsInAuth = async (email: string): Promise<boolean> => {
  console.warn('[emailExistsInAuth] DEPRECATED: Firebase Auth is no longer used. Use Clerk API instead.');
  return false;
};

/**
 * ⚠️ DEPRECATED: emailExists is no longer available
 * Firebase Auth has been replaced with Clerk
 */
export const emailExists = async (email: string): Promise<boolean> => {
  console.warn('[emailExists] DEPRECATED: Firebase Auth is no longer used. Use Clerk API instead.');
  return emailExistsInFirestore(email);
};

/**
 * ⚠️ DEPRECATED: emailExistsWithDetails is no longer available
 * Firebase Auth has been replaced with Clerk
 */
export interface EmailExistsDetails {
  exists: boolean;
  inAuth: boolean;
  inFirestore: boolean;
  locations: string[];
}

export const emailExistsWithDetails = async (email: string): Promise<EmailExistsDetails> => {
  console.warn('[emailExistsWithDetails] DEPRECATED: Firebase Auth is no longer used. Use Clerk API instead.');
  const inFirestore = await emailExistsInFirestore(email);
  return {
    exists: inFirestore,
    inAuth: false,
    inFirestore,
    locations: inFirestore ? ['Firestore users collection'] : [],
  };
};