import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from 'firebase/auth'
import { auth } from '@/lib/firebase/config'


export async function signUpV2({
  email,
  password,
  companyName,
  mainBranchName,
  invitationToken,
}: {
  email: string
  password: string
  companyName?: string
  mainBranchName?: string
  invitationToken?: string
}) {
  const cred = await createUserWithEmailAndPassword(auth, email, password)
  const token = await cred.user.getIdToken()

  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      companyName,
      mainBranchName,
      invitationToken,
    }),
  })

  if (!res.ok) {
    throw new Error(await res.text())
  }

  return res.json()
}

export async function signInV2(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(auth, email, password)
  const token = await cred.user.getIdToken()

  const res = await fetch('/api/auth/login', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(await res.text())
  }

  return res.json()
}
