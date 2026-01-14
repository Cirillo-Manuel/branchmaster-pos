import React from 'react';
import { cn } from '@/lib/utils/cn';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'gradient';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading, icon, iconPosition = 'left', children, disabled, ...props }, ref) => {
    const baseStyles = 'inline-flex items-center justify-center rounded-lg font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none disabled:cursor-not-allowed touch-manipulation';
    
    const variants = {
      // Primary: Safaricom Green
      primary: 'bg-[#00a651] text-white active:bg-[#008a43] lg:hover:bg-[#008a43] lg:hover:shadow-lg lg:hover:-translate-y-0.5 focus:ring-[#00a651] focus:ring-2 focus:ring-offset-2 active:translate-y-0',
      // Secondary: Blue for CTAs, links, active states
      secondary: 'bg-[#2563eb] text-white active:bg-[#1d4ed8] lg:hover:bg-[#1d4ed8] lg:hover:shadow-lg lg:hover:-translate-y-0.5 focus:ring-[#2563eb] focus:ring-2 focus:ring-offset-2 active:translate-y-0',
      outline: 'border-2 border-[#e5e7eb] bg-white text-gray-700 active:bg-gray-50 lg:hover:bg-gray-50 active:border-[#00a651] lg:hover:border-[#00a651] lg:hover:shadow-md focus:ring-[#00a651] focus:ring-2 focus:ring-offset-2',
      ghost: 'text-gray-700 active:bg-gray-100 lg:hover:bg-gray-100 focus:ring-gray-500 focus:ring-2 focus:ring-offset-2',
      danger: 'bg-[#ef4444] text-white active:bg-[#dc2626] lg:hover:bg-[#dc2626] lg:hover:shadow-lg lg:hover:-translate-y-0.5 focus:ring-[#ef4444] focus:ring-2 focus:ring-offset-2 active:translate-y-0',
      success: 'bg-[#10b981] text-white active:bg-[#059669] lg:hover:bg-[#059669] lg:hover:shadow-lg lg:hover:-translate-y-0.5 focus:ring-[#10b981] focus:ring-2 focus:ring-offset-2 active:translate-y-0',
      gradient: 'bg-gradient-to-r from-[#00a651] to-[#10b981] text-white active:from-[#008a43] active:to-[#059669] lg:hover:from-[#008a43] lg:hover:to-[#059669] lg:hover:shadow-lg lg:hover:-translate-y-0.5 focus:ring-[#00a651] focus:ring-2 focus:ring-offset-2 active:translate-y-0',
    };

    const sizes = {
      sm: 'px-3 py-2 sm:py-1.5 text-xs sm:text-sm gap-1.5 min-h-[36px] sm:min-h-[auto]',
      md: 'px-4 py-2.5 sm:py-2.5 text-sm sm:text-base gap-2 min-h-[44px] sm:min-h-[auto]',
      lg: 'px-6 py-3 text-base sm:text-lg gap-2.5 min-h-[48px] sm:min-h-[auto]',
    };

    const iconSize = {
      sm: 'w-4 h-4',
      md: 'w-5 h-5',
      lg: 'w-6 h-6',
    };

    return (
      <button
        ref={ref}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <svg
              className={cn('animate-spin', iconSize[size])}
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            {children}
          </>
        ) : (
          <>
            {icon && iconPosition === 'left' && (
              <span className={iconSize[size]}>{icon}</span>
            )}
            {children}
            {icon && iconPosition === 'right' && (
              <span className={iconSize[size]}>{icon}</span>
            )}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';

export default Button;

