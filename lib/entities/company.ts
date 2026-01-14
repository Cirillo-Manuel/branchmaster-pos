/**
 * COMPANY ENTITY - Phase A: Pure Entity Creation
 * Phase B: Bootstrap (Membership, Branch, Settings)
 * 
 * This follows the same pattern as inventory entities:
 * - Phase A: Minimal entity creation (no dependencies)
 * - Phase B: Bootstrap after company exists (membership/branch can reference company)
 * 
 * Signup/Login MUST NOT create companies.
 * Companies are created separately after email verification.
 */

import { doc, collection, setDoc, getDoc, Timestamp, writeBatch } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/config";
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

export interface CreateCompanyEntityInput {
  name: string;
  phone?: string;
  address?: string;
  city?: string;
  country?: string;
}

export interface BootstrapCompanyInput {
  companyId: string;
  mainBranchName: string;
  phone?: string;
  address?: string;
  city?: string;
  taxId?: string;
  displayName?: string;
}

/**
 * PHASE A: Create company as a pure entity (no dependencies)
 * 
 * This is equivalent to creating an inventory item:
 * - Requires authentication
 * - Requires email verification
 * - Creates minimal company document
 * - Returns company ID
 * 
 * Rules can safely evaluate because:
 * - User exists (signup completed)
 * - Email verified (required)
 * - Company is just a document (like inventory)
 */
export async function createCompanyEntity(input: CreateCompanyEntityInput): Promise<string> {
  const user = auth.currentUser;

  if (!user) {
    const error: any = new Error("User not authenticated");
    error.code = "auth/user-not-authenticated";
    throw error;
  }

  if (!user.emailVerified) {
    const error: any = new Error("Email not verified");
    error.code = "auth/email-not-verified";
    throw error;
  }

  if (!input.name?.trim()) {
    const error: any = new Error("Company name is required");
    error.code = "validation/company-name-required";
    throw error;
  }

  // Generate ID exactly like inventory entities
  const companyRef = doc(collection(db, "companies"));
  const companyId = companyRef.id;

  // Create minimal company document - just the entity
  // Use type assertion because we're creating partial entity (subscription/settings added in Phase B)
  // This follows the entity pattern - minimal at creation, extended later
  const now = Timestamp.now();
  
  await setDoc(companyRef, {
    name: input.name.trim(),
    phone: input.phone?.trim() || '',
    address: input.address?.trim() || '',
    city: input.city?.trim() || '',
    country: input.country?.trim() || "Kenya",
    email: user.email?.toLowerCase() || '',
    taxId: '',
    createdBy: user.uid,
    createdAt: now,
    updatedAt: now,
    // Placeholder subscription (will be updated in Phase B)
    subscription: {
      plan: SubscriptionPlan.FREE,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: now,
      currentPeriodEnd: Timestamp.fromDate(new Date(now.toDate().setFullYear(now.toDate().getFullYear() + 1))),
      cancelAtPeriodEnd: false,
      features: {
        maxBranches: 1,
        maxUsers: 1,
        advancedReports: false,
        apiAccess: false,
        etimsIntegration: false,
        multiLocation: false,
        smsNotifications: false,
        smsCredits: 0,
      },
      billing: {
        mrr: 0,
        currency: 'KES',
        paymentMethod: 'card' as const,
        nextBillingDate: Timestamp.fromDate(new Date(now.toDate().setFullYear(now.toDate().getFullYear() + 1))),
      },
    },
    // Placeholder settings (will be updated in Phase B)
    settings: {
      currency: 'KES',
      timezone: 'Africa/Nairobi',
      dateFormat: 'dd/MM/yyyy',
      fiscalYearStart: '01/01',
      defaultTaxRate: 0.16,
      pricingType: PricingType.TAX_INCLUSIVE,
      lowStockThreshold: 10,
      enableLoyalty: false,
      enableCredit: false,
      creditLimit: 0,
      posQuickAddItems: false,
      etimsEnabled: false,
      mainBranchName: 'Main Branch',
    },
  } as Omit<Company, 'id'>);

  console.log("[createCompanyEntity] ✅ Company entity created:", companyId);

  return companyId;
}

/**
 * PHASE B: Bootstrap company (Membership, Branch, Settings, Subscription)
 * 
 * This is called AFTER company entity exists.
 * Now all Firestore rules can safely evaluate because:
 * - Company exists (can reference in rules)
 * - User exists (signup completed)
 * - Email verified (required for Phase A)
 */
export async function bootstrapCompany(input: BootstrapCompanyInput): Promise<{
  branchId: string;
  memberId: string;
}> {
  const user = auth.currentUser;

  if (!user) {
    const error: any = new Error("User not authenticated");
    error.code = "auth/user-not-authenticated";
    throw error;
  }

  // Verify company exists
  const companyRef = doc(db, 'companies', input.companyId);
  const companyDoc = await getDoc(companyRef);
  
  if (!companyDoc.exists()) {
    const error: any = new Error("Company not found");
    error.code = "not-found";
    throw error;
  }

  const companyData = companyDoc.data();
  
  // Verify user is the creator
  if (companyData.createdBy !== user.uid) {
    const error: any = new Error("Unauthorized: You can only bootstrap companies you created");
    error.code = "permission-denied";
    throw error;
  }

  const now = Timestamp.now();
  const oneYearLater = Timestamp.fromDate(new Date(now.toDate().setFullYear(now.toDate().getFullYear() + 1)));

  // Generate IDs
  const branchId = doc(collection(db, 'branches')).id;
  const memberId = `${user.uid}_${input.companyId}`;

  // 1. Update company with subscription and settings
  const companyUpdate: Partial<Company> = {
    subscription: {
      plan: SubscriptionPlan.FREE,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: now,
      currentPeriodEnd: oneYearLater,
      cancelAtPeriodEnd: false,
      features: {
        maxBranches: 1,
        maxUsers: 1,
        advancedReports: false,
        apiAccess: false,
        etimsIntegration: false,
        multiLocation: false,
        smsNotifications: false,
        smsCredits: 0,
      },
      billing: {
        mrr: 0,
        currency: 'KES',
        paymentMethod: 'card' as const,
        nextBillingDate: oneYearLater,
      },
    },
    settings: {
      currency: 'KES',
      timezone: 'Africa/Nairobi',
      dateFormat: 'dd/MM/yyyy',
      fiscalYearStart: '01/01',
      defaultTaxRate: 0.16,
      pricingType: PricingType.TAX_INCLUSIVE,
      lowStockThreshold: 10,
      enableLoyalty: false,
      enableCredit: false,
      creditLimit: 0,
      posQuickAddItems: false,
      etimsEnabled: false,
      mainBranchName: input.mainBranchName.trim() || 'Main Branch',
    },
    ...(input.taxId && { taxId: input.taxId.trim() }),
    updatedAt: now,
  };

  // 2. Create branch document
  const branch: Omit<Branch, 'id'> = {
    companyId: input.companyId,
    name: input.mainBranchName.trim() || 'Main Branch',
    code: 'MAIN',
    address: input.address?.trim() || companyData.address || null,
    city: input.city?.trim() || companyData.city || null,
    phone: input.phone?.trim() || companyData.phone || null,
    email: companyData.email || user.email?.toLowerCase() || null,
    isActive: true,
    settings: {
      enableReceiptPrinting: false,
      enableSMSNotifications: false,
      enableEmailReceipts: false,
      defaultPaymentMethod: PaymentMethod.CASH,
      enablePaybill: false,
      allowNegativeStock: false,
    },
    createdAt: now,
    updatedAt: now,
  };

  // 3. Create company membership
  const membership = {
    userId: user.uid,
    companyId: input.companyId,
    role: CompanyMemberRole.OWNER,
    branchId, // Assign branch immediately
    permissions: getRolePermissions(CompanyMemberRole.OWNER),
    status: MembershipStatus.ACTIVE,
    invitedBy: user.uid,
    invitedAt: now,
    joinedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  // 4. Update user profile
  const userRef = doc(db, 'users', user.uid);
  const userDoc = await getDoc(userRef);
  
  const userProfile = {
    companyId: input.companyId,
    branchId,
    role: UserRole.COMPANY_ADMIN,
    isActive: true,
    updatedAt: now,
    ...(userDoc.exists() ? {} : { 
      email: user.email?.toLowerCase() || null,
      displayName: input.displayName?.trim() || user.displayName || null,
      permissions: [],
      createdAt: now 
    }),
  };

  console.log('[bootstrapCompany] Starting bootstrap for company:', input.companyId);

  // Use batch write for atomic operations
  const batch = writeBatch(db);
  
  // Update company with subscription and settings
  batch.update(companyRef, companyUpdate);
  
  // Create branch
  const branchRef = doc(db, 'branches', branchId);
  batch.set(branchRef, branch);
  
  // Create company membership
  const memberRef = doc(db, 'companyMembers', memberId);
  batch.set(memberRef, membership);
  
  // Update/create user profile with company info
  batch.set(userRef, userProfile, { merge: true });
  
  // Commit batch
  await batch.commit();
  console.log('[bootstrapCompany] ✅ Bootstrap completed (company, branch, membership, user)');

  return {
    branchId,
    memberId,
  };
}
