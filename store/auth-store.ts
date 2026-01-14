import { create } from 'zustand'
import { getAuth } from 'firebase/auth'
import { User } from '@/types'

interface AuthState {
  userProfile: User | null
  loading: boolean
  initialized: boolean
  fetchUserProfile: () => Promise<void>
  setUserProfile: (u: User | null) => void
  clear: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  userProfile: null,
  loading: true,
  initialized: false,

  setUserProfile: (u) => set({ userProfile: u }),

  fetchUserProfile: async () => {
    try {
      const auth = getAuth()
      const user = auth.currentUser

      if (!user) {
        set({ userProfile: null, loading: false, initialized: true })
        return
      }

      const token = await user.getIdToken()

      const res = await fetch('/api/auth/user-profile', {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!res.ok) throw new Error('Profile fetch failed')

      const { user: profile } = await res.json()

      set({
        userProfile: profile,
        loading: false,
        initialized: true,
      })
    } catch (e) {
      console.error('[AuthStore]', e)
      set({ userProfile: null, loading: false, initialized: true })
    }
  },

  clear: () => set({ userProfile: null, loading: false, initialized: false }),
}))
