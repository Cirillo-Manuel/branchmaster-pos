'use client';

import { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

interface EmptyStateProps {
  message?: string;
  icon?: ReactNode;
  className?: string;
}

/**
 * EmptyState - Vyapar-style empty state
 * Centered icon, muted message, not alarming
 */
export default function EmptyState({
  message = 'No data is available. Please try again after making relevant changes.',
  icon,
  className,
}: EmptyStateProps) {
  const defaultIcon = (
    <svg
      className="w-16 h-16"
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
  );

  return (
    <div className={cn('bg-white border border-[#E5E7EB] rounded-lg', className)}>
      <div className="flex flex-col items-center justify-center py-16 px-4">
        <div className="text-[#94A3B8] mb-4">
          {icon || defaultIcon}
        </div>
        <p className="text-sm text-[#94A3B8] text-center max-w-md">
          {message}
        </p>
      </div>
    </div>
  );
}

