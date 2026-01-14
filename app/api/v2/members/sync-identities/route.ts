import { NextRequest, NextResponse } from 'next/server';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import admin from '@/lib/firebase/admin';

// Firebase Admin is initialized in @/lib/firebase/admin
// This ensures consistent initialization with support for FIREBASE_ADMIN_KEY_BASE64

let adminAuth: ReturnType<typeof getAuth> | null = null;
let adminDb: ReturnType<typeof getFirestore> | null = null;

try {
  adminAuth = getAuth();
  adminDb = getFirestore();
} catch (error) {
  console.error('Failed to get Firebase Admin instances:', error);
}

/**
 * Sync user identities for all members in a company
 * This uses Admin SDK to get user data from Firebase Auth and update the users collection
 */
export async function POST(req: NextRequest) {
  try {
    if (!adminAuth || !adminDb) {
      return NextResponse.json(
        { error: 'Server configuration error. Admin SDK not initialized.' },
        { status: 500 }
      );
    }

    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized.' },
        { status: 401 }
      );
    }

    const idToken = authHeader.split('Bearer ')[1];
    let decodedToken;
    try {
      decodedToken = await adminAuth.verifyIdToken(idToken);
    } catch (error: any) {
      return NextResponse.json(
        { error: 'Unauthorized. Invalid token.' },
        { status: 401 }
      );
    }

    const userId = decodedToken.uid;

    // Get requester's membership to verify company
    const membersRef = adminDb.collection('companyMembers');
    const managerQuery = membersRef
      .where('userId', '==', userId)
      .where('status', '==', 'active')
      .limit(1);
    const managerSnapshot = await managerQuery.get();
    
    if (managerSnapshot.empty) {
      return NextResponse.json(
        { error: 'You must be a company member to sync identities.' },
        { status: 403 }
      );
    }

    const managerDoc = managerSnapshot.docs[0];
    const manager = managerDoc.data();
    const companyId = manager.companyId;

    // Get all active members for this company
    // Try with 'in' query first, fallback to separate queries if needed
    let companyMembersSnapshot;
    try {
      const companyMembersQuery = membersRef
        .where('companyId', '==', companyId)
        .where('status', 'in', ['active', 'pending']);
      companyMembersSnapshot = await companyMembersQuery.get();
    } catch (queryError: any) {
      // Fallback: Get active and pending separately if 'in' query fails (missing index)
      console.warn('[sync-identities] Query with "in" failed, trying separate queries:', queryError.message);
      try {
        const activeQuery = membersRef
          .where('companyId', '==', companyId)
          .where('status', '==', 'active');
        const pendingQuery = membersRef
          .where('companyId', '==', companyId)
          .where('status', '==', 'pending');
        
        const [activeSnapshot, pendingSnapshot] = await Promise.all([
          activeQuery.get(),
          pendingQuery.get(),
        ]);
        
        // Combine results
        companyMembersSnapshot = {
          docs: [...activeSnapshot.docs, ...pendingSnapshot.docs],
          empty: activeSnapshot.empty && pendingSnapshot.empty,
        } as any;
      } catch (fallbackError: any) {
        console.error('[sync-identities] Fallback query also failed:', fallbackError);
        return NextResponse.json(
          { error: 'Failed to query members. Please check Firestore indexes.' },
          { status: 500 }
        );
      }
    }

    console.log(`[sync-identities] Found ${companyMembersSnapshot.docs.length} members to sync for company ${companyId}`);

    const results = {
      total: companyMembersSnapshot.docs.length,
      synced: 0,
      skipped: 0,
      errors: 0,
      details: [] as Array<{ userId: string; email: string; status: string; error?: string }>,
    };

    // Sync each member's identity
    for (const memberDoc of companyMembersSnapshot.docs) {
      const member = memberDoc.data();
      const memberUserId = member.userId;

      try {
        // Get user data from Firebase Auth (Admin SDK can access all users)
        let authUser: Awaited<ReturnType<typeof adminAuth.getUser>> | undefined;
        let emailFromAuth = '';
        let displayNameFromAuth = '';
        
        try {
          authUser = await adminAuth.getUser(memberUserId);
          emailFromAuth = authUser.email || '';
          displayNameFromAuth = authUser.displayName || '';
        } catch (authError: any) {
          if (authError.code === 'auth/user-not-found') {
            console.warn(`[sync-identities] User ${memberUserId} not found in Firebase Auth, checking invitations...`);
            authUser = undefined;
            // Fall through to check invitations
          } else {
            throw authError;
          }
        }

        // Fallback: Check accepted invitations for this user to get email
        let emailFromInvitation = '';
        let displayNameFromInvitation = '';
        
        if (!emailFromAuth) {
          try {
            // Check if there's an accepted invitation for this user
            const invitationsRef = adminDb.collection('invitations');
            const invitationQuery = invitationsRef
              .where('companyId', '==', companyId)
              .where('acceptedBy', '==', memberUserId)
              .where('accepted', '==', true)
              .limit(1);
            
            const invitationSnapshot = await invitationQuery.get();
            if (!invitationSnapshot.empty) {
              const invitation = invitationSnapshot.docs[0].data();
              emailFromInvitation = invitation.email || '';
              console.log(`[sync-identities] Found email from invitation for user ${memberUserId}: ${emailFromInvitation}`);
            }
          } catch (invError: any) {
            console.warn(`[sync-identities] Error checking invitations for user ${memberUserId}:`, invError.message);
            // Continue even if invitation check fails
          }
        }

        // Get or create user document in Firestore
        const userRef = adminDb.collection('users').doc(memberUserId);
        const userDoc = await userRef.get();

        // Use email from Auth first, then invitation, then existing document
        // But validate that existing email is not a user ID (alphanumeric string without @)
        let emailFromExisting = userDoc.data()?.email || '';
        // If existing email looks like a user ID (no @ symbol), ignore it
        if (emailFromExisting && !emailFromExisting.includes('@')) {
          console.warn(`[sync-identities] Existing email for user ${memberUserId} looks like a user ID: ${emailFromExisting}, ignoring`);
          emailFromExisting = '';
        }
        
        const email = emailFromAuth || emailFromInvitation || emailFromExisting || '';
        const displayName = displayNameFromAuth || 
                          (email ? email.split('@')[0] : '') || 
                          (userDoc.data()?.displayName && userDoc.data()?.displayName !== 'Unknown' ? userDoc.data()?.displayName : '') ||
                          'Unknown';

        // Use the same method as owner signup: createOrUpdateUserIdentity equivalent
        // This ensures the same format and structure as the owner's document
        if (!email) {
          console.warn(`[sync-identities] ⚠️ Cannot sync user ${memberUserId} - no email found in Auth or invitations`);
          results.skipped++;
          results.details.push({
            userId: memberUserId,
            email: 'N/A',
            status: 'skipped',
            error: 'No email found in Auth or invitations',
          });
          continue;
        }

        // Prepare user data in the EXACT same format as createOrUpdateUserIdentity (used by owner)
        // This ensures identical structure: email.trim().toLowerCase(), displayName.trim()
        const userData: any = {
          email: email.trim().toLowerCase(), // EXACT same as createOrUpdateUserIdentity line 29
          displayName: displayName.trim(), // EXACT same as createOrUpdateUserIdentity line 30
          isActive: true,
          updatedAt: Timestamp.now(),
        };

        // Include phone if available
        if (authUser?.phoneNumber) {
          userData.phone = authUser.phoneNumber;
        }

        if (userDoc.exists) {
          // Update existing document - use merge to preserve other fields
          const existingData = userDoc.data();
          const existingEmail = existingData?.email || '';
          const existingDisplayName = existingData?.displayName || '';
          
          // Check if update is needed (same logic as owner's document would have)
          const emailIsInvalid = !existingEmail || !existingEmail.includes('@') || existingEmail === memberUserId;
          const displayNameIsInvalid = !existingDisplayName || existingDisplayName === 'Unknown';
          const emailChanged = existingEmail.toLowerCase().trim() !== email.toLowerCase().trim();
          const displayNameChanged = existingDisplayName.trim() !== displayName.trim();
          
          const needsUpdate = emailIsInvalid || displayNameIsInvalid || emailChanged || displayNameChanged;

          if (needsUpdate) {
            // Preserve createdAt from existing document
            userData.createdAt = existingData?.createdAt || Timestamp.now();
            
            // Use setDoc with merge to ensure same structure as owner
            await userRef.set(userData, { merge: true });
            const source = emailFromAuth ? 'Auth' : emailFromInvitation ? 'Invitation' : 'existing';
            console.log(`[sync-identities] ✅ Updated user identity for ${memberUserId} (${email}) from ${source}`);
            results.synced++;
            results.details.push({
              userId: memberUserId,
              email: email,
              status: 'updated',
            });
          } else {
            console.log(`[sync-identities] ⏭️ Skipped user ${memberUserId} - already up to date`);
            results.skipped++;
            results.details.push({
              userId: memberUserId,
              email: email,
              status: 'up-to-date',
            });
          }
        } else {
          // Create new document - same structure as owner
          userData.createdAt = Timestamp.now();
          await userRef.set(userData);
          const source = emailFromAuth ? 'Auth' : emailFromInvitation ? 'Invitation' : 'unknown';
          console.log(`[sync-identities] ✅ Created user identity for ${memberUserId} (${email}) from ${source}`);
          results.synced++;
          results.details.push({
            userId: memberUserId,
            email: email,
            status: 'created',
          });
        }
      } catch (error: any) {
        console.error(`[sync-identities] ❌ Error syncing identity for user ${memberUserId}:`, error);
        results.errors++;
        results.details.push({
          userId: memberUserId,
          email: 'N/A',
          status: 'error',
          error: error.message || 'Unknown error',
        });
      }
    }

    console.log(`[sync-identities] ✅ Sync complete: ${results.synced} synced, ${results.skipped} skipped, ${results.errors} errors`);

    return NextResponse.json({
      success: true,
      message: `Synced ${results.synced} user identities`,
      results,
    });
  } catch (error: any) {
    console.error('[sync-identities] Error syncing user identities:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to sync user identities' },
      { status: 500 }
    );
  }
}

