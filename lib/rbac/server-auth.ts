/**
 * Server-Side Authentication & Authorization Utilities
 * 
 * For use in Next.js API routes and server-side code.
 * NEVER trust client-provided role/branchId/companyId - always validate server-side.
 */

import { NextRequest } from 'next/server';
import admin, { getAdminAuth, getAdminFirestore } from '@/lib/firebase/admin';
import { UserRole } from '@/types';
import { validateAccess, hasPermission } from './permissions';

// Firebase Admin is initialized in @/lib/firebase/admin
// This ensures consistent initialization across all API routes
// Using lazy getters to avoid initialization errors during build

// ==================== TYPES ====================

export interface AuthenticatedUser {
  uid: string;
  email: string | null;
  role: UserRole;
  companyId: string;
  branchId: string | null;
  displayName?: string;
}

export interface AuthContext {
  user: AuthenticatedUser;
  isValid: boolean;
  error?: string;
}

// ==================== AUTHENTICATION ====================

/**
 * Extract and verify Firebase ID token from request.
 * 
 * @param req - Next.js request
 * @returns Decoded token or null
 */
export async function verifyAuthToken(req: NextRequest): Promise<{
  uid: string;
  email: string | null;
} | null> {
  let adminAuth;
  try {
    adminAuth = getAdminAuth();
  } catch (error) {
    console.error('[RBAC] Firebase Admin Auth not initialized:', error);
    return null;
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }

  const idToken = authHeader.split('Bearer ')[1];
  
  try {
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    return {
      uid: decodedToken.uid,
      email: decodedToken.email || null,
    };
  } catch (error: any) {
    console.error('[RBAC] Token verification failed:', error.message);
    return null;
  }
}

/**
 * Get authenticated user context from request.
 * Fetches user profile from Firestore to get role, companyId, branchId.
 * 
 * @param req - Next.js request
 * @returns Auth context with user info
 */
export async function getAuthContext(req: NextRequest): Promise<AuthContext> {
  let adminAuth, adminDb;
  try {
    adminAuth = getAdminAuth();
    adminDb = getAdminFirestore();
  } catch (error) {
    return {
      user: {} as AuthenticatedUser,
      isValid: false,
      error: 'Server configuration error: Firebase Admin not initialized',
    };
  }

  // Verify token
  const tokenData = await verifyAuthToken(req);
  if (!tokenData) {
    return {
      user: {} as AuthenticatedUser,
      isValid: false,
      error: 'Unauthorized: Invalid or missing authentication token',
    };
  }

  // Fetch user profile from Firestore
  try {
    const userDoc = await adminDb.collection('users').doc(tokenData.uid).get();
    
    if (!userDoc.exists) {
      return {
        user: {} as AuthenticatedUser,
        isValid: false,
        error: 'User profile not found',
      };
    }

    const userData = userDoc.data()!;
    
    // Validate required fields
    if (!userData.role || !userData.companyId) {
      return {
        user: {} as AuthenticatedUser,
        isValid: false,
        error: 'User profile incomplete: missing role or companyId',
      };
    }

    // Validate user is active
    if (userData.isActive === false) {
      return {
        user: {} as AuthenticatedUser,
        isValid: false,
        error: 'User account is inactive',
      };
    }

    const user: AuthenticatedUser = {
      uid: tokenData.uid,
      email: tokenData.email,
      role: userData.role as UserRole,
      companyId: userData.companyId as string,
      branchId: (userData.branchId || null) as string | null,
      displayName: userData.displayName as string | undefined,
    };

    return {
      user,
      isValid: true,
    };
  } catch (error: any) {
    console.error('[RBAC] Error fetching user profile:', error);
    return {
      user: {} as AuthenticatedUser,
      isValid: false,
      error: 'Failed to fetch user profile',
    };
  }
}

// ==================== AUTHORIZATION HELPERS ====================

/**
 * Validate company access.
 * 
 * @param userCompanyId - User's company ID
 * @param targetCompanyId - Target company ID
 * @param role - User role
 * @returns true if access allowed
 */
export function validateCompanyAccess(
  userCompanyId: string,
  targetCompanyId: string | undefined,
  role: UserRole
): { allowed: boolean; reason?: string } {
  // Super admin: full access
  if (role === UserRole.SUPER_ADMIN) {
    return { allowed: true };
  }

  // Must match user's company
  if (!targetCompanyId || userCompanyId !== targetCompanyId) {
    return {
      allowed: false,
      reason: 'Cannot access data from another company',
    };
  }

  return { allowed: true };
}

/**
 * Validate branch access.
 * 
 * @param userCompanyId - User's company ID
 * @param userBranchId - User's branch ID (null for company admin)
 * @param targetBranchId - Target branch ID
 * @param targetCompanyId - Target company ID
 * @param role - User role
 * @returns true if access allowed
 */
export function validateBranchAccess(
  userCompanyId: string,
  userBranchId: string | null | undefined,
  targetBranchId: string | null | undefined,
  targetCompanyId: string | undefined,
  role: UserRole
): { allowed: boolean; reason?: string } {
  // Super admin: full access
  if (role === UserRole.SUPER_ADMIN) {
    return { allowed: true };
  }

  // Company admin & Accountant: all branches in company
  if (role === UserRole.COMPANY_ADMIN || role === UserRole.ACCOUNTANT) {
    // Still need to verify company match
    if (targetCompanyId && userCompanyId !== targetCompanyId) {
      return {
        allowed: false,
        reason: 'Cannot access branch from another company',
      };
    }
    return { allowed: true };
  }

  // Branch-scoped roles: must match own branch
  if (role === UserRole.BRANCH_MANAGER || role === UserRole.CASHIER || role === UserRole.STOCK_CLERK) {
    if (!userBranchId) {
      return {
        allowed: false,
        reason: 'Branch-scoped user missing branchId',
      };
    }
    
    if (userBranchId !== targetBranchId) {
      return {
        allowed: false,
        reason: 'Cannot access data from another branch',
      };
    }
    
    // Also verify company match
    if (targetCompanyId && userCompanyId !== targetCompanyId) {
      return {
        allowed: false,
        reason: 'Cannot access branch from another company',
      };
    }
    
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: `Unknown role: ${role}`,
  };
}

/**
 * Comprehensive access validation for API routes.
 * 
 * @param authContext - Authenticated user context
 * @param resource - Resource being accessed
 * @param action - Action being performed
 * @param targetCompanyId - Target company ID (from request body/path)
 * @param targetBranchId - Target branch ID (from request body/path, if applicable)
 * @returns Validation result
 */
export function validateApiAccess(
  authContext: AuthContext,
  resource: string,
  action: string,
  targetCompanyId?: string,
  targetBranchId?: string | null
): { allowed: boolean; reason?: string } {
  if (!authContext.isValid || !authContext.user) {
    return {
      allowed: false,
      reason: authContext.error || 'Authentication required',
    };
  }

  const { user } = authContext;

  // Validate permission
  const permissionCheck = validateAccess(
    user.role,
    resource,
    action,
    user.companyId,
    user.branchId,
    targetCompanyId,
    targetBranchId
  );

  if (!permissionCheck.allowed) {
    return permissionCheck;
  }

  // Additional validation: ensure request body matches user's scope
  if (targetCompanyId) {
    const companyCheck = validateCompanyAccess(
      user.companyId,
      targetCompanyId,
      user.role
    );
    if (!companyCheck.allowed) {
      return companyCheck;
    }
  }

  if (targetBranchId !== undefined) {
    const branchCheck = validateBranchAccess(
      user.companyId,
      user.branchId,
      targetBranchId,
      targetCompanyId,
      user.role
    );
    if (!branchCheck.allowed) {
      return branchCheck;
    }
  }

  return { allowed: true };
}

/**
 * Extract companyId and branchId from request body or query params.
 * Used to validate against user's scope.
 * 
 * @param req - Next.js request
 * @param requireCompanyId - Whether companyId is required
 * @param requireBranchId - Whether branchId is required
 * @returns Extracted IDs
 */
export async function extractScopeFromRequest(
  req: NextRequest,
  requireCompanyId: boolean = false,
  requireBranchId: boolean = false
): Promise<{
  companyId?: string;
  branchId?: string | null;
  error?: string;
}> {
  try {
    // Try to get from body (POST/PUT/PATCH)
    const body = await req.json().catch(() => ({}));
    
    const companyId = body.companyId || req.nextUrl.searchParams.get('companyId') || undefined;
    const branchId = body.branchId !== undefined 
      ? (body.branchId || null)
      : (req.nextUrl.searchParams.get('branchId') || undefined);

    if (requireCompanyId && !companyId) {
      return { error: 'companyId is required' };
    }

    if (requireBranchId && branchId === undefined) {
      return { error: 'branchId is required' };
    }

    return {
      companyId,
      branchId: branchId !== undefined ? branchId : undefined,
    };
  } catch (error: any) {
    return {
      error: `Failed to parse request: ${error.message}`,
    };
  }
}

/**
 * Middleware helper for API routes.
 * Authenticates user and validates access.
 * 
 * @param req - Next.js request
 * @param resource - Resource being accessed
 * @param action - Action being performed
 * @param options - Validation options
 * @returns Auth context and validation result
 */
export async function requireAuth(
  req: NextRequest,
  resource: string,
  action: string,
  options: {
    requireCompanyId?: boolean;
    requireBranchId?: boolean;
    allowSuperAdmin?: boolean;
  } = {}
): Promise<{
  auth: AuthContext;
  validation: { allowed: boolean; reason?: string };
  scope: { companyId?: string; branchId?: string | null };
}> {
  // Get auth context
  const auth = await getAuthContext(req);
  
  if (!auth.isValid) {
    return {
      auth,
      validation: { allowed: false, reason: auth.error },
      scope: {},
    };
  }

  // Extract scope from request
  const scope = await extractScopeFromRequest(
    req,
    options.requireCompanyId,
    options.requireBranchId
  );

  if (scope.error) {
    return {
      auth,
      validation: { allowed: false, reason: scope.error },
      scope,
    };
  }

  // Validate access
  const validation = validateApiAccess(
    auth,
    resource,
    action,
    scope.companyId,
    scope.branchId
  );

  return {
    auth,
    validation,
    scope,
  };
}

