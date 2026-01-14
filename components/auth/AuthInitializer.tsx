'use client'

import { useEffect } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '@/lib/firebase/config'
import { useAuthStore } from '@/store/auth-store'

export default function AuthInitializer() {
  const fetchUserProfile = useAuthStore((s) => s.fetchUserProfile)
  const setUserProfile = useAuthStore((s) => s.setUserProfile)

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setUserProfile(null)
        return
      }
      await fetchUserProfile()
    })
  }, [fetchUserProfile, setUserProfile])

  return null
}
