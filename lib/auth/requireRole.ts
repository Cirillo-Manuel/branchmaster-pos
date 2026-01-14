import { getAdminAuth } from '@/lib/firebase/admin'
import { NextResponse } from 'next/server'
import { UserRole } from '@/types'

export async function requireRole(
  req: Request,
  allowedRoles: UserRole[]
) {
  const authHeader = req.headers.get('authorization')
  if (!authHeader) {
    throw NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const token = authHeader.replace('Bearer ', '')
  const decoded = await getAdminAuth().verifyIdToken(token)

  const role = decoded.role as UserRole

  if (!allowedRoles.includes(role)) {
    throw NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  return decoded
}
