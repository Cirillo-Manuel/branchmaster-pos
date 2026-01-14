'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { getInvitationByToken, acceptInvitationAndCreateAccount } from '@/lib/services/user-invitations';
import { UserInvitation } from '@/types/membership';

/**
 * ⚠️ DEPRECATED: This page is no longer used with Clerk authentication
 * 
 * Invitation acceptance now redirects to Clerk sign-up flow.
 * This file is kept for reference but should not be accessed.
 */
export default function InviteAcceptancePage() {
  const router = useRouter();
  const params = useParams();
  const token = params.token as string;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>('This invitation page is no longer available. Please use the sign-up link provided in your invitation email.');

  useEffect(() => {
    // Redirect to Clerk sign-up
    router.push('/sign-up');
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center px-4">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Redirecting...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-xl bg-white rounded-2xl shadow-lg p-8">
          <div className="text-center mb-6">
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100 mb-4">
              <svg
                className="h-6 w-6 text-red-600"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path d="M6 18L18 6M6 6l12 12"></path>
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Invitation Page Deprecated</h1>
            <p className="text-gray-600 mb-6">{error}</p>
          </div>
          
          <div className="space-y-3">
            <button
              onClick={() => router.push('/sign-in')}
              className="w-full py-3 rounded-lg font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition"
            >
              Go to Sign In
            </button>
            <Link
              href="/sign-up"
              className="block text-center text-sm text-emerald-600 hover:text-emerald-700 font-medium"
            >
              Go to Sign Up
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
