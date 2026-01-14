'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function StockReportsPage() {
  const router = useRouter();
  
  useEffect(() => {
    router.replace('/dashboard/reports/stock/summary');
  }, [router]);

  return null;
}
