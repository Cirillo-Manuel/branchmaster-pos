import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase/admin';
import { assertAccess, AuthError } from '@/lib/auth/assertAccess';
import { UserRole } from '@/types';

/**
 * Update member role
 * 
 * POST /api/v2/members/[memberId]/role
 * Body: { role: UserRole, companyId: string }
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { memberId: string } }
) {
  try {
    const { role, companyId } = await req.json();

    if (!companyId || !role) {
      return NextResponse.json(
        { error: 'Missing required fields: role, companyId' },
        { status: 400 }
      );
    }

    // Assert access - only company admins can update roles
    await assertAccess({
      allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.SUPER_ADMIN],
      companyId,
    });

    const adminDb = getAdminFirestore();
    
    // Update user role
    const { Timestamp } = await import('firebase-admin/firestore');
    await adminDb.doc(`users/${params.memberId}`).update({
      role,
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
    
    console.error('[update-member-role] Error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to update member role' },
      { status: 500 }
    );
  }
}
