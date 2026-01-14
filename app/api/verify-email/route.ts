import { NextRequest, NextResponse } from 'next/server';
import { doc, getDoc, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

interface VerificationToken {
  userId: string;
  email: string;
  token: string;
  createdAt: Timestamp;
  expiresAt: Timestamp;
  verified: boolean;
}


/**
 * POST /api/verify-email - Send verification email
 * NOTE: This endpoint is deprecated. Verification tokens are now created client-side.
 * This endpoint is kept for backward compatibility but may be removed in the future.
 */
export async function POST(request: NextRequest) {
  return NextResponse.json(
    { error: 'This endpoint is no longer used. Verification tokens are created client-side.' },
    { status: 410 } // Gone
  );
}

/**
 * GET /api/verify-email?token=xxx - Verify email token
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const token = searchParams.get('token');

    if (!token) {
      return NextResponse.json(
        { error: 'Missing verification token' },
        { status: 400 }
      );
    }

    // Get verification token from Firestore
    const verificationDoc = await getDoc(doc(db, 'emailVerifications', token));

    if (!verificationDoc.exists()) {
      return NextResponse.json(
        { error: 'Invalid verification token' },
        { status: 400 }
      );
    }

    const verification = verificationDoc.data() as VerificationToken;

    // Check if already verified
    if (verification.verified) {
      return NextResponse.json(
        { error: 'Email already verified' },
        { status: 400 }
      );
    }

    // Check if expired
    if (verification.expiresAt.toMillis() < Date.now()) {
      return NextResponse.json(
        { error: 'Verification token has expired' },
        { status: 400 }
      );
    }

    // Mark as verified
    await setDoc(
      doc(db, 'emailVerifications', token),
      { verified: true },
      { merge: true }
    );

    // Update user's emailVerified status in Firebase Auth
    // Note: This requires admin SDK or a server-side function
    // For now, we'll mark it in Firestore and the client can check this
    
    // Store verification status in user document
    await setDoc(
      doc(db, 'users', verification.userId),
      { emailVerified: true, emailVerifiedAt: Timestamp.now() },
      { merge: true }
    );

    return NextResponse.json({
      success: true,
      message: 'Email verified successfully',
      userId: verification.userId,
    });
  } catch (error: any) {
    console.error('Error verifying email:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to verify email' },
      { status: 500 }
    );
  }
}

