import { NextResponse } from 'next/server'
import { getAdminAuth } from '@/lib/firebase/admin'
import { getUserProfileWithMembership } from '@/lib/profile/getUserProfileWithMembership'
import { upgradeOwnerRole } from '@/lib/migrations/upgradeOwnerRole'

export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get('authorization')
    if (!authHeader) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const token = authHeader.replace('Bearer ', '')
    const decoded = await getAdminAuth().verifyIdToken(token)

    let profile = await getUserProfileWithMembership(decoded.uid)
    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    // 🔥 Owner → Super Admin migration
    profile = await upgradeOwnerRole(profile)

    return NextResponse.json({ user: profile })
  } catch (err) {
    console.error('[USER PROFILE]', err)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
}
