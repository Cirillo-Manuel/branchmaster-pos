'use client'

import { useEffect } from 'react'
import AuthGuard from '@/components/auth/AuthGuard'
import Sidebar from '@/components/layout/Sidebar'
import AppHeader from '@/components/layout/AppHeader'
import { HeaderProvider } from '@/components/layout/HeaderContext'
import { useAuthStore } from '@/store/auth-store'
import { useBranchStore } from '@/store/branch-store'

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { userProfile } = useAuthStore()
  const { loadBranches } = useBranchStore()

  useEffect(() => {
    if (userProfile?.companyId) {
      loadBranches(userProfile.companyId)
    }
  }, [userProfile?.companyId, loadBranches])

  return (
    <AuthGuard requireAuth requireProfile requireCompany>
      <HeaderProvider>
        <div className="h-screen w-screen flex overflow-hidden bg-[#F8FAFC]">
          <Sidebar />
          <div className="flex-1 flex flex-col overflow-hidden">
            <AppHeader />
            <main className="flex-1 overflow-y-auto">
              {children}
            </main>
          </div>
        </div>
      </HeaderProvider>
    </AuthGuard>
  )
}
