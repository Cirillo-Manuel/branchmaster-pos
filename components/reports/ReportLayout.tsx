'use client';

import { useState, ReactNode, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { cn } from '@/lib/utils/cn';

interface ReportGroup {
  title: string;
  items: ReportMenuItem[];
}

interface ReportMenuItem {
  id: string;
  title: string;
  href: string;
  icon?: ReactNode;
}

interface ReportLayoutProps {
  groups: ReportGroup[];
  children: ReactNode;
}

/**
 * ReportLayout - Vyapar-style reports layout with light left sub-sidebar
 * Matches reference screenshots with proper grouping and navigation
 */
export default function ReportLayout({ groups, children }: ReportLayoutProps) {
  const pathname = usePathname();

  return (
    <div className="flex h-full bg-[#F8FAFC]">
      {/* Left Sub-Sidebar - Light background, ~240px width */}
      <div className="w-[240px] bg-white border-r border-[#E5E7EB] overflow-y-auto flex-shrink-0">
        <nav className="p-2">
          {groups.map((group, groupIndex) => (
            <div key={group.title} className={cn(groupIndex > 0 && 'mt-6')}>
              {/* Group Title */}
              <div className="px-3 py-2">
                <h3 className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wider">
                  {group.title}
                </h3>
              </div>
              
              {/* Group Items */}
              <ul className="space-y-1 mt-1">
                {group.items.map((item) => {
                  const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        className={cn(
                          'flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-[#DBEAFE] text-[#2563EB] font-semibold'
                            : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                        )}
                      >
                        {item.icon && <span className="flex-shrink-0 w-4 h-4">{item.icon}</span>}
                        <span className="truncate">{item.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      {/* Right Content Area - Scrollable */}
      <div className="flex-1 overflow-y-auto bg-[#F8FAFC]">
        {children}
      </div>
    </div>
  );
}

