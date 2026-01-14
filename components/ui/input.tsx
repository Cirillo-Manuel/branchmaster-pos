import React from 'react';
import { cn } from '@/lib/utils/cn';
import { Search, X, AlertCircle, CheckCircle } from 'lucide-react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  success?: boolean;
  icon?: React.ReactNode;
  clearable?: boolean;
  onClear?: () => void;
  containerClassName?: string;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ 
    className, 
    label, 
    error, 
    success, 
    icon, 
    clearable, 
    onClear,
    containerClassName,
    ...props 
  }, ref) => {
    const hasIcon = icon !== undefined;
    const hasClearButton = clearable && props.value && onClear;

    return (
      <div className={cn('w-full', containerClassName)}>
        {label && (
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            {label}
          </label>
        )}
        <div className="relative">
          {hasIcon && (
            <div className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400">
              {icon}
            </div>
          )}
          <input
            ref={ref}
            className={cn(
              'w-full px-4 py-3 text-base',
              'border-2 rounded-lg',
              'transition-all duration-200',
              'focus:outline-none focus:ring-2 focus:ring-offset-0',
              hasIcon && 'pl-10',
              hasClearButton && 'pr-10',
              error
                ? 'border-red-300 focus:border-red-500 focus:ring-red-200 bg-red-50'
                : success
                ? 'border-green-300 focus:border-[#00a651] focus:ring-green-200 bg-green-50'
                : 'border-gray-300 focus:border-[#00a651] focus:ring-green-200 bg-white hover:border-gray-400',
              className
            )}
            {...props}
          />
          {hasClearButton && (
            <button
              type="button"
              onClick={onClear}
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              tabIndex={-1}
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {error && !hasClearButton && (
            <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-red-500">
              <AlertCircle className="w-4 h-4" />
            </div>
          )}
          {success && !hasClearButton && !error && (
            <div className="absolute right-3 top-1/2 transform -translate-y-1/2 text-green-500">
              <CheckCircle className="w-4 h-4" />
            </div>
          )}
        </div>
        {error && (
          <p className="mt-1.5 text-sm text-red-600 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" />
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;

