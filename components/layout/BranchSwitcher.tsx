'use client'

import { useEffect } from 'react'
import { ChevronDown, Building2, Store } from 'lucide-react'

import { useAuthStore } from '@/store/auth-store'
import { useViewLevelStore } from '@/store/view-level-store'
import { useBranchesStore } from '@/store/branches-store'
import { UserRole, Branch } from '@/types'




export default function BranchSwitcher() {
  const { userProfile } = useAuthStore()
  const { branches, fetchBranches } = useBranchesStore()
  const { viewLevel, selectedBranchId, setViewLevel } =
    useViewLevelStore()

  const role = userProfile?.role
  const userBranchId = userProfile?.branchId

  /** 🔒 Roles locked to a single branch */
  const isLockedToBranch =
    role === UserRole.CASHIER ||
    role === UserRole.BRANCH_MANAGER

  /** Load branches */
  useEffect(() => {
    if (userProfile?.companyId) {
      fetchBranches(userProfile.companyId)
    }
  }, [userProfile?.companyId, fetchBranches])

  /** Force branch view for restricted roles */
  useEffect(() => {
    if (isLockedToBranch && userBranchId) {
      setViewLevel('branch', userBranchId)
    }
  }, [isLockedToBranch, userBranchId, setViewLevel])

  if (!userProfile || branches.length === 0) return null

  return (
    <div className="bg-slate-700 rounded-md p-2 text-sm">
      <div className="flex items-center justify-between mb-2 text-slate-200">
        <span className="text-xs uppercase">View</span>
        <ChevronDown className="w-4 h-4" />
      </div>

      {/* Company View */}
      {!isLockedToBranch && (
        <button
          onClick={() => setViewLevel('company')}
          className={`w-full flex items-center gap-2 px-2 py-1 rounded ${
            viewLevel === 'company'
              ? 'bg-slate-600'
              : 'hover:bg-slate-600'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Company
        </button>
      )}

      {/* Branch List */}
      <div className="mt-2 space-y-1">
        {branches.map((branch: Branch) => (
          <button
            key={branch.id}
            onClick={() => setViewLevel('branch', branch.id)}
            className={`w-full flex items-center gap-2 px-2 py-1 rounded ${
              viewLevel === 'branch' &&
              selectedBranchId === branch.id
                ? 'bg-slate-600'
                : 'hover:bg-slate-600'
            }`}
          >
            <Store className="w-4 h-4" />
            {branch.name}
          </button>
        ))}
      </div>
    </div>
  )
}
