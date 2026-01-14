// lib/migrations/upgradeOwnerRole.ts
import { getAdminFirestore } from '@/lib/firebase/admin'
import { UserRole } from '@/types'

const PLATFORM_OWNER_EMAIL = 'admin@branchmaster.com'

export async function upgradeOwnerRole(identity: any) {
  if (!identity?.email) return identity

  // Platform owner
  if (identity.email === PLATFORM_OWNER_EMAIL) {
    if (identity.role !== UserRole.SUPER_ADMIN) {
      const db = getAdminFirestore()
      await db.doc(`user-identities/${identity.uid}`).set(
        {
          role: UserRole.SUPER_ADMIN,
          updatedAt: new Date(),
        },
        { merge: true }
      )

      return {
        ...identity,
        role: UserRole.SUPER_ADMIN,
      }
    }
  }

  // Legacy OWNER → COMPANY_ADMIN
  if (identity.role === 'OWNER') {
    const db = getAdminFirestore()
    await db.doc(`user-identities/${identity.uid}`).set(
      {
        role: UserRole.COMPANY_ADMIN,
        updatedAt: new Date(),
      },
      { merge: true }
    )

    return {
      ...identity,
      role: UserRole.COMPANY_ADMIN,
    }
  }

  return identity
}
