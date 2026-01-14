'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, Package, TrendingUp, CreditCard, Truck, BarChart3 } from 'lucide-react'

import { useAuthStore } from '@/store/auth-store'
import { useViewLevelStore, getEffectiveBranchFilter, useInitializeViewLevel } from '@/store/view-level-store'

import {
  getTodaySales,
  getOutOfStockItems,
  getOverdueBalance,
  getIncomingTransfers,
  getFastMovingProducts,
  getMonthlySalesFluctuation,
} from '@/lib/services/dashboard'

import { formatCurrency } from '@/lib/utils/format'

import MetricCard from '@/components/dashboard/MetricCard'
import SalesChart from '@/components/dashboard/SalesChart'
import FastMovingProducts from '@/components/dashboard/FastMovingProducts'
import SetupChecklist from '@/components/setup/SetupChecklist'
import PageContainer from '@/components/layout/PageContainer'

export default function DashboardPage() {
  const router = useRouter()
  const { userProfile } = useAuthStore()
  const { viewLevel, selectedBranchId } = useViewLevelStore()

  // Initialize view level (OWNER / STAFF / BRANCH)
  useInitializeViewLevel(userProfile?.role, userProfile?.branchId)

  // Dashboard state
  const [metricsLoading, setMetricsLoading] = useState(true)
  const [todaySales, setTodaySales] = useState({ count: 0, total: 0 })
  const [outOfStock, setOutOfStock] = useState(0)
  const [overdueBalance, setOverdueBalance] = useState(0)
  const [incomingTransfers, setIncomingTransfers] = useState(0)
  const [fastMoving, setFastMoving] = useState<any[]>([])
  const [salesData, setSalesData] = useState<any[]>([])

  const profileIncomplete = !userProfile?.companyId

  const loadDashboardData = useCallback(async () => {
    if (!userProfile?.companyId) return

    setMetricsLoading(true)

    try {
      const companyId = userProfile.companyId

      const effectiveBranchId = getEffectiveBranchFilter(
        userProfile.role,
        userProfile.branchId,
        viewLevel,
        selectedBranchId
      )

      const [
        sales,
        outStock,
        overdue,
        transfers,
        fastProducts,
        monthlySales,
      ] = await Promise.all([
        getTodaySales(companyId, effectiveBranchId || undefined),
        getOutOfStockItems(companyId, effectiveBranchId || undefined),
        getOverdueBalance(companyId, effectiveBranchId || undefined),
        effectiveBranchId
          ? getIncomingTransfers(companyId, effectiveBranchId)
          : Promise.resolve(0),
        getFastMovingProducts(companyId, effectiveBranchId || undefined, 5),
        getMonthlySalesFluctuation(companyId, effectiveBranchId || undefined),
      ])

      setTodaySales(sales)
      setOutOfStock(outStock)
      setOverdueBalance(overdue)
      setIncomingTransfers(transfers)
      setFastMoving(fastProducts)
      setSalesData(monthlySales)
    } catch (error) {
      console.error('[DASHBOARD LOAD ERROR]', error)
    } finally {
      setMetricsLoading(false)
    }
  }, [userProfile, viewLevel, selectedBranchId])

  useEffect(() => {
    if (userProfile?.companyId) {
      loadDashboardData()
    }
  }, [userProfile, loadDashboardData])

  return (
    <PageContainer padding="md">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-xl font-bold text-[#0F172A]">Dashboard</h2>
        <p className="text-sm text-[#475569] mt-1">
          Overview of your business performance
        </p>
      </div>

      {/* 🚨 PROFILE INCOMPLETE */}
      {profileIncomplete ? (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
          <div className="flex items-start">
            <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5 mr-3" />
            <div>
              <h3 className="text-sm font-medium text-yellow-800">
                Profile Setup Required
              </h3>
              <p className="mt-1 text-sm text-yellow-700">
                Your user profile is missing required information (companyId).
                Please contact your administrator to complete your profile setup.
              </p>
            </div>
          </div>
        </div>
      ) : metricsLoading ? (
        /* ⏳ LOADING */
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00a651]" />
        </div>
      ) : (
        <>
          {/* Setup checklist for admins */}
          {userProfile?.role === 'company_admin' && <SetupChecklist />}

          {/* Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <MetricCard
              title="Today's Sales"
              value={formatCurrency(todaySales.total)}
              icon={TrendingUp}
              iconColor="text-[#2563EB]"
              subtitle={`${todaySales.count} transactions`}
            />
            <MetricCard
              title="Items Out of Stock"
              value={outOfStock}
              icon={Package}
              iconColor="text-[#DC2626]"
              subtitle="Requires attention"
            />
            <MetricCard
              title="Overdue Balance"
              value={formatCurrency(overdueBalance)}
              icon={CreditCard}
              iconColor="text-[#F59E0B]"
              subtitle="Customer credits"
            />
            <MetricCard
              title="Incoming Transfers"
              value={incomingTransfers}
              icon={Truck}
              iconColor="text-[#2563EB]"
              subtitle="Pending stock transfers"
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            <div className="lg:col-span-2">
              <SalesChart data={salesData} />
            </div>
            <div>
              <FastMovingProducts products={fastMoving} />
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
            <h3 className="text-base font-semibold text-[#0F172A] mb-4">
              Quick Actions
            </h3>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <a href="/dashboard/pos" className="quick-action">
                <BarChart3 className="icon text-[#2563EB]" />
                POS
              </a>
              <a href="/dashboard/transfers" className="quick-action">
                <Truck className="icon text-[#2563EB]" />
                Transfers
              </a>
              <a href="/dashboard/inventory" className="quick-action">
                <Package className="icon text-[#475569]" />
                Inventory
              </a>
              <a href="/dashboard/reports" className="quick-action">
                <BarChart3 className="icon text-[#475569]" />
                Reports
              </a>
            </div>
          </div>
        </>
      )}
    </PageContainer>
  )
}
