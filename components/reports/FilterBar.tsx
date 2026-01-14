'use client';

import { ReactNode } from 'react';
import { Calendar, Download, Printer } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface FilterBarProps {
  // Date Range
  dateRangeType?: 'thisMonth' | 'between';
  onDateRangeTypeChange?: (type: 'thisMonth' | 'between') => void;
  startDate?: string;
  endDate?: string;
  onStartDateChange?: (date: string) => void;
  onEndDateChange?: (date: string) => void;
  
  // Dropdowns
  filters?: {
    label: string;
    value: string;
    options: { label: string; value: string }[];
    onChange: (value: string) => void;
  }[];
  
  // Actions
  onExport?: () => void;
  onPrint?: () => void;
  
  // Additional actions (right-aligned)
  rightActions?: ReactNode;
  
  className?: string;
}

/**
 * FilterBar - Compact, inline filter bar matching Vyapar style
 * Desktop-first design with inline date selectors and dropdowns
 */
export default function FilterBar({
  dateRangeType = 'thisMonth',
  onDateRangeTypeChange,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  filters = [],
  onExport,
  onPrint,
  rightActions,
  className,
}: FilterBarProps) {
  return (
    <div className={cn('bg-white border-b border-[#E5E7EB] px-4 py-3', className)}>
      <div className="flex items-center gap-4 flex-wrap">
        {/* Date Range Selector */}
        <div className="flex items-center gap-2">
          <select
            value={dateRangeType}
            onChange={(e) => onDateRangeTypeChange?.(e.target.value as 'thisMonth' | 'between')}
            className="text-sm border border-[#E5E7EB] rounded-md px-3 py-1.5 text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent"
          >
            <option value="thisMonth">This Month</option>
            <option value="between">Between</option>
          </select>
          
          {dateRangeType === 'between' && (
            <>
              <input
                type="date"
                value={startDate}
                onChange={(e) => onStartDateChange?.(e.target.value)}
                className="text-sm border border-[#E5E7EB] rounded-md px-3 py-1.5 text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent"
              />
              <span className="text-sm text-[#475569]">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => onEndDateChange?.(e.target.value)}
                className="text-sm border border-[#E5E7EB] rounded-md px-3 py-1.5 text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent"
              />
            </>
          )}
        </div>

        {/* Filter Dropdowns */}
        {filters.map((filter, index) => (
          <div key={index} className="flex items-center gap-2">
            <select
              value={filter.value}
              onChange={(e) => filter.onChange(e.target.value)}
              className="text-sm border border-[#E5E7EB] rounded-md px-3 py-1.5 text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent"
            >
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ))}

        {/* Spacer */}
        <div className="flex-1" />

        {/* Right-aligned Actions */}
        <div className="flex items-center gap-2">
          {rightActions}
          
          {onExport && (
            <button
              onClick={onExport}
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md transition-colors"
              title="Export to Excel"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Excel</span>
            </button>
          )}
          
          {onPrint && (
            <button
              onClick={onPrint}
              className="flex items-center gap-2 px-3 py-1.5 text-sm text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md transition-colors"
              title="Print"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">Print</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

