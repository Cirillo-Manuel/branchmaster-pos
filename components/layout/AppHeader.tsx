'use client';

import { usePathname } from 'next/navigation';
import { useHeader } from './HeaderContext';
import BranchSwitcher from './BranchSwitcher';
import UserNav from './UserNav';
import QuickActionsToolbar from './QuickActionsToolbar';
import { ThemeSelector } from '@/components/theme/ThemeSelector';

export default function AppHeader() {
  const pathname = usePathname();
  const { title: contextTitle, actions: contextActions } = useHeader();

  // Generate title from pathname if not provided
  const getPageTitle = () => {
    if (contextTitle) return contextTitle;
    
    const pathSegments = pathname.split('/').filter(Boolean);
    if (pathSegments.length === 0 || pathSegments[0] !== 'dashboard') return 'Dashboard';
    
    // Get the last meaningful segment
    const lastSegment = pathSegments[pathSegments.length - 1];
    
    // Format the title (e.g., "items" -> "Items", "sales-invoices" -> "Sales Invoices")
    return lastSegment
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const pageTitle = getPageTitle();
  const actions = contextActions;

  return (
    <nav className="bg-white border-b border-[#E5E7EB] flex-shrink-0" style={{ height: '56px' }}>
      <div className="w-full h-full px-6">
        <div className="flex justify-between items-center h-full gap-4">
          {/* Left Side: App Logo/Name */}
          <div className="flex items-center min-w-0 flex-1">
            <h1 className="text-base font-semibold text-[#0F172A] truncate">
              {pageTitle}
            </h1>
          </div>

          {/* Right Side: Company Selector, Global Search, Notifications, User Menu */}
          <div className="flex items-center gap-4 flex-shrink-0">
            {/* Quick Actions Toolbar */}
            <QuickActionsToolbar />

            {/* Branch Switcher (Company Selector) */}
            <div className="hidden sm:block">
              <BranchSwitcher />
            </div>

            {/* Theme Selector */}
            <div className="hidden md:block">
              <ThemeSelector />
            </div>

            {/* Page-specific actions */}
            {actions && (
              <div className="flex items-center gap-2">
                {actions}
              </div>
            )}

            {/* User Navigation */}
            <UserNav />
          </div>
        </div>
      </div>
    </nav>
  );
}

