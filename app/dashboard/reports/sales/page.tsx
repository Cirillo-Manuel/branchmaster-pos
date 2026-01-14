'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import SalesSummaryPage from './summary/page';

export default function SalesReportsPage() {
  const router = useRouter();

  // Redirect to summary page by default
  useEffect(() => {
    router.replace('/dashboard/reports/sales/summary');
  }, [router]);

  // Show summary while redirecting
  return <SalesSummaryPage />;
}
