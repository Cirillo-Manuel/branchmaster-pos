/**
 * Simplified Company Setup Service
 * Handles complete company creation with all related entities in a streamlined, error-resistant way
 */

import {
  collection,
  doc,
  setDoc,
  Timestamp,
  writeBatch,
  getDoc,
} from 'firebase/firestore';
import { db, auth } from '@/lib/firebase/config';
import { 
  Company, 
  SubscriptionPlan, 
  SubscriptionStatus, 
  PricingType, 
  Branch, 
  PaymentMethod,
  UserRole 
} from '@/types';
import { CompanyMemberRole, MembershipStatus, getRolePermissions } from '@/types/membership';

export interface CompanySetupData {
  companyName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country?: string;
  taxId?: string;
  mainBranchName: string;
  displayName: string;
  userId: string;
}

export interface CompanySetupResult {
  companyId: string;
  branchId: string;
  memberId: string;
  success: boolean;
  error?: string;
}

/**
 * Create complete company setup using ENTITY PATTERN
 * 
 * Phase A: Create company entity (minimal, no dependencies)
 * Phase B: Bootstrap company (membership, branch, settings)
 * 
 * This follows the same pattern as inventory entities.
 */
export async function createCompleteCompanySetup(
  data: CompanySetupData
): Promise<CompanySetupResult> {
  const {
    companyName,
    email,
    phone,
    address,
    city,
    country = 'Kenya',
    taxId = '',
    mainBranchName,
    displayName,
    userId,
  } = data;

  console.log('[createCompleteCompanySetup] Starting company setup using entity pattern for user:', userId);

  // Validate required fields
  if (!companyName?.trim()) {
    throw new Error('Company name is required');
  }
  if (!userId?.trim()) {
    throw new Error('User ID is required');
  }

  // Verify authentication
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== userId) {
    const error: any = new Error('User not authenticated or UID mismatch');
    error.code = 'auth/user-not-authenticated';
    throw error;
  }

  try {
    // PHASE A: Create company entity (no dependencies - works like inventory)
    const { createCompanyEntity } = await import('@/lib/entities/company');
    
    console.log('[createCompleteCompanySetup] Phase A: Creating company entity...');
    const companyId = await createCompanyEntity({
      name: companyName,
      phone: phone?.trim(),
      address: address?.trim(),
      city: city?.trim(),
      country: country?.trim() || 'Kenya',
    });
    
    console.log('[createCompleteCompanySetup] ✅ Phase A: Company entity created:', companyId);

    // PHASE B: Bootstrap company (now company exists, rules can evaluate safely)
    const { bootstrapCompany } = await import('@/lib/entities/company');
    
    console.log('[createCompleteCompanySetup] Phase B: Bootstrapping company...');
    const bootstrapResult = await bootstrapCompany({
      companyId,
      mainBranchName: mainBranchName.trim() || 'Main Branch',
      phone: phone?.trim(),
      address: address?.trim(),
      city: city?.trim(),
      taxId: taxId?.trim(),
      displayName: displayName.trim(),
    });
    
    console.log('[createCompleteCompanySetup] ✅ Phase B: Company bootstrapped:', bootstrapResult);

    console.log('[createCompleteCompanySetup] ✅ Complete company setup successful:', {
      companyId,
      branchId: bootstrapResult.branchId,
      memberId: bootstrapResult.memberId,
    });

    return {
      companyId,
      branchId: bootstrapResult.branchId,
      memberId: bootstrapResult.memberId,
      success: true,
    };
  } catch (error: any) {
    console.error('[createCompleteCompanySetup] ❌ Error during company setup:', error);
    console.error('[createCompleteCompanySetup] Error details:', {
      code: error.code,
      message: error.message,
      stack: error.stack?.substring(0, 500),
    });

    // Return error details for proper handling
    return {
      companyId: '',
      branchId: '',
      memberId: '',
      success: false,
      error: error.message || 'Failed to create company setup',
    };
  }
}

/**
 * Verify company setup was completed successfully
 * Useful for cleanup or verification after errors
 */
export async function verifyCompanySetup(userId: string): Promise<{
  hasUser: boolean;
  hasCompany: boolean;
  hasBranch: boolean;
  hasMembership: boolean;
  companyId?: string;
  branchId?: string;
}> {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    const hasUser = userDoc.exists();
    const userData = userDoc.data();
    const companyId = userData?.companyId;
    const branchId = userData?.branchId;

    let hasCompany = false;
    let hasBranch = false;
    let hasMembership = false;

    if (companyId) {
      const companyRef = doc(db, 'companies', companyId);
      const companyDoc = await getDoc(companyRef);
      hasCompany = companyDoc.exists();

      const memberRef = doc(db, 'companyMembers', `${userId}_${companyId}`);
      const memberDoc = await getDoc(memberRef);
      hasMembership = memberDoc.exists();

      if (branchId) {
        const branchRef = doc(db, 'branches', branchId);
        const branchDoc = await getDoc(branchRef);
        hasBranch = branchDoc.exists();
      }
    }

    return {
      hasUser,
      hasCompany,
      hasBranch,
      hasMembership,
      companyId: companyId || undefined,
      branchId: branchId || undefined,
    };
  } catch (error) {
    console.error('[verifyCompanySetup] Error verifying setup:', error);
    return {
      hasUser: false,
      hasCompany: false,
      hasBranch: false,
      hasMembership: false,
    };
  }
}
