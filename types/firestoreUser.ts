import { UserRole } from '@/types'

export interface FirestoreUser {
  id: string
  email: string
  displayName: string
  role: UserRole
  companyId?: string
  branchId?: string
  isActive: boolean
}
