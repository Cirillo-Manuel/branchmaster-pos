import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  Timestamp,
  deleteDoc,
  runTransaction,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { User, UserRole } from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';

export interface UserInvitation {
  id: string;
  email: string;
  companyId: string;
  branchId?: string;
  role: UserRole;
  invitedBy: string; // User ID
  invitationToken: string;
  status: 'pending' | 'accepted' | 'expired' | 'cancelled';
  expiresAt: Timestamp;
  createdAt: Timestamp;
  acceptedAt?: Timestamp;
  // Email tracking fields (optional, added by API route)
  emailSent?: boolean;
  emailSentAt?: Timestamp;
  emailError?: string | null;
}

// Get all users for a company
export const getCompanyUsers = async (companyId: string): Promise<User[]> => {
  try {
    console.log('[getCompanyUsers] Fetching users for companyId:', companyId);
    const usersRef = collection(db, 'users');
    
    // Query without orderBy to avoid index issues
    const q = query(
      usersRef,
      where('companyId', '==', companyId)
    );

    const snapshot = await getDocs(q);
    console.log('[getCompanyUsers] Query returned', snapshot.docs.length, 'documents');
    
    const users = snapshot.docs.map((doc) => {
      const data = doc.data();
      console.log('[getCompanyUsers] User doc:', doc.id, {
        email: data.email,
        displayName: data.displayName,
        role: data.role,
        companyId: data.companyId,
        isActive: data.isActive,
        createdAt: data.createdAt?.toDate?.() || data.createdAt,
      });
      return {
        id: doc.id,
        ...data,
      } as User;
    });

    console.log('[getCompanyUsers] ✅ Returning', users.length, 'users');
    return users;
  } catch (error: any) {
    console.error('[getCompanyUsers] ❌ Error:', error);
    console.error('[getCompanyUsers] Error code:', error.code);
    console.error('[getCompanyUsers] Error message:', error.message);
    return [];
  }
};

// Get user by ID
export const getUser = async (userId: string): Promise<User | null> => {
  try {
    const userDoc = await getDoc(doc(db, 'users', userId));
    if (userDoc.exists()) {
      return { id: userDoc.id, ...userDoc.data() } as User;
    }
    return null;
  } catch (error) {
    console.error('Error getting user:', error);
    return null;
  }
};

// Update user
export const updateUser = async (
  userId: string,
  updates: Partial<Omit<User, 'id' | 'createdAt' | 'companyId'>>
): Promise<void> => {
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      ...updates,
      updatedAt: Timestamp.now(),
    });
  } catch (error: any) {
    console.error('Error updating user:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'users',
        docId: userId,
        data: updates,
      });
    }

    throw error;
  }
};

// Delete user (soft delete by setting isActive to false)
export const deleteUser = async (userId: string): Promise<void> => {
  try {
    await updateUser(userId, { isActive: false });
  } catch (error) {
    console.error('Error deleting user:', error);
    throw error;
  }
};

// Update user role via API route (server-side)
// NOTE: This function calls a server API route that uses Clerk for authentication
export const updateUserRole = async (userId: string, role: UserRole): Promise<void> => {
  try {
    // Call the API route (Clerk authentication handled server-side)
    const response = await fetch(`/api/v2/members/${userId}/role`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ role }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to update user role');
    }
  } catch (error: any) {
    console.error('Error updating user role:', error);
    throw error;
  }
};

// Create user invitation via API route (server-side)
// NOTE: This function calls a server API route that uses Clerk for authentication
export const createUserInvitation = async (
  email: string,
  companyId: string,
  role: UserRole,
  branchId: string | undefined,
  invitedBy: string
): Promise<string> => {
  try {
    // Call the API route (Clerk authentication handled server-side)
    const response = await fetch('/api/v2/invitations/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        companyId,
        role,
        branchId: branchId || null,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to create invitation');
    }

    return data.invitationId || data.id;
  } catch (error: any) {
    console.error('Error creating user invitation:', error);
    throw error;
  }
};

// Get invitation by token
export const getInvitationByToken = async (
  token: string
): Promise<UserInvitation | null> => {
  try {
    const invitationsRef = collection(db, 'userInvitations');
    const q = query(
      invitationsRef,
      where('invitationToken', '==', token),
      where('status', '==', 'pending')
    );

    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      return null;
    }

    const invitationDoc = snapshot.docs[0];
    const invitation = { id: invitationDoc.id, ...invitationDoc.data() } as UserInvitation;

    // Check if expired
    if (invitation.expiresAt.toMillis() < Date.now()) {
      await updateInvitationStatus(invitation.id, 'expired');
      return null;
    }

    return invitation;
  } catch (error) {
    console.error('Error getting invitation:', error);
    return null;
  }
};

// Update invitation status
export const updateInvitationStatus = async (
  invitationId: string,
  status: UserInvitation['status']
): Promise<void> => {
  try {
    const invitationRef = doc(db, 'userInvitations', invitationId);
    const updates: any = {
      status,
      updatedAt: Timestamp.now(),
    };

    if (status === 'accepted') {
      updates.acceptedAt = Timestamp.now();
    }

    await updateDoc(invitationRef, updates);
  } catch (error: any) {
    console.error('Error updating invitation status:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'userInvitations',
        docId: invitationId,
        data: updates,
      });
    }

    throw error;
  }
};

// Cancel invitation
export const cancelInvitation = async (invitationId: string): Promise<void> => {
  try {
    await updateInvitationStatus(invitationId, 'cancelled');
  } catch (error) {
    console.error('Error cancelling invitation:', error);
    throw error;
  }
};

// Get all invitations for a company
export const getCompanyInvitations = async (
  companyId: string
): Promise<UserInvitation[]> => {
  try {
    const invitationsRef = collection(db, 'userInvitations');
    const q = query(
      invitationsRef,
      where('companyId', '==', companyId),
      where('status', '==', 'pending'),
      orderBy('createdAt', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as UserInvitation[];
  } catch (error) {
    console.error('Error getting company invitations:', error);
    return [];
  }
};
