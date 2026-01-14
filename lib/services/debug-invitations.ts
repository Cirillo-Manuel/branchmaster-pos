/**
 * Debug utility to find invitations by email
 * This helps identify why invitations aren't showing in the list
 */
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

export const debugFindInvitationByEmail = async (
  email: string,
  companyId: string
): Promise<any[]> => {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    
    // Check new system (invitations collection)
    const invitationsRef = collection(db, 'invitations');
    const q = query(
      invitationsRef,
      where('email', '==', normalizedEmail),
      where('companyId', '==', companyId)
    );
    const snapshot = await getDocs(q);
    
    const results = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        collection: 'invitations',
        email: data.email,
        companyId: data.companyId,
        accepted: data.accepted,
        acceptedType: typeof data.accepted,
        expiresAt: data.expiresAt,
        createdAt: data.createdAt,
        token: data.token,
        docId: doc.id,
        rawData: data,
      };
    });
    
    console.log(`[debugFindInvitationByEmail] Found ${results.length} invitations for ${normalizedEmail} in company ${companyId}:`, results);
    return results;
  } catch (error: any) {
    console.error('[debugFindInvitationByEmail] Error:', error);
    return [];
  }
};

/**
 * Debug: Get all invitations for a company
 */
export const debugGetAllInvitations = async (companyId: string): Promise<any[]> => {
  try {
    const invitationsRef = collection(db, 'invitations');
    const q = query(
      invitationsRef,
      where('companyId', '==', companyId)
    );
    const snapshot = await getDocs(q);
    
    const results = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        email: data.email,
        companyId: data.companyId,
        accepted: data.accepted,
        acceptedType: typeof data.accepted,
        expiresAt: data.expiresAt?.toMillis?.() || data.expiresAt,
        createdAt: data.createdAt?.toMillis?.() || data.createdAt,
        token: data.token,
        docId: doc.id,
        role: data.role,
        branchId: data.branchId,
        rawData: data,
      };
    });
    
    console.log(`[debugGetAllInvitations] Found ${results.length} total invitations for company ${companyId}:`, results);
    return results;
  } catch (error: any) {
    console.error('[debugGetAllInvitations] Error:', error);
    if (error.code === 'failed-precondition') {
      console.error('[debugGetAllInvitations] Firestore index required! Error:', error.message);
    }
    return [];
  }
};

/**
 * Debug: Get invitation by token (document ID)
 */
export const debugGetInvitationByToken = async (token: string): Promise<any | null> => {
  try {
    const invitationRef = doc(db, 'invitations', token);
    const invitationDoc = await getDoc(invitationRef);
    
    if (!invitationDoc.exists()) {
      console.log(`[debugGetInvitationByToken] Invitation with token ${token} not found`);
      return null;
    }
    
    const data = invitationDoc.data();
    const result = {
      id: invitationDoc.id,
      email: data.email,
      companyId: data.companyId,
      accepted: data.accepted,
      acceptedType: typeof data.accepted,
      expiresAt: data.expiresAt?.toMillis?.() || data.expiresAt,
      createdAt: data.createdAt?.toMillis?.() || data.createdAt,
      token: data.token,
      docId: invitationDoc.id,
      role: data.role,
      branchId: data.branchId,
      rawData: data,
    };
    
    console.log(`[debugGetInvitationByToken] Found invitation:`, result);
    return result;
  } catch (error: any) {
    console.error('[debugGetInvitationByToken] Error:', error);
    return null;
  }
};
