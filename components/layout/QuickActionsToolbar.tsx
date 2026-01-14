'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownCircle, ArrowUpCircle, Receipt } from 'lucide-react';
import Button from '@/components/ui/button';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import PayInDialog from '@/components/accounting/PayInDialog';
import PayOutDialog from '@/components/accounting/PayOutDialog';

export default function QuickActionsToolbar() {
  const router = useRouter();
  const { branchId } = useBranchFilter();
  const [showPayInDialog, setShowPayInDialog] = useState(false);
  const [showPayOutDialog, setShowPayOutDialog] = useState(false);

  const handlePayIn = () => {
    setShowPayInDialog(true);
  };

  const handlePayOut = () => {
    setShowPayOutDialog(true);
  };

  const handleExpense = () => {
    // Navigate to expense reports page (or expense creation if available)
    router.push('/dashboard/reports/expenses');
  };

  return (
    <>
      <div className="flex items-center gap-1 border-r border-gray-200 pr-3 mr-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={handlePayIn}
          title="Pay In"
          className="flex items-center gap-1.5 hover:bg-green-50 hover:text-green-700 text-gray-700"
          disabled={!branchId}
        >
          <ArrowDownCircle className="w-4 h-4" />
          <span className="hidden lg:inline text-xs font-medium">Pay In</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={handlePayOut}
          title="Pay Out"
          className="flex items-center gap-1.5 hover:bg-red-50 hover:text-red-700 text-gray-700"
          disabled={!branchId}
        >
          <ArrowUpCircle className="w-4 h-4" />
          <span className="hidden lg:inline text-xs font-medium">Pay Out</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleExpense}
          title="Expenses"
          className="flex items-center gap-1.5 hover:bg-orange-50 hover:text-orange-700 text-gray-700"
          disabled={!branchId}
        >
          <Receipt className="w-4 h-4" />
          <span className="hidden lg:inline text-xs font-medium">Expense</span>
        </Button>
      </div>
      <PayInDialog 
        open={showPayInDialog} 
        onClose={() => setShowPayInDialog(false)} 
      />
      <PayOutDialog 
        open={showPayOutDialog} 
        onClose={() => setShowPayOutDialog(false)} 
      />
    </>
  );
}

