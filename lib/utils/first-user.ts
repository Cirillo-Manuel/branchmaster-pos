/**
 * Utility functions to check if this is the first user/company in the system
 * Used to determine if public signup should be allowed
 */

import { collection, getDocs, query, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

/**
 * Check if there are any existing companies in the system
 * Returns true if this is the first company (no companies exist)
 */
export const isFirstCompany = async (): Promise<boolean> => {
  try {
    const companiesRef = collection(db, 'companies');
    const snapshot = await getDocs(query(companiesRef, limit(1)));
    return snapshot.empty;
  } catch (error) {
    console.error('[isFirstCompany] Error checking for existing companies:', error);
    // On error, assume not first (safer - prevents accidental first user creation)
    return false;
  }
};

/**
 * Check if there are any existing users in the system
 * Returns true if this is the first user (no users exist)
 */
export const isFirstUser = async (): Promise<boolean> => {
  try {
    const usersRef = collection(db, 'users');
    const snapshot = await getDocs(query(usersRef, limit(1)));
    return snapshot.empty;
  } catch (error) {
    console.error('[isFirstUser] Error checking for existing users:', error);
    // On error, assume not first (safer - prevents accidental first user creation)
    return false;
  }
};

/**
 * Check if public signup should be allowed
 * Public signup is only allowed if there are no companies in the system
 */
export const isPublicSignupAllowed = async (): Promise<boolean> => {
  return await isFirstCompany();
};

