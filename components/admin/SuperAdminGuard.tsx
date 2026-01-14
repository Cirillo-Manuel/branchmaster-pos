'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { UserRole } from '@/types';

interface SuperAdminGuardProps {
  children: React.ReactNode;
}

export default function SuperAdminGuard({ children }: SuperAdminGuardProps) {
  const { userProfile, loading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!loading && userProfile) {
      const isSuperAdmin = userProfile.role === UserRole.SUPER_ADMIN;

      if (!isSuperAdmin) {
        router.push('/dashboard');
      }
    } else if (!loading && !userProfile) {
      router.push('/sign-in');
    }
  }, [userProfile, loading, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!userProfile) {
    return null;
  }

  const isSuperAdmin = userProfile.role === UserRole.SUPER_ADMIN;

  if (!isSuperAdmin) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
          <p className="text-gray-600">You need super admin privileges to access this page.</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

