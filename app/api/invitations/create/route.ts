import { NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase/admin';
import { canAddUser } from '@/lib/services/subscription';
import crypto from 'crypto';

// Firebase Admin is initialized in @/lib/firebase/admin
// This ensures consistent initialization with support for FIREBASE_ADMIN_KEY_BASE64
// Using lazy getters to avoid initialization errors during build

// Generate secure invitation token
function generateInvitationToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export async function POST(req: NextRequest) {
  try {
    // Get admin instances first
    let adminAuth, adminDb;
    try {
      adminAuth = getAdminAuth();
      adminDb = getAdminFirestore();
    } catch (error) {
      return NextResponse.json(
        { error: 'Server configuration error: Firebase Admin not initialized. Please check FIREBASE_ADMIN_KEY_BASE64 environment variable.' },
        { status: 500 }
      );
    }

    // Get auth token from request
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized. Missing or invalid authorization header.' },
        { status: 401 }
      );
    }

    const idToken = authHeader.split('Bearer ')[1];
    
    // Verify the token and get user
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
    
    // Get user profile from Firestore
    const userDoc = await adminDb.collection('users').doc(userId).get();
    if (!userDoc.exists) {
      return NextResponse.json(
        { error: 'User profile not found. Please log out and log back in.' },
        { status: 404 }
      );
    }

    const userData = userDoc.data()!;
    const userRole = userData.role;
    const userCompanyId = userData.companyId;

    // Verify user is admin
    if (userRole !== 'company_admin' && userRole !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only company admins and super admins can invite users.' },
        { status: 403 }
      );
    }

    // Parse request body
    const body = await req.json();
    const { email, companyId, role, branchId } = body;

    // Validate input
    if (!email || typeof email !== 'string' || !email.trim()) {
      return NextResponse.json(
        { error: 'Missing or invalid email address' },
        { status: 400 }
      );
    }

    if (!companyId || typeof companyId !== 'string' || !companyId.trim()) {
      return NextResponse.json(
        { error: 'Missing or invalid companyId' },
        { status: 400 }
      );
    }

    if (!role || typeof role !== 'string' || !role.trim()) {
      return NextResponse.json(
        { error: 'Missing or invalid role' },
        { status: 400 }
      );
    }

    // Normalize email, companyId, and role (trim and lowercase email)
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedCompanyId = companyId.trim();
    const normalizedRole = role.trim();

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return NextResponse.json(
        { error: 'Invalid email address format' },
        { status: 400 }
      );
    }

    // Verify companyId matches user's company
    if (userCompanyId !== normalizedCompanyId) {
      return NextResponse.json(
        { error: 'Company ID mismatch. You can only invite users to your own company.' },
        { status: 403 }
      );
    }

    // Check subscription limits
    const canAdd = await canAddUser(normalizedCompanyId);
    if (!canAdd) {
      return NextResponse.json(
        { error: 'User limit reached. Please upgrade your subscription to add more users.' },
        { status: 403 }
      );
    }

    // Validate branch if provided (check for both null/undefined and empty string)
    const validBranchId = branchId && typeof branchId === 'string' && branchId.trim() ? branchId.trim() : null;
    if (validBranchId) {
      const branchDoc = await adminDb.collection('branches').doc(validBranchId).get();
      if (!branchDoc.exists) {
        return NextResponse.json(
          { error: 'Invalid branch ID' },
          { status: 400 }
        );
      }
      const branchData = branchDoc.data()!;
      if (branchData.companyId !== normalizedCompanyId) {
        return NextResponse.json(
          { error: 'Branch does not belong to your company' },
          { status: 403 }
        );
      }
    }

    // Check if email already exists in Firebase Auth (across all companies)
    try {
      const existingUserRecord = await getAdminAuth().getUserByEmail(normalizedEmail);
      
      // User exists in Firebase Auth - check which company they belong to
      const existingUsers = await adminDb
        .collection('users')
        .where('email', '==', normalizedEmail)
        .limit(1)
        .get();

      if (!existingUsers.empty) {
        const existingUser = existingUsers.docs[0].data();
        const existingCompanyId = existingUser?.companyId;
        
        if (existingCompanyId === normalizedCompanyId) {
          return NextResponse.json(
            { error: 'User with this email already exists in your company' },
            { status: 409 }
          );
        } else {
          const otherCompanyDoc = await adminDb.collection('companies').doc(existingCompanyId).get();
          const otherCompanyName = otherCompanyDoc.exists ? otherCompanyDoc.data()!.name : 'another company';
          
          return NextResponse.json(
            { error: `This email is already registered with ${otherCompanyName}. Each email can only belong to one company.` },
            { status: 409 }
          );
        }
      } else {
        // User exists in Auth but not in Firestore - this shouldn't happen, but handle it
        return NextResponse.json(
          { error: 'This email is already registered. Please sign in with your existing account.' },
          { status: 409 }
        );
      }
    } catch (authError: any) {
      // If user doesn't exist in Auth (code: 'auth/user-not-found'), continue with invitation creation
      if (authError.code === 'auth/user-not-found') {
        // Email doesn't exist in Auth - proceed with invitation
      } else {
        console.error('[INVITATION] Error checking Firebase Auth:', authError);
        // For other errors, continue anyway - email check will happen during signup
      }
    }

    // Check for existing pending invitations (check both new and old systems)
    const existingInvitationsNew = await adminDb
      .collection('invitations')
      .where('email', '==', normalizedEmail)
      .where('companyId', '==', normalizedCompanyId)
      .where('accepted', '==', false)
      .limit(1)
      .get();

    const existingInvitationsOld = await adminDb
      .collection('userInvitations')
      .where('email', '==', normalizedEmail)
      .where('companyId', '==', normalizedCompanyId)
      .where('status', '==', 'pending')
      .limit(1)
      .get();

    if (!existingInvitationsNew.empty || !existingInvitationsOld.empty) {
      return NextResponse.json(
        { error: 'A pending invitation already exists for this email' },
        { status: 409 }
      );
    }

    // Generate invitation token
    const token = generateInvitationToken();
    const now = Timestamp.now();
    const expiresAt = Timestamp.fromMillis(now.toMillis() + 7 * 24 * 60 * 60 * 1000); // 7 days

    // Create invitation document in NEW system (invitations collection, token is document ID)
    const invitationRef = adminDb.collection('invitations').doc(token);
    const invitationData = {
      token,
      email: normalizedEmail,
      companyId: normalizedCompanyId,
      branchId: validBranchId || null,
      role: normalizedRole,
      invitedBy: userId,
      expiresAt,
      accepted: false,
      createdAt: now,
    };

    await invitationRef.set(invitationData);

    // Get company name for email
    const companyDoc = await adminDb.collection('companies').doc(normalizedCompanyId).get();
    const companyName = companyDoc.exists ? companyDoc.data()!.name : 'Your Company';

    // Get branch name if applicable
    let branchName: string | undefined;
    if (validBranchId) {
      const branchDoc = await adminDb.collection('branches').doc(validBranchId).get();
      if (branchDoc.exists) {
        branchName = branchDoc.data()!.name;
      }
    }

    // Generate invitation link with URL-encoded token
    const origin = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const encodedToken = encodeURIComponent(token);
    const invitationLink = `${origin}/invite/${encodedToken}`;

    // Import email templates and email service
    const { generateInvitationEmailHTML, generateInvitationEmailText } = await import('@/lib/utils/email-templates');
    const { sendEmail } = await import('@/lib/services/email');

    // Generate email content
    const html = generateInvitationEmailHTML({
      companyName,
      invitationLink,
      role: normalizedRole,
      branchName,
      expiresIn: '7 days',
    });

    const text = generateInvitationEmailText({
      companyName,
      invitationLink,
      role: normalizedRole,
      branchName,
      expiresIn: '7 days',
    });

    // Send email directly using email service (no HTTP fetch - serverless-friendly)
    let emailSent = false;
    let emailError: string | null = null;
    
    try {
      console.log('[INVITATION] Sending invitation email:', {
        email: normalizedEmail,
        companyId: normalizedCompanyId,
        invitationId: invitationRef.id,
      });

      const emailResult = await sendEmail({
        to: normalizedEmail,
        subject: `You've been invited to join ${companyName} on BranchMaster POS`,
        html,
        text,
        tags: ['invitation', 'user-invite'],
      });

      if (emailResult.success) {
        emailSent = true;
        console.log('[INVITATION] Invitation email sent successfully:', {
          email: normalizedEmail,
          invitationId: invitationRef.id,
          messageId: emailResult.messageId,
        });
      } else {
        emailError = emailResult.error || 'Unknown error';
        console.error('[INVITATION] Failed to send invitation email:', {
          email: normalizedEmail,
          invitationId: invitationRef.id,
          error: emailError,
          details: emailResult.details,
        });
      }
    } catch (emailException: any) {
      emailError = emailException.message || 'Exception while sending email';
      console.error('[INVITATION] Exception sending invitation email:', {
        email: normalizedEmail,
        invitationId: invitationRef.id,
        error: emailException.message,
        stack: emailException.stack,
      });
    }

    // Update invitation document with email status (for tracking)
    // This is non-critical - invitation is already created successfully
    try {
      const updateData: any = {
        emailSent: emailSent,
        emailError: emailError || null,
      };
      if (emailSent) {
        updateData.emailSentAt = Timestamp.now();
      }
      await invitationRef.update(updateData);
    } catch (updateError: any) {
      // Non-critical - invitation is already created
      console.warn('[INVITATION] Failed to update email status (non-critical):', {
        invitationId: invitationRef.id,
        error: updateError.message,
      });
    }

    return NextResponse.json({
      success: true,
      invitationId: invitationRef.id,
      emailSent: emailSent,
      message: emailSent 
        ? 'Invitation created and email sent successfully' 
        : `Invitation created but email failed to send: ${emailError || 'Unknown error'}`,
      ...(emailError && { emailError }),
    }, { status: emailSent ? 200 : 201 }); // 201 Created if email failed but invitation was created
  } catch (error: any) {
    console.error('Error creating invitation:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create invitation' },
      { status: 500 }
    );
  }
}

