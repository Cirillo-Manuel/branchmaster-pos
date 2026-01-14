'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  ShoppingCart,
  DollarSign,
  ShoppingBag,
  Users,
  Package,
  Calculator,
  BarChart3,
  Shield,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Crown,
  Wrench,
} from 'lucide-react'

import { cn } from '@/lib/utils/cn'
import { useAuthStore } from '@/store/auth-store'
import { UserRole } from '@/types'
import Logo from './Logo'
import BranchSwitcher from './BranchSwitcher'
import { ThemeSelector } from '@/components/theme/ThemeSelector'

interface MenuItem {
  title: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  adminOnly?: boolean
  platformOwnerOnly?: boolean
}

const menuItems: MenuItem[] = [
  { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { title: 'POS', href: '/dashboard/pos', icon: ShoppingCart },
  { title: 'Sales', href: '/dashboard/sales', icon: DollarSign },
  { title: 'Purchases', href: '/dashboard/purchases', icon: ShoppingBag },
  { title: 'Parties', href: '/dashboard/parties', icon: Users },
  { title: 'Inventory', href: '/dashboard/inventory', icon: Package },
  { title: 'Accounting', href: '/dashboard/accounting', icon: Calculator },
  { title: 'Reports', href: '/dashboard/reports', icon: BarChart3 },
  { title: 'Tools', href: '/dashboard/tools', icon: Wrench },

  {
    title: 'Admin',
    href: '/dashboard/admin',
    icon: Shield,
    adminOnly: true,
  },
  {
    title: 'Platform Owner',
    href: '/dashboard/owner',
    icon: Crown,
    platformOwnerOnly: true,
  },
]

export default function Sidebar() {
  const { userProfile } = useAuthStore()
  const pathname = usePathname()

  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const role = userProfile?.role
  const email = userProfile?.email

  /** 🔐 PLATFORM OWNER LOGIC */
  const isPlatformOwner = email === 'admin@branchmaster.com'

  /** 🔐 COMPANY ADMIN LOGIC */
  const isAdmin =
    role === UserRole.COMPANY_ADMIN || isPlatformOwner

  const filteredMenu = menuItems.filter((item) => {
    if (item.platformOwnerOnly && !isPlatformOwner) return false
    if (item.adminOnly && !isAdmin) return false
    return true
  })

  useEffect(() => {
    if (window.innerWidth >= 1024) {
      setMobileOpen(false)
    }
  }, [pathname])

  return (
    <>
      {/* Mobile toggle */}
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 p-3 bg-slate-800 rounded-md"
      >
        {mobileOpen ? <X /> : <Menu />}
      </button>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/40 z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={cn(
          'fixed lg:static inset-y-0 left-0 z-50 bg-slate-800 text-white flex flex-col',
          collapsed ? 'w-16' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
          'transition-all duration-200'
        )}
      >
        {/* Header */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-700">
          {!collapsed && <Logo size="sm" />}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:block"
          >
            {collapsed ? <ChevronRight /> : <ChevronLeft />}
          </button>
        </div>

        {/* Mobile utilities */}
        {!collapsed && (
          <div className="lg:hidden p-3 space-y-2 border-b border-slate-700">
            <BranchSwitcher />
            <ThemeSelector />
          </div>
        )}

        {/* Menu */}
        <nav className="flex-1 p-2 space-y-1">
          {filteredMenu.map((item) => {
            const Icon = item.icon
            const active =
              pathname === item.href ||
              pathname.startsWith(item.href + '/')

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 px-3 py-2 rounded-md',
                  active
                    ? 'bg-slate-700 font-semibold'
                    : 'hover:bg-slate-700'
                )}
              >
                <Icon className="w-5 h-5" />
                {!collapsed && item.title}
              </Link>
            )
          })}
        </nav>

        {/* Footer */}
        <div className="p-3 text-xs text-slate-400 border-t border-slate-700">
          {!collapsed && (
            <>
              <p className="font-semibold text-white">BranchMaster POS</p>
              <p>v1.0.0</p>
            </>
          )}
        </div>
      </aside>
    </>
  )
}
