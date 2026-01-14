'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { UserRole } from '@/types';

interface AdminGuardProps {
  children: React.ReactNode;
}

export default function AdminGuard({ children }: AdminGuardProps) {
  const { userProfile, loading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!loading && userProfile) {
      const hasGlobalAccess = 
        userProfile.role === UserRole.COMPANY_ADMIN || 
        userProfile.role === UserRole.SUPER_ADMIN;

      if (!hasGlobalAccess) {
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

  const hasGlobalAccess = 
    userProfile.role === UserRole.COMPANY_ADMIN || 
    userProfile.role === UserRole.SUPER_ADMIN;

  if (!hasGlobalAccess) {
    return null;
  }

  return <>{children}</>;
}

