'use client';

import { ReactNode } from 'react';
import { Filter } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface Column {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  filterable?: boolean;
  width?: string;
  render?: (value: any, row: any) => ReactNode;
}

interface DataTableProps {
  columns: Column[];
  data: any[];
  onRowClick?: (row: any) => void;
  emptyMessage?: string;
  className?: string;
  stickyHeader?: boolean;
}

/**
 * DataTable - Vyapar-style dense professional table
 * Sticky headers, filter icons, proper alignment
 */
export default function DataTable({
  columns,
  data,
  onRowClick,
  emptyMessage = 'No data is available. Please try again after making relevant changes.',
  className,
  stickyHeader = true,
}: DataTableProps) {
  if (data.length === 0) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-lg">
        <div className="flex flex-col items-center justify-center py-16 px-4">
          <div className="text-[#94A3B8] mb-4">
            <svg
              className="w-16 h-16 mx-auto"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <p className="text-sm text-[#94A3B8] text-center max-w-md">
            {emptyMessage}
          </p>
        </div>
      </div>
    );
  }

  const getAlignClass = (align?: 'left' | 'right' | 'center') => {
    switch (align) {
      case 'right':
        return 'text-right';
      case 'center':
        return 'text-center';
      default:
        return 'text-left';
    }
  };

  return (
    <div className={cn('bg-white border border-[#E5E7EB] rounded-lg overflow-hidden', className)}>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-[#E5E7EB]">
          <thead
            className={cn(
              'bg-[#F1F5F9]',
              stickyHeader && 'sticky top-0 z-10'
            )}
          >
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={cn(
                    'px-4 py-3 text-xs font-semibold text-[#475569] uppercase tracking-wider',
                    getAlignClass(column.align),
                    column.width && `w-[${column.width}]`
                  )}
                  style={column.width ? { width: column.width } : undefined}
                >
                  <div className="flex items-center gap-2">
                    <span>{column.label}</span>
                    {column.filterable && (
                      <Filter className="w-3 h-3 text-[#94A3B8] cursor-pointer hover:text-[#475569]" />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-[#E5E7EB]">
            {data.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                onClick={() => onRowClick?.(row)}
                className={cn(
                  'hover:bg-[#F8FAFC] transition-colors',
                  onRowClick && 'cursor-pointer'
                )}
              >
                {columns.map((column) => {
                  const value = row[column.key];
                  return (
                    <td
                      key={column.key}
                      className={cn(
                        'px-4 py-3 text-sm text-[#0F172A] whitespace-nowrap',
                        getAlignClass(column.align)
                      )}
                    >
                      {column.render ? column.render(value, row) : value}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

