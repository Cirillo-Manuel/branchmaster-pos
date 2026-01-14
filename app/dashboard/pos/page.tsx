'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import POSInterface from '@/components/pos/POSInterface';
import { useHeader } from '@/components/layout/HeaderContext';
import Button from '@/components/ui/button';

/**
 * POS Page (authentication removed)
 * 
 * NOTE: Authentication system has been removed. This page now works without auth checks.
 */
export default function POSPage() {
  const router = useRouter();
  const { loading, initialized } = useAuthStore();
  const { setTitle, setActions } = useHeader();

  // Set header title and actions
  useEffect(() => {
    setTitle('Point of Sale');
    setActions(
      <Button
        variant="outline"
        size="sm"
        onClick={() => router.push('/dashboard')}
      >
        Back to Dashboard
      </Button>
    );

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, router]);

  return (
    <div className="h-full overflow-hidden">
      <POSInterface />
    </div>
  );
}
