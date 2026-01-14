'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { User, LogOut, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

/**
 * UserNav - User navigation component (authentication removed)
 * 
 * NOTE: Authentication system has been removed. This component now only shows user profile from store.
 */
export default function UserNav() {
  const router = useRouter();
  const { userProfile, clear } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleLogout = async () => {
    try {
      // Clear auth store (authentication removed)
      clear();
      router.push('/');
    } catch (error) {
      console.error('Error logging out:', error);
    }
    setIsOpen(false);
  };

  const displayName = userProfile?.displayName || userProfile?.email?.split('@')[0] || 'User';
  const displayEmail = userProfile?.email || '';

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'flex items-center gap-2 px-2 sm:px-3 py-2 sm:py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors touch-manipulation',
          'bg-white border border-gray-300 active:bg-gray-50 lg:hover:bg-gray-50',
          'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1'
        )}
        style={{ minHeight: '44px' }}
      >
        <User className="w-4 h-4 text-gray-600" />
        <span className="text-gray-700 truncate max-w-[100px] sm:max-w-[150px] hidden sm:inline">
          {displayName}
        </span>
        <ChevronDown className={cn('w-4 h-4 text-gray-500 transition-transform flex-shrink-0', isOpen && 'rotate-180')} />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
          <div className="p-2">
            {/* User Info */}
            <div className="px-3 py-2 border-b border-gray-200">
              <p className="text-sm font-medium text-gray-900 truncate">{displayName}</p>
              {displayEmail && (
                <p className="text-xs text-gray-500 truncate mt-1">{displayEmail}</p>
              )}
            </div>

            {/* Menu Items */}
            <div className="py-1">
              <button
                onClick={handleLogout}
                className={cn(
                  'w-full flex items-center gap-2 sm:gap-3 px-3 py-2.5 sm:py-2 rounded-md text-sm transition-colors touch-manipulation',
                  'active:bg-gray-100 lg:hover:bg-gray-100 text-gray-700'
                )}
                style={{ minHeight: '44px' }}
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
