'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';

interface AuthGuardProps {
  children: React.ReactNode;
  requireAuth?: boolean;
  requireProfile?: boolean;
  requireCompany?: boolean;
}

/**
 * AuthGuard - Route protection (authentication removed)
 * 
 * NOTE: Authentication system has been removed. This component now only checks user profile from store.
 */
export default function AuthGuard({
  children,
  requireAuth = false,
  requireProfile = false,
  requireCompany = false,
}: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { userProfile, loading, initialized } = useAuthStore();

  // No authentication checks - just return children
  // Authentication system has been removed
  return <>{children}</>;
}
