import { initializeApp, getApps, FirebaseApp } from 'firebase/app'
import {
  getFirestore,
  initializeFirestore,
  Firestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
} from 'firebase/firestore'
import { getStorage, FirebaseStorage } from 'firebase/storage'
import { getAnalytics, Analytics, isSupported } from 'firebase/analytics'
import { getAuth, Auth } from 'firebase/auth'

// Firebase configuration
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET!,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID!,
}

// Initialize Firebase App
let app: FirebaseApp
if (getApps().length === 0) {
  app = initializeApp(firebaseConfig)
} else {
  app = getApps()[0]
}

// Initialize Firebase Auth (CLIENT ONLY)
export const auth: Auth = getAuth(app)

// Initialize Firestore
let db: Firestore
if (typeof window !== 'undefined') {
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    })
  } catch (error: any) {
    if (error.code === 'failed-precondition') {
      db = getFirestore(app)
    } else {
      console.warn(
        '[Firebase Config] Persistent cache failed, using default Firestore:',
        error
      )
      db = getFirestore(app)
    }
  }
} else {
  db = getFirestore(app)
}

// Firestore Emulator (localhost only)
if (typeof window !== 'undefined' && window.location.hostname === 'localhost') {
  if (!(db as any)._delegate?._settings?.host?.includes('localhost')) {
    connectFirestoreEmulator(db, 'localhost', 8081)
    console.log('[Firebase Config] Connected to Firestore Emulator')
  }
}

export { db }
export const storage: FirebaseStorage = getStorage(app)

// Analytics (browser only)
export const getAnalyticsInstance = async (): Promise<Analytics | null> => {
  if (typeof window === 'undefined') return null
  try {
    const supported = await isSupported()
    if (supported) {
      return getAnalytics(app)
    }
    return null
  } catch (error) {
    console.error('[Firebase Analytics] Init error:', error)
    return null
  }
}

export default app
