'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * ⚠️ DEPRECATED: This page is no longer used with Clerk authentication
 * 
 * Invitation acceptance now redirects to Clerk sign-up flow.
 * This file is kept for reference but should not be accessed.
 */
export default function InviteAcceptancePageV2() {
  const router = useRouter();

  useEffect(() => {
    // Redirect to Clerk sign-up
    router.push('/sign-up');
  }, [router]);

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center px-4">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto"></div>
        <p className="mt-4 text-gray-600">Redirecting...</p>
      </div>
    </div>
  );
}
