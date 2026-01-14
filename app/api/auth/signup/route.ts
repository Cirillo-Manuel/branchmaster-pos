import { NextResponse } from 'next/server'
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase/admin'

export async function POST(req: Request) {
  try {
    const adminAuth = getAdminAuth()
    const db = getAdminFirestore()

    const token = req.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const decoded = await adminAuth.verifyIdToken(token)
    const uid = decoded.uid
    const email = decoded.email || ''

    const { companyName, mainBranchName, invitationToken } =
      await req.json()

    const result = await db.runTransaction(async (tx) => {
      let companyId: string
      let branchId: string
      let role: string = 'OWNER'

      /* ===============================
         1️⃣ INVITATION FLOW
      =============================== */
      if (invitationToken) {
        const inviteRef = db.doc(`user-invitations/${invitationToken}`)
        const inviteSnap = await tx.get(inviteRef)

        if (!inviteSnap.exists) {
          throw new Error('Invalid invitation')
        }

        const invite = inviteSnap.data()!
        if (invite.accepted) {
          throw new Error('Invitation already accepted')
        }

        companyId = invite.companyId
        branchId = invite.branchId
        role = invite.role || 'STAFF'

        tx.update(inviteRef, {
          accepted: true,
          acceptedBy: uid,
          acceptedAt: new Date(),
        })
      }

      /* ===============================
         2️⃣ NEW COMPANY FLOW
      =============================== */
      else {
        if (!companyName || !mainBranchName) {
          throw new Error(
            'Company name and main branch name are required'
          )
        }

        companyId = db.collection('companies').doc().id
        branchId = db.collection('branches').doc().id

        tx.set(db.doc(`companies/${companyId}`), {
          id: companyId,
          name: companyName,
          createdBy: uid,
          status: 'ACTIVE',
          createdAt: new Date(),
        })

        tx.set(db.doc(`branches/${branchId}`), {
          id: branchId,
          companyId,
          name: mainBranchName,
          isMain: true,
          createdAt: new Date(),
        })
      }

      /* ===============================
         3️⃣ COMPANY MEMBERSHIP
      =============================== */
      tx.set(db.doc(`company-members/${uid}_${companyId}`), {
        uid,
        companyId,
        branchId,
        role,
        status: 'ACTIVE',
        createdAt: new Date(),
      })

      /* ===============================
         4️⃣ USER IDENTITY (FINAL + LINKED)
         ✅ THIS FIXES “Profile Setup Required”
      =============================== */
      tx.set(
        db.doc(`user-identities/${uid}`),
        {
          uid,
          email,
          displayName: decoded.name || '',
          companyId,
          branchId,
          role,
          updatedAt: new Date(),
          createdAt: new Date(),
        },
        { merge: true }
      )

      return { companyId, branchId, role }
    })

    return NextResponse.json(result)
  } catch (error: any) {
    console.error('[SIGNUP ERROR]', error)
    return NextResponse.json(
      { error: error.message || 'Signup failed' },
      { status: 400 }
    )
  }
}
