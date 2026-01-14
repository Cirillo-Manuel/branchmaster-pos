/**
 * API Authentication Utilities
 * 
 * Use these utilities to protect API routes with Firebase Auth
 * 
 * NOTE: For production, install firebase-admin for proper server-side token verification:
 * npm install firebase-admin
 * 
 * For now, this provides a basic token check. Upgrade to firebase-admin for production.
 */

import { NextRequest } from 'next/server';

/**
 * Verify cron job token for scheduled tasks
 * This is a simple token-based auth for cron jobs
 */
export function verifyCronToken(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization');
  const expectedToken = process.env.AUTOMATION_CRON_TOKEN;
  
  if (!expectedToken) {
    // In production, this should be required
    if (process.env.NODE_ENV === 'production') {
      console.error('AUTOMATION_CRON_TOKEN not set in production!');
      return false;
    }
    // Allow in development if not set
    return true;
  }
  
  if (!authHeader || authHeader !== `Bearer ${expectedToken}`) {
    return false;
  }
  
  return true;
}

/**
 * Verify API key from request headers
 * Use this for simple API key authentication
 */
export function verifyApiKey(request: NextRequest, expectedKey?: string): boolean {
  const apiKey = request.headers.get('x-api-key') || request.headers.get('authorization')?.replace('Bearer ', '');
  const expected = expectedKey || process.env.API_KEY;
  
  if (!expected) {
    return false;
  }
  
  return apiKey === expected;
}

/**
 * TODO: Implement Firebase Admin token verification
 * 
 * To properly verify Firebase Auth tokens server-side:
 * 
 * 1. Install firebase-admin:
 *    npm install firebase-admin
 * 
 * 2. Set environment variables:
 *    FIREBASE_PROJECT_ID=your_project_id
 *    FIREBASE_CLIENT_EMAIL=your_service_account_email
 *    FIREBASE_PRIVATE_KEY=your_private_key
 * 
 * 3. Use this code:
 * 
 * import { initializeApp, getApps, cert } from 'firebase-admin/app';
 * import { getAuth } from 'firebase-admin/auth';
 * 
 * let adminApp;
 * if (typeof window === 'undefined' && getApps().length === 0) {
 *   adminApp = initializeApp({
 *     credential: cert({
 *       projectId: process.env.FIREBASE_PROJECT_ID!,
 *       clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
 *       privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')!,
 *     }),
 *   });
 * }
 * 
 * export async function verifyAuthToken(request: NextRequest) {
 *   const authHeader = request.headers.get('authorization');
 *   if (!authHeader?.startsWith('Bearer ')) return null;
 *   
 *   const token = authHeader.substring(7);
 *   const auth = getAuth(adminApp);
 *   const decodedToken = await auth.verifyIdToken(token);
 *   return { uid: decodedToken.uid, email: decodedToken.email };
 * }
 */

