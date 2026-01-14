import { NextRequest, NextResponse } from 'next/server';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import admin from '@/lib/firebase/admin';
import { canAddUser } from '@/lib/services/subscription';
import { CompanyMemberRole, MembershipStatus } from '@/types/membership';
import { canInviteUsers, getMaxAssignableRole, canManageRole } from '@/lib/utils/permissions-backend';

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

export async function POST(req: NextRequest) {
  try {
    if (!adminAuth || !adminDb) {
      return NextResponse.json(
        { error: 'Server configuration error. Firebase Admin not initialized.' },
        { status: 500 }
      );
    }

    // Get auth token
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized. Missing authorization header.' },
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

    // Get user's company membership
    const membersRef = adminDb.collection('companyMembers');
    const memberQuery = membersRef
      .where('userId', '==', userId)
      .where('status', '==', MembershipStatus.ACTIVE)
      .limit(1);
    
    const memberSnapshot = await memberQuery.get();
    
    if (memberSnapshot.empty) {
      return NextResponse.json(
        { error: 'You must be a company member to invite users. Please contact your administrator.' },
        { status: 403 }
      );
    }

    const memberDoc = memberSnapshot.docs[0];
    const member = memberDoc.data();
    const memberRole = member.role as CompanyMemberRole;
    const companyId = member.companyId;

    // Check if user can invite
    if (!canInviteUsers(memberRole)) {
      return NextResponse.json(
        { error: 'You do not have permission to invite users.' },
        { status: 403 }
      );
    }

    // Parse request body
    const body = await req.json();
    const { email, role, branchId } = body;

    // Normalize and validate
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const requestedRole = typeof role === 'string' ? role.trim().toUpperCase() : '';
    const validBranchId = branchId && typeof branchId === 'string' && branchId.trim() ? branchId.trim() : null;

    if (!normalizedEmail || !requestedRole) {
      return NextResponse.json(
        { error: 'Missing required fields: email and role' },
        { status: 400 }
      );
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return NextResponse.json(
        { error: 'Invalid email address format' },
        { status: 400 }
      );
    }

    // Validate role
    if (!Object.values(CompanyMemberRole).includes(requestedRole as CompanyMemberRole)) {
      return NextResponse.json(
        { error: 'Invalid role' },
        { status: 400 }
      );
    }

    const targetRole = requestedRole as CompanyMemberRole;

    // Check if manager can assign this role
    const maxAssignable = getMaxAssignableRole(memberRole);
    if (!maxAssignable || !canManageRole(memberRole, targetRole)) {
      return NextResponse.json(
        { error: 'You do not have permission to assign this role.' },
        { status: 403 }
      );
    }

    // Check subscription limits
    const canAdd = await canAddUser(companyId);
    if (!canAdd) {
      return NextResponse.json(
        { error: 'User limit reached. Please upgrade your subscription.' },
        { status: 403 }
      );
    }

    // Validate branch if provided
    if (validBranchId) {
      const branchDoc = await adminDb.collection('branches').doc(validBranchId).get();
      if (!branchDoc.exists) {
        return NextResponse.json(
          { error: 'Invalid branch ID' },
          { status: 400 }
        );
      }
      const branchData = branchDoc.data()!;
      if (branchData.companyId !== companyId) {
        return NextResponse.json(
          { error: 'Branch does not belong to your company' },
          { status: 403 }
        );
      }
    }

    // Check if user with this email already exists
    // User identities are stored in the 'users' collection
    const userIdentitiesRef = adminDb.collection('users');
    const usersByEmail = await userIdentitiesRef
      .where('email', '==', normalizedEmail)
      .limit(1)
      .get();
    
    if (!usersByEmail.empty) {
      const existingUserId = usersByEmail.docs[0].id;
      
      // Check if user already has membership in this company
      const existingMemberQuery = membersRef
        .where('userId', '==', existingUserId)
        .where('companyId', '==', companyId)
        .where('status', '==', MembershipStatus.ACTIVE)
        .limit(1);
      
      const existingMemberSnapshot = await existingMemberQuery.get();
      if (!existingMemberSnapshot.empty) {
        return NextResponse.json(
          { error: 'User with this email already has membership in your company' },
          { status: 409 }
        );
      }

      // Check if user exists in another company
      const allMembershipsQuery = membersRef
        .where('userId', '==', existingUserId)
        .where('status', '==', MembershipStatus.ACTIVE);
      
      const allMembershipsSnapshot = await allMembershipsQuery.get();
      if (!allMembershipsSnapshot.empty) {
        const otherCompanyMember = allMembershipsSnapshot.docs[0].data();
        if (otherCompanyMember.companyId !== companyId) {
          const otherCompanyDoc = await adminDb.collection('companies').doc(otherCompanyMember.companyId).get();
          const otherCompanyName = otherCompanyDoc.exists ? otherCompanyDoc.data()!.name : 'another company';
          return NextResponse.json(
            { error: `This email is already registered with ${otherCompanyName}. Users cannot belong to multiple companies.` },
            { status: 409 }
          );
        }
      }
    }

    // Check for existing pending invitations
    const invitationsRef = adminDb.collection('invitations');
    const existingInvitationsQuery = invitationsRef
      .where('email', '==', normalizedEmail)
      .where('companyId', '==', companyId)
      .where('accepted', '==', false);
    const existingInvitationsSnapshot = await existingInvitationsQuery.get();
    
    if (!existingInvitationsSnapshot.empty) {
      return NextResponse.json(
        { error: 'A pending invitation already exists for this email' },
        { status: 409 }
      );
    }

    // Generate secure token (using crypto from Node.js)
    const crypto = await import('crypto');
    const token = crypto.randomBytes(32).toString('hex');
    
    const now = Timestamp.now();
    const expiresAt = Timestamp.fromMillis(now.toMillis() + 72 * 60 * 60 * 1000); // 72 hours

    // Create invitation document (use token as document ID)
    const invitationRef = invitationsRef.doc(token);
    const invitationData: any = {
      token,
      email: normalizedEmail,
      companyId,
      role: targetRole,
      invitedBy: userId,
      expiresAt,
      accepted: false,
      createdAt: now,
    };

    // Only include branchId if it's provided (Firestore doesn't allow undefined or null)
    if (validBranchId && validBranchId.trim()) {
      invitationData.branchId = validBranchId.trim();
    }

    await invitationRef.set(invitationData);

    // Get company name for email
    const companyDoc = await adminDb.collection('companies').doc(companyId).get();
    const companyName = companyDoc.exists ? companyDoc.data()!.name : 'Your Company';

    // Get branch name if applicable
    let branchName: string | undefined;
    if (validBranchId) {
      const branchDoc = await adminDb.collection('branches').doc(validBranchId).get();
      if (branchDoc.exists) {
        branchName = branchDoc.data()!.name;
      }
    }

    // Generate invitation link
    const origin = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const invitationLink = `${origin}/invite/${token}`;

    // Import email templates
    const { generateInvitationEmailHTML, generateInvitationEmailText } = await import('@/lib/utils/email-templates');

    // Generate email content
    const html = generateInvitationEmailHTML({
      companyName,
      invitationLink,
      role: targetRole,
      branchName,
      expiresIn: '3 days',
    });

    const text = generateInvitationEmailText({
      companyName,
      invitationLink,
      role: targetRole,
      branchName,
      expiresIn: '3 days',
    });

    // Send email via API route
    try {
      const emailResponse = await fetch(`${origin}/api/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: normalizedEmail,
          subject: `You've been invited to join ${companyName} on BranchMaster POS`,
          html,
          text,
        }),
      });

      if (!emailResponse.ok) {
        console.error('Failed to send invitation email:', {
          status: emailResponse.status,
          email: normalizedEmail,
        });
      }
    } catch (emailError: any) {
      console.error('Error sending invitation email:', emailError.message);
      // Don't fail the request if email fails
    }

    return NextResponse.json({
      success: true,
      invitationId: invitationRef.id,
      token,
      message: 'Invitation created and email sent successfully',
    });
  } catch (error: any) {
    console.error('Error creating invitation:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create invitation' },
      { status: 500 }
    );
  }
}

