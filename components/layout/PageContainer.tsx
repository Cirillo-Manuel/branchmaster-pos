/**
 * PageContainer - Consistent wrapper for all dashboard pages
 * Provides standardized padding and max-width constraints
 */

import { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

interface PageContainerProps {
  children: ReactNode;
  className?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const maxWidthClasses = {
  sm: 'max-w-2xl',
  md: 'max-w-4xl',
  lg: 'max-w-6xl',
  xl: 'max-w-7xl',
  '2xl': 'max-w-[1536px]',
  full: 'max-w-full',
};

const paddingClasses = {
  none: '',
  sm: 'py-4 px-4', // 16px
  md: 'py-6 px-6', // 24px (desktop-first default)
  lg: 'py-8 px-8', // 32px
};

export default function PageContainer({
  children,
  className,
  maxWidth = 'full',
  padding = 'md',
}: PageContainerProps) {
  return (
    <div
      className={cn(
        'w-full',
        maxWidth !== 'full' && 'mx-auto',
        maxWidthClasses[maxWidth],
        paddingClasses[padding],
        className
      )}
    >
      {children}
    </div>
  );
}

