import { getAdminFirestore } from '@/lib/firebase/admin'
import { UserRole } from '@/types'

type NormalizedRole = UserRole

export async function getUserProfileWithMembership(uid: string) {
  const db = getAdminFirestore()

  const identityRef = db.doc(`user-identities/${uid}`)
  const identitySnap = await identityRef.get()

  if (!identitySnap.exists) return null
  const identity = identitySnap.data()!

  const membershipsSnap = await db
    .collection('company-members')
    .where('uid', '==', uid)
    .get()

  if (membershipsSnap.empty) {
    return { ...identity, memberships: [] }
  }

  const normalizeRole = (role: any): NormalizedRole => {
    const r = String(role).toLowerCase()

    if (r.includes('super')) return UserRole.SUPER_ADMIN
    if (r.includes('admin')) return UserRole.COMPANY_ADMIN
    if (r.includes('manager')) return UserRole.BRANCH_MANAGER
    if (r.includes('cashier')) return UserRole.CASHIER
    if (r.includes('stock')) return UserRole.STOCK_CLERK
    if (r.includes('account')) return UserRole.ACCOUNTANT

    return UserRole.CASHIER
  }

  const memberships = membershipsSnap.docs.map(doc => {
    const m = doc.data()
    return {
      companyId: m.companyId,
      branchId: m.branchId ?? null,
      role: normalizeRole(m.role),
      status: m.status ?? 'ACTIVE',
    }
  })

  const primary = memberships[0]

  const normalizedProfile = {
    ...identity,
    companyId: primary.companyId,
    branchId: primary.branchId,
    role: primary.role,
    memberships,
    updatedAt: new Date(),
  }

  await identityRef.set(
    {
      companyId: normalizedProfile.companyId,
      branchId: normalizedProfile.branchId,
      role: normalizedProfile.role,
      updatedAt: new Date(),
    },
    { merge: true }
  )

  return normalizedProfile
}
