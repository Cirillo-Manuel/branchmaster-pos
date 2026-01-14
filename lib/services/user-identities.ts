import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { UserIdentity } from '@/types/membership';

/**
 * Create or update user identity
 * This is separate from company membership
 */
export const createOrUpdateUserIdentity = async (
  userId: string,
  data: {
    email: string;
    displayName: string;
    phone?: string;
  }
): Promise<UserIdentity> => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);

    const now = Timestamp.now();
    const identity: any = {
      email: data.email.trim().toLowerCase(),
      displayName: data.displayName.trim(),
      isActive: true,
      createdAt: userDoc.exists() ? userDoc.data().createdAt : now,
      updatedAt: now,
    };

    // Only include phone if it's provided (Firestore doesn't allow undefined)
    if (data.phone && data.phone.trim()) {
      identity.phone = data.phone.trim();
    }

    await setDoc(userRef, identity, { merge: true });
    return { id: userId, ...identity };
  } catch (error: any) {
    console.error('Error creating/updating user identity:', error);
    throw error;
  }
};

/**
 * Get user identity by ID
 * Tries to get from Firestore 'users' collection first, then falls back to Firebase Auth if available
 * Also tries to get email from accepted invitations if user document is missing/invalid
 */
export const getUserIdentity = async (userId: string): Promise<UserIdentity | null> => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);

    let emailFromInvitation: string | null = null;
    let displayNameFromInvitation: string | null = null;

    // If user document doesn't exist or has invalid data, try to get from accepted invitations
    if (!userDoc.exists() || !userDoc.data().email || !userDoc.data().email.includes('@')) {
      try {
        // Try to find accepted invitation that matches this userId
        // We can't directly match, but we can check if there's a pattern
        // For now, we'll search all accepted invitations and see if we can find a match
        const { collection, query, where, getDocs, limit: limitQuery } = await import('firebase/firestore');
        const invitationsRef = collection(db, 'invitations');
        
        // Get all accepted invitations (we'll filter by userId match if possible)
        // Note: This is a fallback - ideally invitations should store userId when accepted
        const invitationsQuery = query(
          invitationsRef,
          where('accepted', '==', true),
          limitQuery(1000) // Large limit to find the user
        );
        
        const invitationsSnapshot = await getDocs(invitationsQuery);
        console.log(`[getUserIdentity] Checking ${invitationsSnapshot.docs.length} accepted invitations for userId: ${userId}`);
        
        // Look for invitation that was accepted by this userId
        for (const invDoc of invitationsSnapshot.docs) {
          const invData = invDoc.data();
          // Check if this invitation was accepted by this user
          if (invData.acceptedBy === userId || invData.acceptedBy === userDoc.id) {
            emailFromInvitation = invData.email;
            console.log(`[getUserIdentity] Found email from invitation for userId ${userId}: ${emailFromInvitation}`);
            break;
          }
        }
      } catch (invError) {
        console.warn(`[getUserIdentity] Could not check invitations for userId ${userId}:`, invError);
      }
    }

    if (userDoc.exists()) {
      const userData = userDoc.data();
      // Validate that email is actually an email (contains @) and not a user ID
      const isValidEmail = userData.email && userData.email.includes('@');
      const hasValidDisplayName = userData.displayName && userData.displayName !== 'Unknown';
      
      // Use email from invitation if user document email is invalid
      const finalEmail = isValidEmail ? userData.email : (emailFromInvitation || userData.email || '');
      const finalDisplayName = hasValidDisplayName ? userData.displayName : (displayNameFromInvitation || userData.displayName || 'Unknown');
      
      // Check if we have valid essential fields
      if (finalEmail.includes('@') && finalDisplayName && finalDisplayName !== 'Unknown') {
        // Update the user document if we found better data from invitation
        if (emailFromInvitation && !isValidEmail) {
          console.log(`[getUserIdentity] Updating user document with email from invitation for userId: ${userId}`);
          try {
            await updateDoc(userRef, {
              email: emailFromInvitation,
              updatedAt: Timestamp.now(),
            });
          } catch (updateError) {
            console.warn(`[getUserIdentity] Could not update user document:`, updateError);
          }
        }
        
        return {
          id: userDoc.id,
          ...userData,
          email: finalEmail,
          displayName: finalDisplayName,
        } as UserIdentity;
      }
      
      // If email is invalid (looks like a user ID), log warning
      if (userData.email && !isValidEmail) {
        console.warn(`[getUserIdentity] User document has invalid email (looks like user ID) for userId: ${userId}, email: ${userData.email}`);
      }
      
      // If document exists but missing essential fields, try to get from Auth or invitations
      if (!isValidEmail || !hasValidDisplayName) {
        console.warn(`[getUserIdentity] User document exists but missing valid email/displayName for userId: ${userId}`);
      }
    }

    // Fallback: Try to get from Firebase Auth (only works for current user or with admin SDK)
    // For now, we'll try to get the current user's data if it matches
    try {
      const { auth } = await import('@/lib/firebase/config');
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.uid === userId) {
        // This is the current user, we can get their data from Auth
        const authData: UserIdentity = {
          id: currentUser.uid,
          email: currentUser.email || '',
          displayName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Unknown',
          isActive: true,
          createdAt: Timestamp.now(), // We don't have the actual creation time from Auth
          updatedAt: Timestamp.now(),
        };
        
        // If we have a partial document, merge with Auth data
        if (userDoc.exists()) {
          const existingData = userDoc.data();
          return {
            ...authData,
            ...existingData,
            email: authData.email || existingData.email || '',
            displayName: authData.displayName || existingData.displayName || 'Unknown',
          } as UserIdentity;
        }
        
        return authData;
      }
    } catch (authError) {
      console.warn('[getUserIdentity] Could not get data from Firebase Auth:', authError);
    }

    // If document doesn't exist, try to create one from invitation data or return null
    if (!userDoc.exists()) {
      if (emailFromInvitation) {
        // Create user document from invitation data
        console.log(`[getUserIdentity] Creating user document from invitation data for userId: ${userId}`);
        try {
          const newIdentity: any = {
            email: emailFromInvitation,
            displayName: emailFromInvitation.split('@')[0] || 'User',
            isActive: true,
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
          };
          await setDoc(userRef, newIdentity);
          return {
            id: userId,
            ...newIdentity,
          } as UserIdentity;
        } catch (createError) {
          console.warn(`[getUserIdentity] Could not create user document:`, createError);
        }
      }
      console.warn(`[getUserIdentity] User document not found for userId: ${userId}`);
      return null;
    }

    // Return partial data if document exists but is incomplete
    // But validate email - if it looks like a user ID, don't use it
    const userData = userDoc.data();
    const email = userData.email || '';
    const isValidEmail = email.includes('@');
    
    // Use email from invitation if available and user email is invalid
    const finalEmail = isValidEmail ? email : (emailFromInvitation || '');
    const finalDisplayName = (userData.displayName && userData.displayName !== 'Unknown') 
      ? userData.displayName 
      : (emailFromInvitation ? emailFromInvitation.split('@')[0] : 'Unknown');
    
    // If we found email from invitation, update the document
    if (emailFromInvitation && !isValidEmail) {
      console.log(`[getUserIdentity] Updating user document with email from invitation for userId: ${userId}`);
      try {
        await updateDoc(userRef, {
          email: emailFromInvitation,
          displayName: finalDisplayName,
          updatedAt: Timestamp.now(),
        });
      } catch (updateError) {
        console.warn(`[getUserIdentity] Could not update user document:`, updateError);
      }
    }
    
    return {
      id: userDoc.id,
      email: finalEmail || '', // Don't return invalid email (user ID)
      displayName: finalDisplayName,
      isActive: userData.isActive !== false,
      createdAt: userData.createdAt || Timestamp.now(),
      updatedAt: userData.updatedAt || Timestamp.now(),
      ...userData,
    } as UserIdentity;
  } catch (error) {
    console.error('Error getting user identity:', error);
    return null;
  }
};

/**
 * Update user identity (displayName, phone, etc.)
 */
export const updateUserIdentity = async (
  userId: string,
  updates: {
    displayName?: string;
    phone?: string;
  }
): Promise<void> => {
  try {
    const userRef = doc(db, 'users', userId);
    const updateData: any = {
      updatedAt: Timestamp.now(),
    };

    if (updates.displayName !== undefined) {
      updateData.displayName = updates.displayName.trim();
    }

    if (updates.phone !== undefined) {
      // Only set phone if it has a value (Firestore doesn't allow undefined)
      if (updates.phone && updates.phone.trim()) {
        updateData.phone = updates.phone.trim();
      } else {
        // Use deleteField() to remove the field if it's empty
        const { deleteField } = await import('firebase/firestore');
        updateData.phone = deleteField();
      }
    }

    await updateDoc(userRef, updateData);
  } catch (error: any) {
    console.error('Error updating user identity:', error);
    throw error;
  }
};

/**
 * Deactivate user identity (soft delete)
 */
export const deactivateUserIdentity = async (userId: string): Promise<void> => {
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      isActive: false,
      updatedAt: Timestamp.now(),
    });
  } catch (error: any) {
    console.error('Error deactivating user identity:', error);
    throw error;
  }
};

/**
 * Activate user identity
 */
export const activateUserIdentity = async (userId: string): Promise<void> => {
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      isActive: true,
      updatedAt: Timestamp.now(),
    });
  } catch (error: any) {
    console.error('Error activating user identity:', error);
    throw error;
  }
};

/**
 * Sync user identity from Firebase Auth
 * This is useful when the users document is missing or incomplete
 * Note: This only works for the current authenticated user
 */
export const syncUserIdentityFromAuth = async (userId: string): Promise<UserIdentity | null> => {
  try {
    const { auth } = await import('@/lib/firebase/config');
    const currentUser = auth.currentUser;
    
    // Only sync if this is the current user (we can't access other users' Auth data from client)
    if (!currentUser || currentUser.uid !== userId) {
      console.warn(`[syncUserIdentityFromAuth] Cannot sync identity for userId ${userId} - not the current user`);
      return null;
    }

    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);

    const authData: Partial<UserIdentity> = {
      email: currentUser.email || '',
      displayName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Unknown',
      isActive: true,
      updatedAt: Timestamp.now(),
    };

    // If phone is available in Auth, include it
    if (currentUser.phoneNumber) {
      authData.phone = currentUser.phoneNumber;
    }

    if (userDoc.exists()) {
      // Update existing document
      const existingData = userDoc.data();
      await updateDoc(userRef, {
        email: authData.email || existingData.email || '',
        displayName: authData.displayName || existingData.displayName || 'Unknown',
        isActive: authData.isActive !== false,
        updatedAt: Timestamp.now(),
      });
      
      return {
        id: userId,
        ...existingData,
        ...authData,
        email: authData.email || existingData.email || '',
        displayName: authData.displayName || existingData.displayName || 'Unknown',
        createdAt: existingData.createdAt || Timestamp.now(),
      } as UserIdentity;
    } else {
      // Create new document
      const newIdentity: any = {
        ...authData,
        createdAt: Timestamp.now(),
      };
      
      await setDoc(userRef, newIdentity);
      
      return {
        id: userId,
        ...newIdentity,
      } as UserIdentity;
    }
  } catch (error: any) {
    console.error('Error syncing user identity from Auth:', error);
    return null;
  }
};

