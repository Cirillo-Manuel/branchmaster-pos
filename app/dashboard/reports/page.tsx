'use client';

import { useRouter } from 'next/navigation';
import { useHeader } from '@/components/layout/HeaderContext';
import { useEffect } from 'react';
import { BarChart3, FileText } from 'lucide-react';

/**
 * Reports Index Page
 * Shows empty state when no report is selected
 * The sub-menu is provided by the layout.tsx
 */
export default function ReportsPage() {
  const { setTitle } = useHeader();
  const router = useRouter();

  useEffect(() => {
    setTitle('Reports');
    return () => setTitle(null);
  }, [setTitle]);

  // Auto-redirect to first report (Sale) or show empty state
  // For Vyapar-style, we show empty state until user selects a report
  return (
    <div className="h-full w-full flex items-center justify-center bg-[#F8FAFC]">
      <div className="text-center max-w-md px-6">
        <div className="mb-6 flex justify-center">
          <div className="p-4 bg-[#F1F5F9] rounded-full">
            <BarChart3 className="w-12 h-12 text-[#94A3B8]" />
          </div>
        </div>
        <h2 className="text-xl font-semibold text-[#0F172A] mb-2">Select a Report</h2>
        <p className="text-sm text-[#475569] mb-6">
          Choose a report from the menu on the left to view detailed information and analytics.
        </p>
        <button
          onClick={() => router.push('/dashboard/reports/sales/summary')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] text-white rounded-md text-sm font-medium hover:bg-[#1D4ED8] transition-colors"
        >
          <FileText className="w-4 h-4" />
          View Sales Summary
        </button>
      </div>
    </div>
  );
}

