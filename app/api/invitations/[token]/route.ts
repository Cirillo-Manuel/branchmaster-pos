import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase/admin';

// Firebase Admin is initialized in @/lib/firebase/admin
// This ensures consistent initialization with support for FIREBASE_ADMIN_KEY_BASE64
// Using lazy getters to avoid initialization errors during build

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    // Get admin instance (lazy load to avoid build-time errors)
    let adminDb;
    try {
      adminDb = getAdminFirestore();
    } catch (error) {
      return NextResponse.json(
        { error: 'Server configuration error: Firebase Admin not initialized' },
        { status: 500 }
      );
    }
    
    if (!adminDb) {
      return NextResponse.json(
        { error: 'Server configuration error. Firebase Admin not initialized.' },
        { status: 500 }
      );
    }

    const { token } = await params;
    
    if (!token || typeof token !== 'string' || token.trim().length === 0) {
      return NextResponse.json(
        { error: 'Invalid invitation token' },
        { status: 400 }
      );
    }

    console.log(`[API /invitations/[token]] Looking up invitation with token: ${token}`);

    // Normalize token - handle URL encoding
    let normalizedToken = token.trim();
    try {
      const decoded = decodeURIComponent(token);
      if (decoded !== token) {
        normalizedToken = decoded;
        console.log(`[API /invitations/[token]] Token was URL-encoded, decoded to: ${normalizedToken}`);
      }
    } catch (e) {
      // Token might not be encoded, use as-is
    }

    // Try new system first (invitations collection, token is the document ID)
    const tokensToTry = [normalizedToken, token];
    
    for (const tryToken of tokensToTry) {
      try {
        console.log(`[API /invitations/[token]] Trying token in NEW system: ${tryToken}`);
        const invitationRef = adminDb.collection('invitations').doc(tryToken);
        const invitationDoc = await invitationRef.get();

        if (invitationDoc.exists) {
          const data = invitationDoc.data()!;
          console.log(`[API /invitations/[token]] ✅ Found invitation in NEW system:`, {
            id: invitationDoc.id,
            email: data.email,
            accepted: data.accepted,
          });

          // Check if expired
          if (data.expiresAt) {
            const expiresAt = data.expiresAt.toMillis?.() || (data.expiresAt as any)?.seconds * 1000 || 0;
            if (expiresAt > 0 && expiresAt <= Date.now()) {
              console.log(`[API /invitations/[token]] ❌ Invitation expired`);
              return NextResponse.json(
                { error: 'Invitation has expired' },
                { status: 410 }
              );
            }
          }

          // Check if already accepted
          if (data.accepted === true) {
            console.log(`[API /invitations/[token]] ❌ Invitation already accepted`);
            return NextResponse.json(
              { error: 'Invitation has already been accepted' },
              { status: 410 }
            );
          }

          // Return invitation data
          return NextResponse.json({
            id: invitationDoc.id,
            token: data.token || invitationDoc.id,
            email: data.email,
            companyId: data.companyId,
            branchId: data.branchId || null,
            role: data.role,
            invitedBy: data.invitedBy,
            expiresAt: data.expiresAt?.toMillis?.() || null,
            accepted: data.accepted === true,
            createdAt: data.createdAt?.toMillis?.() || null,
          });
        }
      } catch (error: any) {
        console.error(`[API /invitations/[token]] Error checking new system with token ${tryToken}:`, error);
      }
    }

    // Try old system (userInvitations collection, need to query by invitationToken field)
    for (const tryToken of tokensToTry) {
      try {
        console.log(`[API /invitations/[token]] Trying token in OLD system: ${tryToken}`);
        const oldInvitationsRef = adminDb.collection('userInvitations');
        const snapshot = await oldInvitationsRef
          .where('invitationToken', '==', tryToken)
          .where('status', '==', 'pending')
          .limit(1)
          .get();

        if (!snapshot.empty) {
          const invitationDoc = snapshot.docs[0];
          const data = invitationDoc.data();
          console.log(`[API /invitations/[token]] ✅ Found invitation in OLD system:`, {
            id: invitationDoc.id,
            email: data.email,
            status: data.status,
          });

          // Check if expired
          if (data.expiresAt && data.expiresAt.toMillis() < Date.now()) {
            console.log(`[API /invitations/[token]] ❌ Invitation expired`);
            return NextResponse.json(
              { error: 'Invitation has expired' },
              { status: 410 }
            );
          }

          // Return invitation data
          return NextResponse.json({
            id: invitationDoc.id,
            token: data.invitationToken || data.token || invitationDoc.id,
            email: data.email,
            companyId: data.companyId,
            branchId: data.branchId || null,
            role: data.role,
            invitedBy: data.invitedBy,
            expiresAt: data.expiresAt?.toMillis?.() || null,
            accepted: data.status !== 'pending',
            createdAt: data.createdAt?.toMillis?.() || null,
          });
        }
      } catch (error: any) {
        console.error(`[API /invitations/[token]] Error checking old system with token ${tryToken}:`, error);
      }
    }

    console.log(`[API /invitations/[token]] ❌ Invitation not found with any token variant`);
    return NextResponse.json(
      { error: 'Invitation not found or invalid' },
      { status: 404 }
    );
  } catch (error: any) {
    console.error('[API /invitations/[token]] Error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch invitation' },
      { status: 500 }
    );
  }
}

