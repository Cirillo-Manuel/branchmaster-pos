import { NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/requireRole'
import { UserRole } from '@/types/roles'
import { getAdminFirestore } from '@/lib/firebase/admin'

export async function GET(req: Request) {
  await requireRole(req, [UserRole.SUPER_ADMIN])

  const db = getAdminFirestore()
  const snap = await db.collection('companies').get()

  const companies = snap.docs.map(d => ({
    id: d.id,
    ...d.data(),
  }))

  return NextResponse.json({ companies })
}
