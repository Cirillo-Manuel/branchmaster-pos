import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase/admin';
import { assertAccess, AuthError } from '@/lib/auth/assertAccess';
import { UserRole } from '@/types';

/**
 * Suspend a member
 * 
 * POST /api/v2/members/[memberId]/suspend
 * Body: { companyId: string }
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { memberId: string } }
) {
  try {
    const { companyId } = await req.json();

    if (!companyId) {
      return NextResponse.json(
        { error: 'Missing required field: companyId' },
        { status: 400 }
      );
    }

    // Assert access - only company admins can suspend members
    await assertAccess({
      allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.SUPER_ADMIN],
      companyId,
    });

    const adminDb = getAdminFirestore();
    
    // Update user to inactive
    const { Timestamp } = await import('firebase-admin/firestore');
    await adminDb.doc(`users/${params.memberId}`).update({
      isActive: false,
      updatedAt: Timestamp.now(),
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: 403 }
      );
    }
    
    console.error('[suspend-member] Error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to suspend member' },
      { status: 500 }
    );
  }
}
