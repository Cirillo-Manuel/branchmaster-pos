import { create } from 'zustand'
import { collection, query, where, getDocs } from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { Branch } from '@/types'

interface BranchesState {
  branches: Branch[]
  loading: boolean
  fetchBranches: (companyId: string) => Promise<void>
  clear: () => void
}

export const useBranchesStore = create<BranchesState>((set) => ({
  branches: [],
  loading: false,

  fetchBranches: async (companyId: string) => {
    try {
      set({ loading: true })

      const q = query(
        collection(db, 'branches'),
        where('companyId', '==', companyId),
        where('isActive', '==', true)
      )

      const snapshot = await getDocs(q)

      const branches = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as Branch[]

      set({ branches, loading: false })
    } catch (error) {
      console.error('[BRANCHES STORE]', error)
      set({ branches: [], loading: false })
    }
  },

  clear: () => set({ branches: [], loading: false }),
}))
