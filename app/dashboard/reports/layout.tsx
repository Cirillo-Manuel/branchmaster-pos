'use client';

import { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { cn } from '@/lib/utils/cn';
import {
  FileText,
  ShoppingBag,
  Calendar,
  FileBarChart,
  TrendingUp,
  DollarSign,
  Package,
  Users,
  Receipt,
  Building2,
  Banknote,
  AlertTriangle,
  ArrowLeftRight,
  Store,
  ShoppingCart,
  ClipboardCheck,
  RotateCcw,
} from 'lucide-react';

interface ReportMenuItem {
  id: string;
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface ReportGroup {
  title: string;
  items: ReportMenuItem[];
}

/**
 * All Reports organized into Vyapar-style groups
 */
const reportGroups: ReportGroup[] = [
  {
    title: 'Transaction Report',
    items: [
      {
        id: 'sale',
        title: 'Sale',
        href: '/dashboard/reports/sales/summary',
        icon: ShoppingCart,
      },
      {
        id: 'purchase',
        title: 'Purchase',
        href: '/dashboard/reports/purchases/summary',
        icon: ShoppingBag,
      },
      {
        id: 'day-book',
        title: 'Day Book',
        href: '/dashboard/reports/day-book',
        icon: Calendar,
      },
      {
        id: 'all-transactions',
        title: 'All Transactions',
        href: '/dashboard/reports/all-transactions',
        icon: FileText,
      },
      {
        id: 'profit-loss',
        title: 'Profit & Loss',
        href: '/dashboard/reports/profit-loss/summary',
        icon: FileBarChart,
      },
      {
        id: 'billwise-profit',
        title: 'Bill Wise Profit',
        href: '/dashboard/reports/sales/billwise-profit',
        icon: TrendingUp,
      },
      {
        id: 'cashflow',
        title: 'Cash Flow',
        href: '/dashboard/reports/cashflow',
        icon: DollarSign,
      },
      {
        id: 'trial-balance',
        title: 'Trial Balance',
        href: '/dashboard/reports/trial-balance',
        icon: FileBarChart,
      },
      {
        id: 'balance-sheet',
        title: 'Balance Sheet',
        href: '/dashboard/reports/balance-sheet',
        icon: FileBarChart,
      },
    ],
  },
  {
    title: 'Party Report',
    items: [
      {
        id: 'party-statement',
        title: 'Party Statement',
        href: '/dashboard/reports/parties',
        icon: Users,
      },
      {
        id: 'party-wise-profit',
        title: 'Party wise Profit & Loss',
        href: '/dashboard/reports/profit-loss/party',
        icon: TrendingUp,
      },
      {
        id: 'all-parties',
        title: 'All Parties',
        href: '/dashboard/reports/parties',
        icon: Users,
      },
      {
        id: 'party-report-by-item',
        title: 'Party Report by Item',
        href: '/dashboard/reports/parties/by-item',
        icon: Package,
      },
      {
        id: 'sale-purchase-by-party',
        title: 'Sale Purchase by Party',
        href: '/dashboard/reports/parties/sale-purchase',
        icon: Building2,
      },
      {
        id: 'sale-purchase-by-party-group',
        title: 'Sale Purchase by Party Group',
        href: '/dashboard/reports/parties/group',
        icon: Building2,
      },
    ],
  },
  {
    title: 'Item / Stock Report',
    items: [
      {
        id: 'stock-summary',
        title: 'Stock Summary',
        href: '/dashboard/reports/stock/summary',
        icon: Package,
      },
      {
        id: 'item-report-by-party',
        title: 'Item Report by Party',
        href: '/dashboard/reports/stock/by-party',
        icon: Users,
      },
      {
        id: 'item-wise-profit',
        title: 'Item Wise Profit & Loss',
        href: '/dashboard/reports/profit-loss/itemwise',
        icon: TrendingUp,
      },
      {
        id: 'low-stock-summary',
        title: 'Low Stock Summary',
        href: '/dashboard/reports/stock/low-stock',
        icon: AlertTriangle,
      },
      {
        id: 'stock-detail',
        title: 'Stock Detail',
        href: '/dashboard/reports/stock/detail',
        icon: ClipboardCheck,
      },
      {
        id: 'item-detail',
        title: 'Item Detail',
        href: '/dashboard/reports/stock/item-detail',
        icon: Package,
      },
    ],
  },
  {
    title: 'Taxes',
    items: [
      {
        id: 'tax-report',
        title: 'Tax Report',
        href: '/dashboard/reports/tax',
        icon: Receipt,
      },
      {
        id: 'tax-rate-report',
        title: 'Tax Rate Report',
        href: '/dashboard/reports/tax/rate',
        icon: FileText,
      },
    ],
  },
];

/**
 * ReportsLayout - Vyapar-style reports layout
 * Provides internal sub-menu that stays visible while navigating reports
 */
export default function ReportsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full bg-[#F8FAFC]">
      {/* Left Internal Sub-Menu - Light background, fixed width */}
      <div className="w-[240px] bg-white border-r border-[#E5E7EB] overflow-y-auto flex-shrink-0">
        <nav className="p-2">
          {reportGroups.map((group, groupIndex) => (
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
                  const Icon = item.icon;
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
                        <Icon className="w-4 h-4 flex-shrink-0" />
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

      {/* Right Content Area - Scrollable, where reports load */}
      <div className="flex-1 overflow-y-auto bg-[#F8FAFC]">
        {children}
      </div>
    </div>
  );
}

