'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Redirect from /dashboard/sms to /dashboard/admin/sms
 */
export default function SMSRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/dashboard/admin/sms');
  }, [router]);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
        <p className="mt-4 text-gray-600">Redirecting to SMS configuration...</p>
      </div>
    </div>
  );
}

