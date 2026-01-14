'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function PurchaseReportsPage() {
  const router = useRouter();
  
  useEffect(() => {
    router.replace('/dashboard/reports/purchases/summary');
  }, [router]);

  return null;
}
