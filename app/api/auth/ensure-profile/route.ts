import { NextRequest, NextResponse } from 'next/server';

/**
 * API route to ensure user profile exists in Firestore
 * 
 * NOTE: Authentication removed - this route is now disabled/returns error
 */
export async function POST(req: NextRequest) {
  return NextResponse.json(
    { error: 'Authentication system has been removed' },
    { status: 501 }
  );
}
