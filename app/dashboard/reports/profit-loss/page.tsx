'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ProfitLossReportsPage() {
  const router = useRouter();
  
  useEffect(() => {
    router.replace('/dashboard/reports/profit-loss/summary');
  }, [router]);

  return null;
}
