import { NextResponse } from 'next/server'
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase/admin'

export async function GET(req: Request) {
  try {
    const adminAuth = getAdminAuth()
    const db = getAdminFirestore()

    const token = req.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const decoded = await adminAuth.verifyIdToken(token)
    const uid = decoded.uid

    const membershipSnap = await db
      .collection('company-members')
      .where('uid', '==', uid)
      .limit(1)
      .get()

    if (membershipSnap.empty) {
      return NextResponse.json({
        status: 'INCOMPLETE_SETUP',
      })
    }

    const membership = membershipSnap.docs[0].data()

    return NextResponse.json({
      status: 'ACTIVE',
      membership,
    })
  } catch (error) {
    console.error('[LOGIN ERROR]', error)
    return NextResponse.json(
      { error: 'Login failed' },
      { status: 401 }
    )
  }
}
