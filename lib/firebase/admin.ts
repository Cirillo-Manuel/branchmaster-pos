/**
 * Firebase Admin SDK Initialization
 * 
 * Centralized initialization that supports multiple methods:
 * 1. FIREBASE_ADMIN_KEY_BASE64 (Vercel-recommended, base64-encoded JSON) - PRIMARY METHOD
 * 2. FIREBASE_SERVICE_ACCOUNT_KEY (JSON string) - Fallback
 * 3. Individual environment variables (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) - Fallback
 * 4. Default credentials (for Firebase hosting/Cloud Functions) - Fallback
 * 
 * This ensures compatibility across different deployment environments.
 * 
 * Vercel Pattern (Primary):
 * - Uses FIREBASE_ADMIN_KEY_BASE64 environment variable
 * - Base64-encoded service account JSON
 * - Server-only, Vercel-safe, no permission issues
 * 
 * ⚠️ CRITICAL: This module must NEVER be imported in client components
 */

// 🚨 HARD SAFETY GUARD - Prevent client-side imports
if (typeof window !== 'undefined') {
  throw new Error('firebase-admin must never be imported on the client. This is a server-only module.');
}

import admin from 'firebase-admin';

// Initialize Firebase Admin if not already initialized
if (!admin.apps.length) {
  try {
    // Method 1: Vercel-recommended - Base64-encoded service account key (PRIMARY)
    const base64 = process.env.FIREBASE_ADMIN_KEY_BASE64;
    if (base64) {
      try {
        const json = Buffer.from(base64, 'base64').toString('utf8');
        const serviceAccount = JSON.parse(json);

        admin.initializeApp({
          credential: admin.credential.cert(serviceAccount),
        });
        console.log('[FIREBASE ADMIN] Initialized using FIREBASE_ADMIN_KEY_BASE64');
      } catch (e) {
        console.warn('[FIREBASE ADMIN] Failed to parse FIREBASE_ADMIN_KEY_BASE64:', e);
      }
    }

    // Method 2: JSON string service account key (Fallback)
    if (!admin.apps.length && process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
      try {
        const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
        if (serviceAccount.project_id) {
          admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
          });
          console.log('[FIREBASE ADMIN] Initialized using FIREBASE_SERVICE_ACCOUNT_KEY');
        }
      } catch (e) {
        console.warn('[FIREBASE ADMIN] Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY:', e);
      }
    }

    // Method 3: Individual environment variables (Fallback)
    if (!admin.apps.length) {
      const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      if (projectId && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: projectId,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
          }),
        });
        console.log('[FIREBASE ADMIN] Initialized using individual environment variables');
      }
    }

    // Method 4: Default credentials (for Firebase hosting/Cloud Functions) - Fallback
    if (!admin.apps.length) {
      try {
        admin.initializeApp();
        console.log('[FIREBASE ADMIN] Initialized using default credentials');
      } catch (e) {
        console.warn('[FIREBASE ADMIN] Default credentials not available');
      }
    }

    if (!admin.apps.length) {
      console.error('[FIREBASE ADMIN] Failed to initialize - no valid credentials found');
      console.error('[FIREBASE ADMIN] Please set FIREBASE_ADMIN_KEY_BASE64 in your environment variables');
    }
  } catch (error) {
    console.error('[FIREBASE ADMIN] Initialization error:', error);
  }
}

// Lazy getters for admin services to avoid initialization errors during build
export function getAdminAuth() {
  if (!admin.apps.length) {
    throw new Error('Firebase Admin not initialized. Make sure FIREBASE_ADMIN_KEY_BASE64 is set.');
  }
  return admin.auth();
}

export function getAdminFirestore() {
  if (!admin.apps.length) {
    throw new Error('Firebase Admin not initialized. Make sure FIREBASE_ADMIN_KEY_BASE64 is set.');
  }
  return admin.firestore();
}

export default admin;
