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
  limit,
  Timestamp,
  runTransaction,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  UserInvitation,
  CompanyMember,
  CompanyMemberRole,
  MembershipStatus,
  getRolePermissions,
} from '@/types/membership';
import crypto from 'crypto';

/**
 * Generate a secure, random token for invitations
 * Format: hex string of 64 characters (32 bytes)
 */
export function generateInvitationToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Create a new user invitation
 * Returns the invitation token
 */
export const createInvitation = async (
  email: string,
  companyId: string,
  role: CompanyMemberRole,
  branchId: string | undefined,
  invitedBy: string,
  expiresInHours: number = 72 // Default 72 hours (3 days)
): Promise<string> => {
  try {
    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    // Check for existing pending invitation for this email and company
    const existingInvitationsRef = collection(db, 'invitations');
    const existingQuery = query(
      existingInvitationsRef,
      where('email', '==', normalizedEmail),
      where('companyId', '==', companyId),
      where('accepted', '==', false)
    );

    const existingSnapshot = await getDocs(existingQuery);
    if (!existingSnapshot.empty) {
      throw new Error('A pending invitation already exists for this email');
    }

    // Generate secure token
    const token = generateInvitationToken();
    const now = Timestamp.now();
    const expiresAt = Timestamp.fromMillis(now.toMillis() + expiresInHours * 60 * 60 * 1000);

    // Create invitation document (use token as document ID for easy lookup)
    const invitationRef = doc(db, 'invitations', token);
    const invitation: Omit<UserInvitation, 'id'> = {
      token,
      email: normalizedEmail,
      companyId,
      ...(branchId && branchId.trim() ? { branchId: branchId.trim() } : {}),
      role,
      invitedBy,
      expiresAt,
      accepted: false,
      createdAt: now,
    };

    await setDoc(invitationRef, invitation);
    return token;
  } catch (error: any) {
    console.error('Error creating invitation:', error);
    throw error;
  }
};

/**
 * Get invitation by token
 * Checks both new system (invitations collection, token is document ID) and old system (userInvitations collection)
 */
export const getInvitationByToken = async (token: string): Promise<UserInvitation | null> => {
  console.log(`[getInvitationByToken] ===== START =====`);
  console.log(`[getInvitationByToken] Looking up invitation with token: ${token}`);
  console.log(`[getInvitationByToken] Token type: ${typeof token}, length: ${token?.length}`);
  
  // Try API route first (server-side, bypasses Firestore security rules)
  // This is important because invitation pages are accessed by unauthenticated users
  try {
    console.log(`[getInvitationByToken] Trying API route (server-side lookup)...`);
    const response = await fetch(`/api/invitations/${encodeURIComponent(token)}`);
    
    if (response.ok) {
      const data = await response.json();
      console.log(`[getInvitationByToken] ✅ Found invitation via API route:`, {
        id: data.id,
        email: data.email,
        accepted: data.accepted,
      });
      
      // Convert API response to UserInvitation format
      const { Timestamp } = await import('firebase/firestore');
      return {
        id: data.id,
        token: data.token || data.id,
        email: data.email,
        companyId: data.companyId,
        branchId: data.branchId,
        role: data.role,
        invitedBy: data.invitedBy,
        expiresAt: data.expiresAt ? Timestamp.fromMillis(data.expiresAt) : Timestamp.now(),
        accepted: data.accepted === true,
        createdAt: data.createdAt ? Timestamp.fromMillis(data.createdAt) : Timestamp.now(),
      } as UserInvitation;
    } else if (response.status === 404) {
      console.log(`[getInvitationByToken] ❌ Invitation not found via API route (404)`);
      return null;
    } else if (response.status === 410) {
      const errorData = await response.json().catch(() => ({}));
      console.log(`[getInvitationByToken] ❌ Invitation expired or already accepted (410):`, errorData.error);
      return null;
    } else {
      console.warn(`[getInvitationByToken] API route returned status ${response.status}, falling back to client-side lookup`);
    }
  } catch (apiError: any) {
    console.warn(`[getInvitationByToken] API route failed, falling back to client-side lookup:`, apiError.message);
  }
  
  // Fallback to client-side lookup (may fail due to Firestore security rules)
  console.log(`[getInvitationByToken] Falling back to client-side Firestore lookup...`);
  
  // Normalize token - handle URL encoding/decoding
  // Try both encoded and decoded versions since Next.js might auto-decode URL params
  let normalizedToken = token.trim();
  let decodedToken = token.trim();
  
  try {
    decodedToken = decodeURIComponent(token);
    if (decodedToken !== token) {
      console.log(`[getInvitationByToken] Token was URL-encoded, decoded to: ${decodedToken}`);
      normalizedToken = decodedToken;
    }
  } catch (e) {
    // Token might not be encoded, use as-is
    console.log(`[getInvitationByToken] Token is not URL-encoded, using as-is`);
  }
  
  // Try new system first (invitations collection, token is the document ID)
  // Try both original and decoded token
  const tokensToTry = [normalizedToken, token];
  if (decodedToken !== normalizedToken && decodedToken !== token) {
    tokensToTry.push(decodedToken);
  }
  
  for (const tryToken of tokensToTry) {
    try {
      console.log(`[getInvitationByToken] Trying token in NEW system (invitations collection): ${tryToken}`);
      const invitationRef = doc(db, 'invitations', tryToken);
      const invitationDoc = await getDoc(invitationRef);

      if (invitationDoc.exists()) {
        const data = invitationDoc.data();
        console.log(`[getInvitationByToken] ✅ Found invitation in NEW system (invitations collection):`, {
          id: invitationDoc.id,
          email: data.email,
          accepted: data.accepted,
          expiresAt: data.expiresAt?.toMillis?.() || data.expiresAt,
          tokenUsed: tryToken,
        });
        
        // Check if expired
        if (data.expiresAt) {
          const expiresAt = data.expiresAt.toMillis?.() || (data.expiresAt as any)?.seconds * 1000 || 0;
          if (expiresAt > 0 && expiresAt <= Date.now()) {
            console.log(`[getInvitationByToken] ❌ Invitation expired at ${new Date(expiresAt).toISOString()}`);
            return null;
          }
        }
        
        // Check if already accepted
        if (data.accepted === true) {
          console.log(`[getInvitationByToken] ❌ Invitation already accepted`);
          return null;
        }
        
        // Convert to UserInvitation format
        console.log(`[getInvitationByToken] ✅ Returning valid invitation from NEW system`);
        return {
          id: invitationDoc.id,
          token: data.token || invitationDoc.id,
          email: data.email,
          companyId: data.companyId,
          branchId: data.branchId,
          role: data.role,
          invitedBy: data.invitedBy,
          expiresAt: data.expiresAt,
          accepted: data.accepted === true ? true : false,
          createdAt: data.createdAt,
        } as UserInvitation;
      } else {
        console.log(`[getInvitationByToken] Invitation not found with token: ${tryToken} in NEW system`);
      }
    } catch (error: any) {
      console.error(`[getInvitationByToken] Error checking new system with token ${tryToken}:`, error);
      if (error.code === 'permission-denied') {
        console.error('[getInvitationByToken] ❌ Permission denied - check Firestore security rules for invitations collection');
      }
    }
  }
  
  // Try old system (userInvitations collection, need to query by invitationToken field)
  // Try both original and decoded token
  for (const tryToken of tokensToTry) {
    try {
      console.log(`[getInvitationByToken] Trying token in OLD system (userInvitations collection): ${tryToken}`);
      const oldInvitationsRef = collection(db, 'userInvitations');
      const q = query(
        oldInvitationsRef,
        where('invitationToken', '==', tryToken),
        where('status', '==', 'pending')
      );
      
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const invitationDoc = snapshot.docs[0];
        const data = invitationDoc.data();
        console.log(`[getInvitationByToken] ✅ Found invitation in OLD system (userInvitations collection):`, {
          id: invitationDoc.id,
          email: data.email,
          status: data.status,
          tokenUsed: tryToken,
        });
        
        // Check if expired
        if (data.expiresAt && data.expiresAt.toMillis() < Date.now()) {
          console.log(`[getInvitationByToken] ❌ Invitation expired`);
          return null;
        }
        
        console.log(`[getInvitationByToken] ✅ Returning valid invitation from OLD system`);
        return {
          id: invitationDoc.id,
          token: data.invitationToken || data.token || invitationDoc.id,
          email: data.email,
          companyId: data.companyId,
          branchId: data.branchId,
          role: data.role,
          invitedBy: data.invitedBy,
          expiresAt: data.expiresAt,
          accepted: data.status !== 'pending',
          createdAt: data.createdAt,
        } as UserInvitation;
      } else {
        console.log(`[getInvitationByToken] No invitation found with token: ${tryToken} in OLD system`);
      }
    } catch (error: any) {
      console.error(`[getInvitationByToken] Error checking old system with token ${tryToken}:`, error);
      if (error.code === 'permission-denied') {
        console.error('[getInvitationByToken] ❌ Permission denied - check Firestore security rules for userInvitations collection');
      }
      // Continue to next token variant
    }
  }
  
  console.log(`[getInvitationByToken] ❌❌❌ Invitation not found with any token variant`);
  console.log(`[getInvitationByToken] Tried tokens:`, tokensToTry);
  console.log(`[getInvitationByToken] ===== END =====`);
  return null;
};

/**
 * Subscribe to pending invitations for a company (real-time updates)
 * Returns an unsubscribe function
 */
export const subscribeToPendingInvitations = (
  companyId: string,
  callback: (invitations: UserInvitation[]) => void,
  onError?: (error: Error) => void
): Unsubscribe => {
  const unsubscribes: Unsubscribe[] = [];
  let allInvitations: UserInvitation[] = [];

  const updateCallback = () => {
    console.log(`[subscribeToPendingInvitations] updateCallback] Processing ${allInvitations.length} total invitations`);
    
    // Remove duplicates and filter
    const uniqueInvitations = allInvitations.filter((inv, index, self) =>
      index === self.findIndex((i) => i.email === inv.email && i.companyId === inv.companyId)
    );
    
    console.log(`[subscribeToPendingInvitations] After deduplication: ${uniqueInvitations.length} unique invitations`);

    const now = Date.now();
    const validInvitations = uniqueInvitations.filter((inv) => {
      if (inv.accepted === true) {
        console.log(`[subscribeToPendingInvitations] Filtering out accepted invitation: ${inv.email}`);
        return false;
      }
      if (inv.expiresAt) {
        try {
          const expiresAt = inv.expiresAt.toMillis?.() || (inv.expiresAt as any)?.seconds * 1000 || 0;
          if (expiresAt > 0 && expiresAt <= now) {
            console.log(`[subscribeToPendingInvitations] Filtering out expired invitation: ${inv.email} (expired at ${new Date(expiresAt).toISOString()})`);
            return false;
          }
        } catch (e) {
          console.warn(`[subscribeToPendingInvitations] Error parsing expiry for ${inv.email}:`, e);
          // Keep if we can't parse expiry
        }
      }
      console.log(`[subscribeToPendingInvitations] Keeping invitation: ${inv.email} (accepted=${inv.accepted})`);
      return true;
    });
    
    console.log(`[subscribeToPendingInvitations] After filtering: ${validInvitations.length} valid invitations`);

    // Sort by creation date (newest first)
    const sorted = validInvitations.sort((a, b) => {
      const aDate = a.createdAt?.toMillis?.() || (a.createdAt as any)?.seconds * 1000 || 0;
      const bDate = b.createdAt?.toMillis?.() || (b.createdAt as any)?.seconds * 1000 || 0;
      return bDate - aDate;
    });

    console.log(`[subscribeToPendingInvitations] Final callback with ${sorted.length} invitations`);
    callback(sorted);
  };

  // Listen to new system (invitations collection)
  console.log(`[subscribeToPendingInvitations] Setting up listener for company: ${companyId}`);
  try {
    const invitationsRef = collection(db, 'invitations');
    const q = query(
      invitationsRef,
      where('companyId', '==', companyId)
    );
    
    console.log(`[subscribeToPendingInvitations] Query created, setting up onSnapshot...`);

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        console.log(`[subscribeToPendingInvitations] New system snapshot: ${snapshot.docs.length} documents`);
        console.log(`[subscribeToPendingInvitations] Snapshot metadata:`, {
          fromCache: snapshot.metadata.fromCache,
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
        });
        
        // Log all document IDs and emails
        if (snapshot.docs.length === 0) {
          console.log(`[subscribeToPendingInvitations] No documents found in snapshot`);
        } else {
          snapshot.docs.forEach((doc) => {
            const data = doc.data();
            console.log(`[subscribeToPendingInvitations] Document:`, {
              id: doc.id,
              email: data.email,
              accepted: data.accepted,
              companyId: data.companyId,
              createdAt: data.createdAt?.toMillis?.() || data.createdAt,
            });
          });
        }
        
        const newInvitations = snapshot.docs.map((doc) => {
          const data = doc.data();
          
          // Debug: Log raw data
          console.log(`[subscribeToPendingInvitations] Raw invitation data:`, {
            id: doc.id,
            email: data.email,
            accepted: data.accepted,
            acceptedType: typeof data.accepted,
            companyId: data.companyId,
          });
          
          const invitation = {
            id: doc.id,
            token: data.token || doc.id,
            email: data.email,
            companyId: data.companyId,
            branchId: data.branchId,
            role: data.role,
            invitedBy: data.invitedBy,
            expiresAt: data.expiresAt,
            // Explicitly handle accepted: if it's explicitly true, set to true, otherwise false
            accepted: data.accepted === true ? true : false,
            createdAt: data.createdAt,
          } as UserInvitation;
          
          console.log(`[subscribeToPendingInvitations] Processed invitation:`, {
            id: invitation.id,
            email: invitation.email,
            accepted: invitation.accepted,
            rawAccepted: data.accepted,
            rawAcceptedType: typeof data.accepted,
          });
          
          return invitation;
        }).filter((inv) => {
          // Filter out accepted invitations - be very explicit
          const isAccepted = inv.accepted === true;
          if (isAccepted) {
            console.log(`[subscribeToPendingInvitations] ❌ FILTERING OUT accepted invitation: ${inv.email}`, {
              accepted: inv.accepted,
              id: inv.id,
            });
            return false; // Explicitly exclude
          }
          console.log(`[subscribeToPendingInvitations] ✅ Keeping pending invitation: ${inv.email}`, {
            accepted: inv.accepted,
            id: inv.id,
          });
          return true; // Keep pending
        });

        console.log(`[subscribeToPendingInvitations] After filtering: ${newInvitations.length} pending invitations from new system`);

        // Replace all invitations from new system (not merge, to handle deletions)
        allInvitations = allInvitations.filter((inv) => {
          // Keep invitations that are NOT from the new system (i.e., from old system)
          return !snapshot.docs.find((d) => d.id === inv.id);
        });
        allInvitations.push(...newInvitations);
        updateCallback();
      },
      (error) => {
        console.error('[subscribeToPendingInvitations] Error in new system listener:', error);
        if (onError) onError(error);
      }
    );

    unsubscribes.push(unsubscribe);
  } catch (error: any) {
    console.error('[subscribeToPendingInvitations] Error setting up new system listener:', error);
    if (onError) onError(error);
  }

  // Listen to old system (userInvitations collection) for backward compatibility
  try {
    const oldInvitationsRef = collection(db, 'userInvitations');
    const q = query(
      oldInvitationsRef,
      where('companyId', '==', companyId),
      where('status', '==', 'pending')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const oldInvitations = snapshot.docs.map((doc) => {
          const data = doc.data();
          return {
            id: doc.id,
            token: data.invitationToken || data.token || doc.id,
            email: data.email,
            companyId: data.companyId,
            branchId: data.branchId,
            role: data.role,
            invitedBy: data.invitedBy,
            expiresAt: data.expiresAt,
            accepted: data.status !== 'pending',
            createdAt: data.createdAt,
          } as UserInvitation;
        });

        // Update the old system invitations
        allInvitations = allInvitations.filter((inv) => !inv.id || !snapshot.docs.find((d) => d.id === inv.id));
        allInvitations.push(...oldInvitations);
        updateCallback();
      },
      (error) => {
        console.error('[subscribeToPendingInvitations] Error in old system listener:', error);
        if (onError) onError(error);
      }
    );

    unsubscribes.push(unsubscribe);
  } catch (error: any) {
    console.warn('[subscribeToPendingInvitations] Error setting up old system listener:', error);
  }

  // Return unsubscribe function
  return () => {
    unsubscribes.forEach((unsub) => unsub());
  };
};

/**
 * Get pending invitations for a company
 * Checks both 'invitations' (new system) and 'userInvitations' (old system) for backward compatibility
 */
export const getPendingInvitations = async (companyId: string): Promise<UserInvitation[]> => {
  console.log(`[getPendingInvitations] ===== START =====`);
  console.log(`[getPendingInvitations] Querying for companyId: ${companyId}`);
  console.log(`[getPendingInvitations] CompanyId type: ${typeof companyId}, length: ${companyId?.length}`);
  
  try {
    const allInvitations: UserInvitation[] = [];

    // Try new system first (invitations collection)
    try {
      const invitationsRef = collection(db, 'invitations');
      
      // First, try querying with accepted filter (more efficient if index exists)
      let allSnapshot;
      try {
        const acceptedFalseQuery = query(
          invitationsRef,
          where('companyId', '==', companyId),
          where('accepted', '==', false)
        );
        allSnapshot = await getDocs(acceptedFalseQuery);
        console.log(`[getPendingInvitations] ✅ Query with accepted=false filter: Found ${allSnapshot.docs.length} invitations`);
      } catch (queryError: any) {
        // Check if it's a permission error
        if (queryError.code === 'permission-denied') {
          console.error(`[getPendingInvitations] ❌ PERMISSION DENIED: Cannot read 'invitations' collection`);
          console.error(`[getPendingInvitations] ❌ This is why new invitations aren't showing!`);
          console.error(`[getPendingInvitations] ❌ Please check Firestore security rules for 'invitations' collection`);
          console.error(`[getPendingInvitations] ❌ Error details:`, {
            code: queryError.code,
            message: queryError.message,
          });
          // Don't try fallback query if it's a permission error - it will also fail
          throw queryError; // Re-throw to be caught by outer catch
        }
        
        // If query fails (likely missing index), fall back to querying all and filtering in memory
        console.warn(`[getPendingInvitations] ⚠️ Query with accepted filter failed (may need index):`, queryError.message);
        console.warn(`[getPendingInvitations] ⚠️ Error code: ${queryError.code}, Error details:`, {
          code: queryError.code,
          message: queryError.message,
        });
        console.log(`[getPendingInvitations] Falling back to querying all invitations and filtering in memory...`);
        
        try {
          const allInvitationsQuery = query(
            invitationsRef,
            where('companyId', '==', companyId)
          );
          allSnapshot = await getDocs(allInvitationsQuery);
          console.log(`[getPendingInvitations] ✅ Found ${allSnapshot.docs.length} total invitations in 'invitations' collection for company ${companyId}`);
        } catch (fallbackError: any) {
          if (fallbackError.code === 'permission-denied') {
            console.error(`[getPendingInvitations] ❌ PERMISSION DENIED on fallback query too!`);
            throw fallbackError; // Re-throw to be caught by outer catch
          }
          throw fallbackError;
        }
      }
      
      // Filter in memory to handle cases where accepted might be undefined or have different values
      const newInvitations = allSnapshot.docs
        .map((doc) => {
          const data = doc.data();
          
          // Debug: Log raw data to understand what we're getting
          console.log(`[getPendingInvitations] Raw invitation data:`, {
            id: doc.id,
            email: data.email,
            companyId: data.companyId,
            accepted: data.accepted,
            acceptedType: typeof data.accepted,
            acceptedValue: data.accepted,
          });
          
          const invitation = {
            id: doc.id,
            token: data.token || doc.id, // token might be the doc ID in new system
            email: data.email,
            companyId: data.companyId,
            branchId: data.branchId,
            role: data.role,
            invitedBy: data.invitedBy,
            expiresAt: data.expiresAt,
            // Explicitly handle accepted: if it's explicitly true, set to true, otherwise false
            // This handles undefined, null, false, and any other falsy values
            accepted: data.accepted === true ? true : false,
            createdAt: data.createdAt,
            rawData: data, // Include raw data for debugging
          } as UserInvitation & { rawData?: any };
          
          console.log(`[getPendingInvitations] Processed invitation:`, {
            id: invitation.id,
            email: invitation.email,
            token: invitation.token,
            accepted: invitation.accepted,
            rawAccepted: invitation.rawData?.accepted,
            rawAcceptedType: typeof invitation.rawData?.accepted,
            expiresAt: invitation.expiresAt?.toMillis?.() || 'N/A',
            createdAt: invitation.createdAt?.toMillis?.() || 'N/A',
          });
          
          return invitation;
        })
        .filter((inv) => {
          // Filter out accepted invitations - be very explicit
          const processedAccepted = inv.accepted;
          const rawAccepted = inv.rawData?.accepted;
          
          // An invitation is accepted if:
          // 1. The processed accepted field is explicitly true, OR
          // 2. The raw accepted field is explicitly true
          const isAccepted = processedAccepted === true || rawAccepted === true;
          
          if (isAccepted) {
            console.log(`[getPendingInvitations] ❌ FILTERING OUT accepted invitation: ${inv.email}`, {
              processedAccepted,
              rawAccepted,
              rawAcceptedType: typeof rawAccepted,
              id: inv.id,
            });
            return false; // Explicitly exclude accepted invitations
          }
          
          console.log(`[getPendingInvitations] ✅ Keeping pending invitation: ${inv.email}`, {
            processedAccepted,
            rawAccepted,
            rawAcceptedType: typeof rawAccepted,
            id: inv.id,
          });
          return true; // Keep pending invitations
        })
        .map(({ rawData, ...inv }) => inv); // Remove rawData before returning
      
      console.log(`[getPendingInvitations] After filtering: ${newInvitations.length} pending invitations from 'invitations' collection`);
      if (newInvitations.length > 0) {
        console.log(`[getPendingInvitations] Pending invitations:`, newInvitations.map(inv => ({
          id: inv.id,
          email: inv.email,
          accepted: inv.accepted,
          token: inv.token,
        })));
      }
      allInvitations.push(...newInvitations);
      console.log(`[getPendingInvitations] ✅ Successfully loaded ${newInvitations.length} invitations from NEW system (invitations collection)`);
    } catch (error: any) {
      console.error('[getPendingInvitations] ❌❌❌ ERROR getting invitations from NEW system (invitations collection):', error);
      console.error('[getPendingInvitations] ❌❌❌ This means new invitations created via /api/v2/invitations/create will NOT appear in the UI!');
      console.error('[getPendingInvitations] Error details:', {
        message: error.message,
        code: error.code,
        stack: error.stack,
      });
      
      // If it's a permission error, make it very clear
      if (error.code === 'permission-denied') {
        console.error('[getPendingInvitations] ❌❌❌ PERMISSION DENIED - Firestore security rules are blocking read access to "invitations" collection');
        console.error('[getPendingInvitations] ❌❌❌ SOLUTION: Update Firestore security rules to allow authenticated users to read invitations where companyId matches their company');
      }
      
      // Don't throw - continue to try old system for backward compatibility
    }

    // Try old system (userInvitations collection) for backward compatibility
    try {
      const oldInvitationsRef = collection(db, 'userInvitations');
      const q = query(
        oldInvitationsRef,
        where('companyId', '==', companyId),
        where('status', '==', 'pending')
      );
      const snapshot = await getDocs(q);
      console.log(`[getPendingInvitations] Found ${snapshot.docs.length} invitations in 'userInvitations' collection for company ${companyId}`);
      
      const oldInvitations = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          token: data.invitationToken || data.token || doc.id,
          email: data.email,
          companyId: data.companyId,
          branchId: data.branchId,
          role: data.role,
          invitedBy: data.invitedBy,
          expiresAt: data.expiresAt,
          accepted: data.status !== 'pending', // Convert old status to accepted boolean
          createdAt: data.createdAt,
        } as UserInvitation;
      });
      allInvitations.push(...oldInvitations);
    } catch (error: any) {
      console.warn('Error getting invitations from old system:', error);
    }

    // Remove duplicates (in case same invitation exists in both collections)
    const uniqueInvitations = allInvitations.filter((inv, index, self) =>
      index === self.findIndex((i) => i.email === inv.email && i.companyId === inv.companyId)
    );

    // Filter out expired invitations and ensure accepted is false
    const now = Date.now();
    const validInvitations = uniqueInvitations.filter((inv) => {
      // Must not be accepted - check both accepted field and any status field
      const isAccepted = inv.accepted === true || (inv as any).status === 'accepted';
      if (isAccepted) {
        console.log(`[getPendingInvitations] ❌ FILTERING OUT accepted invitation in final filter:`, { 
          email: inv.email, 
          accepted: inv.accepted,
          status: (inv as any).status,
          id: inv.id,
        });
        return false;
      }
      
      // Check expiry if exists
      if (inv.expiresAt) {
        try {
          const expiresAt = inv.expiresAt.toMillis?.() || (inv.expiresAt as any)?.seconds * 1000 || 0;
          if (expiresAt > 0 && expiresAt <= now) {
            console.log(`[getPendingInvitations] Filtering out expired invitation:`, { 
              email: inv.email, 
              expiresAt: new Date(expiresAt).toISOString(),
              now: new Date(now).toISOString()
            });
            return false;
          }
        } catch (e) {
          console.warn(`[getPendingInvitations] Error checking expiry for ${inv.email}:`, e);
          // If we can't parse expiry, assume it's valid
        }
      }
      
      console.log(`[getPendingInvitations] Keeping invitation:`, { email: inv.email, accepted: inv.accepted, hasExpiry: !!inv.expiresAt });
      return true;
    });

    console.log(`[getPendingInvitations] Final result: ${validInvitations.length} valid pending invitations out of ${allInvitations.length} total`);
    console.log(`[getPendingInvitations] Valid invitations:`, validInvitations.map(inv => ({ email: inv.email, accepted: inv.accepted, token: inv.token })));

    // Sort in memory by creation date (newest first)
    const sorted = validInvitations.sort((a, b) => {
      const aDate = a.createdAt?.toMillis?.() || (a.createdAt as any)?.seconds * 1000 || 0;
      const bDate = b.createdAt?.toMillis?.() || (b.createdAt as any)?.seconds * 1000 || 0;
      return bDate - aDate;
    });
    
    console.log(`[getPendingInvitations] ===== END ===== Returning ${sorted.length} invitations`);
    return sorted;
  } catch (error: any) {
    console.error('[getPendingInvitations] ===== ERROR =====');
    console.error('[getPendingInvitations] Error getting pending invitations:', error);
    console.error('[getPendingInvitations] Error details:', {
      message: error.message,
      code: error.code,
      stack: error.stack,
    });
    return [];
  }
};

/**
 * Accept invitation and create user account (for invitation acceptance page)
 * This creates the Firebase auth user, user profile, and company membership
 * Works with both old system (userInvitations) and new system (invitations)
 */
export const acceptInvitationAndCreateAccount = async (
  token: string,
  password: string,
  displayName: string
): Promise<string> => {
  try {
    // Validate inputs
    if (!displayName || displayName.trim().length < 2) {
      throw new Error('Display name must be at least 2 characters');
    }

    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters');
    }

    // Get invitation by token (checks both old and new systems)
    const invitation = await getInvitationByToken(token);
    if (!invitation) {
      throw new Error('Invalid or expired invitation');
    }

    // Check if email already exists in Firebase Auth (source of truth)
    // Note: We only check Auth, not Firestore, because Auth is authoritative
    const { emailExistsInAuth } = await import('@/lib/utils/email-check');
    const emailAlreadyExists = await emailExistsInAuth(invitation.email.trim().toLowerCase());
    
    if (emailAlreadyExists) {
      throw new Error('This email is already registered. Please sign in with your existing account or contact support.');
    }

    // Check if it's from new system (invitations collection) or old system (userInvitations)
    const isNewSystem = 'accepted' in invitation && typeof invitation.accepted === 'boolean'; // New system uses 'accepted' boolean, old uses 'status' string
    
    if (isNewSystem) {
      // New system: Use the new acceptInvitation flow
      const { createUserWithEmailAndPassword } = await import('firebase/auth');
      const { auth } = await import('@/lib/firebase/config');
      
      // Create Firebase auth user
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        invitation.email,
        password
      );
      
      const userId = userCredential.user.uid;
      
      // Create user identity/profile
      const { setDoc, doc, Timestamp } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase/config');
      
      // Use createOrUpdateUserIdentity to ensure proper identity creation
      const { createOrUpdateUserIdentity } = await import('@/lib/services/user-identities');
      await createOrUpdateUserIdentity(userId, {
        email: invitation.email,
        displayName: displayName.trim(),
      });
      console.log(`[acceptInvitationAndCreateAccount] User identity created for userId: ${userId}, email: ${invitation.email}`);
      
      // Also create/update user profile document for backward compatibility
      const userProfile: any = {
        email: invitation.email,
        displayName: displayName.trim(),
        isActive: true, // Set user as active
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };
      
      await setDoc(doc(db, 'users', userId), userProfile, { merge: true });
      console.log(`[acceptInvitationAndCreateAccount] User profile created/updated for userId: ${userId}`);
      
      // Accept invitation and create membership
      console.log(`[acceptInvitationAndCreateAccount] Calling acceptInvitation with token: ${token}, userId: ${userId}`);
      try {
        const memberId = await acceptInvitation(token, userId);
        console.log(`[acceptInvitationAndCreateAccount] ✅ Successfully accepted invitation and created membership: ${memberId}`);
      } catch (acceptError: any) {
        console.error(`[acceptInvitationAndCreateAccount] ❌ ERROR accepting invitation:`, acceptError);
        console.error(`[acceptInvitationAndCreateAccount] Error details:`, {
          code: acceptError.code,
          message: acceptError.message,
          stack: acceptError.stack,
        });
        // Re-throw to prevent account creation without membership
        throw acceptError;
      }
      
      return userId;
    } else {
      // Old system: Use the old acceptInvitation flow from users.ts
      const { createUserWithEmailAndPassword } = await import('firebase/auth');
      const { auth, db } = await import('@/lib/firebase/config');
      const { doc, setDoc, runTransaction, Timestamp } = await import('firebase/firestore');
      
      // Use transaction to prevent race condition
      const invitationRef = doc(db, 'userInvitations', invitation.id);
      let userCredential;
      
      await runTransaction(db, async (transaction) => {
        // Re-check invitation status atomically
        const invitationDoc = await transaction.get(invitationRef);
        if (!invitationDoc.exists()) {
          throw new Error('Invitation not found');
        }
        
        const currentInvitation = invitationDoc.data() as any;
        
        // Check if already accepted or cancelled
        if (currentInvitation.status !== 'pending') {
          throw new Error('Invitation has already been accepted or cancelled');
        }
        
        // Check if expired
        if (currentInvitation.expiresAt.toMillis() < Date.now()) {
          transaction.update(invitationRef, {
            status: 'expired',
            updatedAt: Timestamp.now(),
          });
          throw new Error('Invitation has expired');
        }
        
        // Mark as accepted in transaction (before creating user)
        transaction.update(invitationRef, {
          status: 'accepted',
          acceptedAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      });

      // Create Firebase auth user (after transaction succeeds)
      userCredential = await createUserWithEmailAndPassword(
        auth,
        invitation.email,
        password
      );

      // Create user identity using the proper service
      const { createOrUpdateUserIdentity } = await import('@/lib/services/user-identities');
      await createOrUpdateUserIdentity(userCredential.user.uid, {
        email: invitation.email,
        displayName: displayName.trim(),
      });
      console.log(`[acceptInvitationAndCreateAccount] User identity created for userId: ${userCredential.user.uid}, email: ${invitation.email}`);
      
      // Also create/update user profile document for backward compatibility
      // Note: companyId is NOT stored here - it's in the companyMembers document
      // The invitation already links to companyId, and membership document is the source of truth
      const now = Timestamp.now();
      const userProfile: any = {
        email: invitation.email,
        displayName: displayName.trim(),
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      // Only include branchId if it's provided and not empty (Firestore doesn't allow undefined)
      if (invitation.branchId && invitation.branchId.trim()) {
        userProfile.branchId = invitation.branchId.trim();
      }

      await setDoc(doc(db, 'users', userCredential.user.uid), userProfile, { merge: true });
      console.log(`[acceptInvitationAndCreateAccount] User profile created/updated for userId: ${userCredential.user.uid}`);

      return userCredential.user.uid;
    }
  } catch (error: any) {
    console.error('Error accepting invitation and creating account:', error);
    throw error;
  }
};

/**
 * Accept invitation and create company membership
 * This is called after user signs up/logs in via invitation link
 * For new system only - user must already exist
 */
export const acceptInvitation = async (
  token: string,
  userId: string
): Promise<string> => {
  try {
    // Check for existing membership BEFORE transaction (queries can't be in transactions)
    const invitationRef = doc(db, 'invitations', token);
    const invitationDoc = await getDoc(invitationRef);
    
    if (!invitationDoc.exists()) {
      throw new Error('Invitation not found');
    }

    const invitation = invitationDoc.data() as UserInvitation;

    // Validate invitation
    if (invitation.accepted) {
      throw new Error('Invitation has already been accepted');
    }

    if (invitation.expiresAt.toMillis() < Date.now()) {
      throw new Error('Invitation has expired');
    }

    // Check if user already has membership in this company (outside transaction)
    const { getCompanyMember } = await import('./company-members');
    const existingMember = await getCompanyMember(userId, invitation.companyId);
    if (existingMember) {
      throw new Error('You already have membership in this company');
    }

    // Use transaction to ensure atomicity (mark invitation as accepted + create membership)
    let memberId: string;
    console.log(`[acceptInvitation] Starting transaction to accept invitation and create membership`);
    console.log(`[acceptInvitation] Invitation details:`, {
      token,
      email: invitation.email,
      companyId: invitation.companyId,
      accepted: invitation.accepted,
      userId,
    });
    
    try {
      await runTransaction(db, async (transaction) => {
        console.log(`[acceptInvitation] Transaction started`);
        
        // Re-read invitation in transaction to ensure it hasn't changed
        const invitationDocTx = await transaction.get(invitationRef);
        if (!invitationDocTx.exists()) {
          console.error(`[acceptInvitation] ❌ Invitation document not found in transaction`);
          throw new Error('Invitation not found');
        }

        const invitationTx = invitationDocTx.data() as UserInvitation;
        console.log(`[acceptInvitation] Invitation in transaction:`, {
          accepted: invitationTx.accepted,
          email: invitationTx.email,
        });
        
        if (invitationTx.accepted) {
          console.warn(`[acceptInvitation] ⚠️ Invitation already accepted`);
          throw new Error('Invitation has already been accepted');
        }

        // Mark invitation as accepted - IMPORTANT: Store userId so we can match later
        console.log(`[acceptInvitation] Updating invitation to accepted=true with userId: ${userId}`);
        transaction.update(invitationRef, {
          accepted: true,
          acceptedAt: Timestamp.now(),
          acceptedBy: userId, // Store userId for matching in getUserIdentity
          updatedAt: Timestamp.now(),
        });
        console.log(`[acceptInvitation] ✅ Invitation update queued in transaction`);

        // Create company membership
        const newMemberRef = doc(collection(db, 'companyMembers'));
        const now = Timestamp.now();

        const memberData: any = {
          userId,
          companyId: invitation.companyId,
          role: invitation.role,
          permissions: getRolePermissions(invitation.role),
          status: MembershipStatus.ACTIVE,
          invitedBy: invitation.invitedBy,
          invitedAt: invitation.createdAt,
          joinedAt: now,
          createdAt: now,
          updatedAt: now,
        };

        // Only include branchId if it's provided and not empty (Firestore doesn't allow undefined)
        if (invitation.branchId && invitation.branchId.trim()) {
          memberData.branchId = invitation.branchId.trim();
        }

        console.log(`[acceptInvitation] Creating company membership:`, {
          userId,
          companyId: invitation.companyId,
          role: invitation.role,
          branchId: memberData.branchId || 'none',
        });
        
        transaction.set(newMemberRef, memberData);
        memberId = newMemberRef.id;
        console.log(`[acceptInvitation] ✅ Membership creation queued in transaction, memberId: ${memberId}`);
      });
      
      console.log(`[acceptInvitation] ✅ Transaction completed successfully, memberId: ${memberId!}`);
      
      // Verify the invitation was actually updated
      const verifyDoc = await getDoc(invitationRef);
      if (verifyDoc.exists()) {
        const verifyData = verifyDoc.data();
        console.log(`[acceptInvitation] Verification - invitation accepted field:`, verifyData.accepted);
        if (verifyData.accepted !== true) {
          console.error(`[acceptInvitation] ❌❌❌ WARNING: Invitation was not marked as accepted!`);
          console.error(`[acceptInvitation] Current invitation data:`, verifyData);
        } else {
          console.log(`[acceptInvitation] ✅ Invitation successfully marked as accepted`);
        }
      }
      
      // Verify the companyMembers document was created
      const { getCompanyMember } = await import('./company-members');
      const verifyMember = await getCompanyMember(userId, invitation.companyId);
      if (verifyMember) {
        console.log(`[acceptInvitation] ✅ Company membership verified:`, {
          memberId: verifyMember.id,
          userId: verifyMember.userId,
          companyId: verifyMember.companyId,
          status: verifyMember.status,
          role: verifyMember.role,
        });
      } else {
        console.error(`[acceptInvitation] ❌❌❌ WARNING: Company membership document was not created!`);
        console.error(`[acceptInvitation] Expected memberId: ${memberId!}, userId: ${userId}, companyId: ${invitation.companyId}`);
      }
      
      return memberId!;
    } catch (transactionError: any) {
      console.error(`[acceptInvitation] ❌ Transaction failed:`, transactionError);
      console.error(`[acceptInvitation] Error details:`, {
        code: transactionError.code,
        message: transactionError.message,
        stack: transactionError.stack,
      });
      
      if (transactionError.code === 'permission-denied') {
        console.error(`[acceptInvitation] ❌ PERMISSION DENIED: Cannot update invitation or create membership`);
        console.error(`[acceptInvitation] Check Firestore security rules for 'invitations' and 'companyMembers' collections`);
      }
      
      throw transactionError;
    }
  } catch (error: any) {
    console.error('Error accepting invitation:', error);
    throw error;
  }
};

/**
 * Cancel/delete an invitation
 * Works with both new system (invitations) and old system (userInvitations)
 */
export const cancelInvitation = async (token: string): Promise<void> => {
  try {
    // Try new system first (invitations collection, token is document ID)
    let invitationRef = doc(db, 'invitations', token);
    let invitationDoc = await getDoc(invitationRef);

    if (invitationDoc.exists()) {
      const invitation = invitationDoc.data() as any;
      if (invitation.accepted) {
        throw new Error('Cannot cancel an accepted invitation');
      }

      // Mark as cancelled
      await updateDoc(invitationRef, {
        accepted: true, // Mark as accepted=false would be better, but for consistency with old system
        updatedAt: Timestamp.now(),
      });
      return;
    }

    // Try old system (userInvitations collection, need to query by invitationToken)
    const oldInvitationsRef = collection(db, 'userInvitations');
    const q = query(
      oldInvitationsRef,
      where('invitationToken', '==', token),
      where('status', '==', 'pending'),
      limit(1)
    );
    const snapshot = await getDocs(q);

    if (!snapshot.empty) {
      const oldInvitationRef = snapshot.docs[0].ref;
      await updateDoc(oldInvitationRef, {
        status: 'cancelled',
        updatedAt: Timestamp.now(),
      });
      return;
    }

    throw new Error('Invitation not found');
  } catch (error: any) {
    console.error('Error cancelling invitation:', error);
    throw error;
  }
};

/**
 * Resend invitation email (regenerate if needed or just resend)
 * For now, we'll just trigger a resend - the token stays the same
 */
export const resendInvitationEmail = async (token: string): Promise<void> => {
  // This function will be used by the API route to resend the email
  // The actual email sending is handled by the API route
  // This just validates the invitation exists and can be resent
  const invitation = await getInvitationByToken(token);
  if (!invitation) {
    throw new Error('Invitation not found');
  }
  if (invitation.accepted) {
    throw new Error('Cannot resend an accepted invitation');
  }
  if (invitation.expiresAt.toMillis() < Date.now()) {
    throw new Error('Invitation has expired');
  }
};

