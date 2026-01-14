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

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    if (!adminAuth || !adminDb) {
      return NextResponse.json(
        { error: 'Server configuration error. Firebase Admin not initialized.' },
        { status: 500 }
      );
    }

    const { userId } = await params;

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

    const currentUserId = decodedToken.uid;
    
    // Get current user profile from Firestore
    const currentUserDoc = await adminDb.collection('users').doc(currentUserId).get();
    if (!currentUserDoc.exists) {
      return NextResponse.json(
        { error: 'User profile not found. Please log out and log back in.' },
        { status: 404 }
      );
    }

    const currentUserData = currentUserDoc.data()!;
    const currentUserRole = currentUserData.role;
    const currentUserCompanyId = currentUserData.companyId;

    // Verify user is admin
    if (currentUserRole !== 'company_admin' && currentUserRole !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only company admins and super admins can update user roles.' },
        { status: 403 }
      );
    }

    // Get target user
    const targetUserDoc = await adminDb.collection('users').doc(userId).get();
    if (!targetUserDoc.exists) {
      return NextResponse.json(
        { error: 'User not found.' },
        { status: 404 }
      );
    }

    const targetUserData = targetUserDoc.data()!;

    // Verify target user is in the same company
    if (targetUserData.companyId !== currentUserCompanyId) {
      return NextResponse.json(
        { error: 'You can only update users in your own company.' },
        { status: 403 }
      );
    }

    // Prevent self-demotion from company_admin
    if (userId === currentUserId && targetUserData.role === 'company_admin') {
      return NextResponse.json(
        { error: 'You cannot change your own role as a company admin.' },
        { status: 403 }
      );
    }

    // Parse request body
    const body = await req.json();
    const { role } = body;

    if (!role) {
      return NextResponse.json(
        { error: 'Missing required field: role' },
        { status: 400 }
      );
    }

    // Validate role
    const validRoles = ['cashier', 'stock_clerk', 'branch_manager', 'accountant', 'company_admin'];
    if (!validRoles.includes(role)) {
      return NextResponse.json(
        { error: 'Invalid role.' },
        { status: 400 }
      );
    }

    // Update user role
    await adminDb.collection('users').doc(userId).update({
      role,
      updatedAt: Timestamp.now(),
    });

    return NextResponse.json({
      success: true,
      message: 'User role updated successfully',
    });
  } catch (error: any) {
    console.error('Error updating user role:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to update user role' },
      { status: 500 }
    );
  }
}

