import { create } from 'zustand'
import { getCompanyBranches } from '@/lib/services/branches'

export interface BranchState {
  branches: Array<{ id: string; name: string }>
  loading: boolean
  loadedCompanyId: string | null
  loadBranches: (companyId: string) => Promise<void>
  clear: () => void
}

export const useBranchStore = create<BranchState>((set, get) => ({
  branches: [],
  loading: false,
  loadedCompanyId: null,

  loadBranches: async (companyId: string) => {
    if (get().loadedCompanyId === companyId) return

    set({ loading: true })
    try {
      const branches = await getCompanyBranches(companyId)
      set({
        branches,
        loadedCompanyId: companyId,
        loading: false,
      })
    } catch (e) {
      console.error('[BRANCH STORE]', e)
      set({ branches: [], loading: false })
    }
  },

  clear: () =>
    set({
      branches: [],
      loading: false,
      loadedCompanyId: null,
    }),
}))
