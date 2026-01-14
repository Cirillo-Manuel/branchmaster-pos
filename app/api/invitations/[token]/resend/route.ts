import { NextRequest, NextResponse } from 'next/server';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import admin from '@/lib/firebase/admin';
import { generateInvitationEmailHTML, generateInvitationEmailText } from '@/lib/utils/email-templates';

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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    if (!adminAuth || !adminDb) {
      return NextResponse.json(
        { error: 'Server configuration error.' },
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
    
    // Resolve params (Next.js 16+ uses Promise)
    const { token } = await params;

    // Validate token
    if (!token) {
      console.error('[resend] Token is missing:', { 
        token, 
        type: typeof token, 
        url: req.url,
        pathname: new URL(req.url).pathname
      });
      return NextResponse.json(
        { error: 'Invalid invitation token. Token is missing.' },
        { status: 400 }
      );
    }

    if (typeof token !== 'string') {
      console.error('[resend] Token is not a string:', { 
        token, 
        type: typeof token
      });
      return NextResponse.json(
        { error: 'Invalid invitation token. Token must be a string.' },
        { status: 400 }
      );
    }

    const normalizedToken = token.trim();
    
    if (normalizedToken.length === 0) {
      console.error('[resend] Token is empty after trim:', { 
        originalToken: token,
        normalizedToken,
        tokenLength: token.length
      });
      return NextResponse.json(
        { error: 'Invalid invitation token. Token is empty.' },
        { status: 400 }
      );
    }

    console.log('[resend] Processing resend for token:', {
      tokenPrefix: normalizedToken.substring(0, 20) + '...',
      tokenLength: normalizedToken.length,
    });

    // Get invitation
    const invitationsRef = adminDb.collection('invitations');
    const invitationDoc = await invitationsRef.doc(normalizedToken).get();

    if (!invitationDoc.exists) {
      // Also check old userInvitations collection
      const oldInvitationsRef = adminDb.collection('userInvitations');
      const oldInvitationQuery = oldInvitationsRef.where('invitationToken', '==', token).limit(1);
      const oldInvitationSnapshot = await oldInvitationQuery.get();
      
      if (oldInvitationSnapshot.empty) {
        return NextResponse.json(
          { error: 'Invitation not found.' },
          { status: 404 }
        );
      }

      const oldInvitation = oldInvitationSnapshot.docs[0].data();
      if (oldInvitation.status !== 'pending') {
        return NextResponse.json(
          { error: 'Invitation is not pending.' },
          { status: 400 }
        );
      }

      // Get company info
      const companyId = oldInvitation.companyId;
      if (!companyId || typeof companyId !== 'string' || companyId.trim().length === 0) {
        console.error('[resend] Invalid companyId in old invitation:', { companyId, token: normalizedToken });
        return NextResponse.json(
          { error: 'Invalid company ID in invitation.' },
          { status: 400 }
        );
      }

      const companyDoc = await adminDb.collection('companies').doc(companyId.trim()).get();
      const companyName = companyDoc.exists ? companyDoc.data()!.name : 'Your Company';

      // Get branch info if applicable
      let branchName: string | undefined;
      if (oldInvitation.branchId && typeof oldInvitation.branchId === 'string' && oldInvitation.branchId.trim().length > 0) {
        const branchDoc = await adminDb.collection('branches').doc(oldInvitation.branchId.trim()).get();
        branchName = branchDoc.exists ? branchDoc.data()!.name : undefined;
      }

      const origin = process.env.NEXT_PUBLIC_APP_URL || req.headers.get('origin') || 'http://localhost:3000';
      const invitationLink = `${origin}/invite/${normalizedToken}`;

      // Format role for display
      const roleLabel = oldInvitation.role?.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()) || oldInvitation.role || 'Member';

      // Generate email content
      const html = generateInvitationEmailHTML({
        companyName,
        invitationLink,
        role: roleLabel,
        branchName,
        expiresIn: '7 days',
      });

      const text = generateInvitationEmailText({
        companyName,
        invitationLink,
        role: roleLabel,
        branchName,
        expiresIn: '7 days',
      });

      // Send email
      try {
        const emailResponse = await fetch(`${origin}/api/send-email`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: oldInvitation.email,
            subject: `You've been invited to join ${companyName} on BranchMaster POS`,
            html,
            text,
          }),
        });

        if (!emailResponse.ok) {
          const errorData = await emailResponse.json().catch(() => ({ error: 'Unknown error' }));
          console.error('[resend] Failed to resend invitation email (old system):', {
            status: emailResponse.status,
            statusText: emailResponse.statusText,
            error: errorData,
            email: oldInvitation.email,
          });
          return NextResponse.json(
            { error: 'Failed to send email', details: errorData },
            { status: 500 }
          );
        }

        const emailResult = await emailResponse.json().catch(() => ({}));
        console.log('[resend] Invitation email resent successfully (old system):', {
          email: oldInvitation.email,
          messageId: emailResult.messageId,
        });
      } catch (emailError: any) {
        console.error('[resend] Error sending invitation email (old system):', {
          error: emailError.message,
          stack: emailError.stack,
          email: oldInvitation.email,
        });
        return NextResponse.json(
          { error: 'Failed to send email', details: emailError.message },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Invitation email resent successfully',
      });
    }

    const invitation = invitationDoc.data()!;

    // Check if invitation is already accepted
    if (invitation.accepted) {
      return NextResponse.json(
        { error: 'Invitation has already been accepted.' },
        { status: 400 }
      );
    }

    // Check if invitation is expired
    const expiresAt = invitation.expiresAt?.toMillis?.() || invitation.expiresAt?.seconds * 1000 || 0;
    if (expiresAt < Date.now()) {
      return NextResponse.json(
        { error: 'Invitation has expired.' },
        { status: 400 }
      );
    }

    // Get company info
    const companyId = invitation.companyId;
    if (!companyId || typeof companyId !== 'string' || companyId.trim().length === 0) {
      console.error('[resend] Invalid companyId in invitation:', { companyId, token: normalizedToken });
      return NextResponse.json(
        { error: 'Invalid company ID in invitation.' },
        { status: 400 }
      );
    }

    const companyDoc = await adminDb.collection('companies').doc(companyId.trim()).get();
    const companyName = companyDoc.exists ? companyDoc.data()!.name : 'Your Company';

    // Get branch info if applicable
    let branchName: string | undefined;
    if (invitation.branchId && typeof invitation.branchId === 'string' && invitation.branchId.trim().length > 0) {
      const branchDoc = await adminDb.collection('branches').doc(invitation.branchId.trim()).get();
      branchName = branchDoc.exists ? branchDoc.data()!.name : undefined;
    }

    const origin = process.env.NEXT_PUBLIC_APP_URL || req.headers.get('origin') || 'http://localhost:3000';
    const invitationLink = `${origin}/invite/${token}`;

    // Format role for display
    const roleLabel = invitation.role?.replace(/_/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()) || invitation.role || 'Member';

    // Generate email content
    const html = generateInvitationEmailHTML({
      companyName,
      invitationLink,
      role: roleLabel,
      branchName,
      expiresIn: '3 days',
    });

    const text = generateInvitationEmailText({
      companyName,
      invitationLink,
      role: roleLabel,
      branchName,
      expiresIn: '3 days',
    });

    // Send email
    try {
      const emailResponse = await fetch(`${origin}/api/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: invitation.email,
          subject: `You've been invited to join ${companyName} on BranchMaster POS`,
          html,
          text,
        }),
      });

      if (!emailResponse.ok) {
        const errorData = await emailResponse.json().catch(() => ({ error: 'Unknown error' }));
        console.error('[resend] Failed to resend invitation email:', {
          status: emailResponse.status,
          statusText: emailResponse.statusText,
          error: errorData,
          email: invitation.email,
          origin,
        });
        return NextResponse.json(
          { error: 'Failed to send email', details: errorData },
          { status: 500 }
        );
      }

      const emailResult = await emailResponse.json().catch(() => ({}));
      console.log('[resend] Invitation email resent successfully:', {
        email: invitation.email,
        messageId: emailResult.messageId,
      });
    } catch (emailError: any) {
      console.error('[resend] Error sending invitation email:', {
        error: emailError.message,
        stack: emailError.stack,
        email: invitation.email,
        origin,
      });
      return NextResponse.json(
        { error: 'Failed to send email', details: emailError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Invitation email resent successfully',
    });
  } catch (error: any) {
    console.error('Error resending invitation:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to resend invitation' },
      { status: 500 }
    );
  }
}

