'use client';

import { cn } from '@/lib/utils/cn';

interface SummaryFooterProps {
  moneyIn?: number;
  moneyOut?: number;
  netTotal?: number;
  additionalRows?: { label: string; value: number; color?: 'default' | 'green' | 'red' }[];
  className?: string;
}

/**
 * SummaryFooter - Fixed bottom summary bar (Vyapar Day Book style)
 * Shows totals with color coding (green for in, red for out)
 */
export default function SummaryFooter({
  moneyIn,
  moneyOut,
  netTotal,
  additionalRows = [],
  className,
}: SummaryFooterProps) {
  const formatCurrency = (amount: number | undefined) => {
    if (amount === undefined || amount === null) return '0.00';
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const getValueColor = (color?: 'default' | 'green' | 'red') => {
    switch (color) {
      case 'green':
        return 'text-[#16A34A]';
      case 'red':
        return 'text-[#DC2626]';
      default:
        return 'text-[#0F172A]';
    }
  };

  return (
    <div
      className={cn(
        'bg-white border-t border-[#E5E7EB] px-6 py-3 sticky bottom-0 z-20',
        className
      )}
    >
      <div className="flex items-center justify-end gap-8">
        {/* Additional Rows */}
        {additionalRows.map((row, index) => (
          <div key={index} className="flex items-center gap-4">
            <span className="text-sm font-medium text-[#475569]">{row.label}:</span>
            <span className={cn('text-base font-bold', getValueColor(row.color))}>
              {formatCurrency(row.value)}
            </span>
          </div>
        ))}

        {/* Money In */}
        {moneyIn !== undefined && (
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium text-[#475569]">Total Money-In:</span>
            <span className="text-base font-bold text-[#16A34A]">
              {formatCurrency(moneyIn)}
            </span>
          </div>
        )}

        {/* Money Out */}
        {moneyOut !== undefined && (
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium text-[#475569]">Total Money-Out:</span>
            <span className="text-base font-bold text-[#DC2626]">
              {formatCurrency(moneyOut)}
            </span>
          </div>
        )}

        {/* Net Total */}
        {netTotal !== undefined && (
          <div className="flex items-center gap-4 border-l border-[#E5E7EB] pl-8">
            <span className="text-sm font-semibold text-[#0F172A]">Net Total:</span>
            <span className="text-lg font-bold text-[#0F172A]">
              {formatCurrency(netTotal)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

