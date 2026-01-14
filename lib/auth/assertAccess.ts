import { getAdminFirestore } from '@/lib/firebase/admin'
import { UserRole } from '@/types'
import { FirestoreUser } from '@/types/firestoreUser'

type Role =
  | UserRole.SUPER_ADMIN
  | UserRole.COMPANY_ADMIN
  | UserRole.BRANCH_MANAGER
  | UserRole.CASHIER
  | UserRole.STOCK_CLERK
  | UserRole.ACCOUNTANT

interface AssertAccessOptions {
  allowedRoles: Role[]
  companyId?: string
  branchId?: string
  userId: string
}

export class AuthError extends Error {
  constructor(message: string, public code: string) {
    super(message)
    this.name = 'AuthError'
  }
}

export async function assertAccess(options: AssertAccessOptions) {
  const db = getAdminFirestore()
  const snap = await db.doc(`users/${options.userId}`).get()

  if (!snap.exists) {
    throw new AuthError('User not found', 'USER_NOT_FOUND')
  }

  const user: FirestoreUser = {
    id: snap.id,
    ...(snap.data() as Omit<FirestoreUser, 'id'>),
  }

  // ✅ now typed
  if (!user.isActive) {
    throw new AuthError('User inactive', 'USER_INACTIVE')
  }

  if (!options.allowedRoles.includes(user.role)) {
    throw new AuthError('Forbidden role', 'FORBIDDEN_ROLE')
  }

  if (options.companyId && user.companyId !== options.companyId) {
    throw new AuthError('Company mismatch', 'COMPANY_MISMATCH')
  }

  if (
    options.branchId &&
    user.role !== UserRole.SUPER_ADMIN &&
    user.role !== UserRole.COMPANY_ADMIN &&
    user.branchId !== options.branchId
  ) {
    throw new AuthError('Branch mismatch', 'BRANCH_MISMATCH')
  }

  return {
    userId: user.id,
    user,
  }
}
