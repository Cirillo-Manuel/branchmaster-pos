import { collection, doc, getDoc, setDoc, updateDoc, Timestamp, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Company, SubscriptionPlan, SubscriptionStatus, PricingType } from '@/types';

// Get company by ID
export const getCompany = async (companyId: string): Promise<Company | null> => {
  try {
    const companyDoc = await getDoc(doc(db, 'companies', companyId));
    if (companyDoc.exists()) {
      return { id: companyDoc.id, ...companyDoc.data() } as Company;
    }
    return null;
  } catch (error) {
    console.error('Error getting company:', error);
    return null;
  }
};

// Create a new company
export const createCompany = async (
  companyData: Omit<Company, 'id' | 'createdAt' | 'updatedAt' | 'subscription' | 'settings'> & {
    subscription?: Partial<Company['subscription']>;
    settings?: Partial<Company['settings']>;
  },
  createdBy: string
): Promise<string> => {
  try {
    const now = Timestamp.now();
    const oneYearLater = new Date(now.toDate());
    oneYearLater.setFullYear(oneYearLater.getFullYear() + 1);

    // Default subscription (Free plan)
    const subscription = {
      plan: SubscriptionPlan.FREE,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: now,
      currentPeriodEnd: Timestamp.fromDate(oneYearLater),
      cancelAtPeriodEnd: false,
      features: {
        maxBranches: 1, // Start with 1 branch (the default branch)
        maxUsers: 1,
        advancedReports: false,
        apiAccess: false,
        etimsIntegration: false,
        multiLocation: false, // Disabled until second branch is created
        smsNotifications: false,
        smsCredits: 0,
      },
      billing: {
        mrr: 0,
        currency: 'KES',
        paymentMethod: 'card' as const,
        nextBillingDate: Timestamp.fromDate(oneYearLater),
      },
      ...companyData.subscription,
    };

    // Default settings
    const settings = {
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
      posQuickAddItems: false, // Disabled by default - admin must enable
      etimsEnabled: false,
      ...companyData.settings,
    };

    // Build company document - ensure all required fields are present
    const company: Omit<Company, 'id'> = {
      name: (companyData.name || '').trim(),
      email: (companyData.email || '').trim().toLowerCase(),
      phone: (companyData.phone || '').trim(),
      address: (companyData.address || '').trim(),
      city: (companyData.city || '').trim(),
      country: (companyData.country || 'Kenya').trim(),
      taxId: (companyData.taxId || '').trim(),
      ...(companyData.logoUrl && { logoUrl: companyData.logoUrl }), // Only include if defined
      subscription,
      settings,
      createdAt: now,
      updatedAt: now,
      createdBy: createdBy.trim(), // Ensure no whitespace
    };
    
    // Final validation - ensure required fields for Firestore rule
    console.error('[createCompany] Company document structure:', {
      hasName: !!company.name && company.name.length > 0,
      name: company.name,
      hasCreatedBy: !!company.createdBy && company.createdBy.length > 0,
      createdBy: company.createdBy,
      hasEmail: !!company.email,
      email: company.email,
    });
    
    if (!company.name || company.name.length === 0) {
      const error: any = new Error('Company name is required');
      error.code = 'validation/company-name-required';
      throw error;
    }
    
    if (!company.createdBy || company.createdBy.length === 0) {
      const error: any = new Error('CreatedBy is required');
      error.code = 'validation/createdby-required';
      throw error;
    }

    const companyRef = doc(collection(db, 'companies'));
    try {
      // Final validation: Ensure name is a non-empty string
      if (!company.name || typeof company.name !== 'string' || company.name.trim().length === 0) {
        const error: any = new Error('Company name must be a non-empty string');
        error.code = 'validation/invalid-name';
        throw error;
      }
      
      try {
        await setDoc(companyRef, company);
      } catch (writeError: any) {
        console.error('[createCompany] ❌ FIRESTORE WRITE FAILED!');
        console.error('[createCompany] Error code:', writeError.code);
        console.error('[createCompany] Error message:', writeError.message);
        throw writeError;
      }
    } catch (error: any) {
      console.error('[createCompany] ❌ Error creating company document:', error);
      console.error('[createCompany] Error code:', error.code);
      console.error('[createCompany] Error message:', error.message);
      console.error('[createCompany] Error details:', {
        code: error.code,
        message: error.message,
        stack: error.stack,
      });
      // Preserve the original error code
      const companyError: any = new Error(`Failed to create company document: ${error.message || error.code || 'Unknown error'}`);
      companyError.code = error.code || 'permission-denied';
      companyError.originalError = error;
      throw companyError;
    }
    
    const companyId = companyRef.id;
    
    // Also create subscription document in subscriptions collection for compatibility
    // This allows subscription checks to work properly
    const subscriptionRef = doc(db, 'subscriptions', companyId);
    try {
      await setDoc(subscriptionRef, subscription);
    } catch (error: any) {
      console.error('Error creating subscription document:', error);
      console.error('Error code:', error.code);
      console.error('Error message:', error.message);
      // Don't fail company creation if subscription creation fails
      // The subscription can be created later
      console.warn('Subscription document creation failed, but company was created. CompanyId:', companyId);
    }
    
    return companyId;
  } catch (error: any) {
    console.error('Error creating company:', error);
    // Re-throw with more context
    if (error.message && error.message.includes('Failed to create company document')) {
      throw error; // Already has context
    }
    // Preserve error code from inner error
    const finalError: any = error.message && error.message.includes('Failed to create company document')
      ? error // Already has context
      : new Error(`Failed to create company: ${error.message || error.code || 'Unknown error'}`);
    
    if (!finalError.code) {
      finalError.code = error.code || 'company-creation-failed';
    }
    if (!finalError.originalError && error) {
      finalError.originalError = error;
    }
    throw finalError;
  }
};

// Update company
export const updateCompany = async (
  companyId: string,
  updates: Partial<Omit<Company, 'id' | 'createdAt' | 'createdBy'>>
): Promise<void> => {
  try {
    const companyRef = doc(db, 'companies', companyId);
    
    // Remove undefined values from updates (Firestore doesn't allow undefined)
    const cleanUpdates: any = {};
    Object.keys(updates).forEach((key) => {
      const value = (updates as any)[key];
      if (value !== undefined) {
        cleanUpdates[key] = value;
      }
    });
    
    await updateDoc(companyRef, {
      ...cleanUpdates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating company:', error);
    throw error;
  }
};

// Get all companies (super admin only)
export const getAllCompanies = async (): Promise<Company[]> => {
  try {
    const companiesRef = collection(db, 'companies');
    const q = query(companiesRef, orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Company[];
  } catch (error) {
    console.error('Error getting all companies:', error);
    throw error;
  }
};

