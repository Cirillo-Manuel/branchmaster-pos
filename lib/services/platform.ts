import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { SubscriptionPlan, Subscription } from '@/types';

// Platform configuration interface
export interface PlatformConfig {
  id: string;
  paymentMethods: {
    mpesa: {
      enabled: boolean;
      sandboxMode: boolean;
      // Platform owner's Daraja credentials for subscription payments
      darajaConsumerKey?: string; // Encrypted
      darajaConsumerSecret?: string; // Encrypted
      darajaShortCode?: string;
      darajaPassKey?: string; // Encrypted
      darajaCallbackUrl?: string;
    };
    lipana: {
      enabled: boolean;
      // Platform owner's Lipana.dev credentials for subscription payments
      apiKey?: string; // Encrypted - lip_sk_live_... or lip_sk_test_...
      environment?: 'sandbox' | 'production';
      webhookSecret?: string; // Encrypted - for webhook signature verification
      webhookUrl?: string; // Webhook callback URL
    };
    stripe: {
      enabled: boolean;
      publishableKey?: string;
      secretKey?: string; // Encrypted
    };
    bankTransfer: {
      enabled: boolean;
      accountDetails?: string;
    };
  };
  smsProvider: {
    umscomms: {
      enabled: boolean;
      defaultApiKey?: string; // Platform-level default (encrypted)
      defaultAppId?: string; // UMSComms App ID
      defaultSenderId?: string; // Default Sender ID (UMS_SMS or UMS_TX)
      defaultApiUrl?: string; // Optional custom API URL (default: https://comms.umeskiasoftwares.com)
    };
  };
  websiteContent?: {
    product?: {
      title: string;
      content: string; // HTML content
      features?: string[]; // Array of feature descriptions
    };
    pricing?: {
      title: string;
      subtitle?: string;
      content: string; // HTML content
    };
    about?: {
      title: string;
      content: string; // HTML content
      mission?: string;
      vision?: string;
      values?: string[];
    };
    contact?: {
      title: string;
      content: string; // HTML content
      email?: string;
      phone?: string;
      address?: string;
      officeHours?: string;
    };
    support?: {
      title: string;
      content: string; // HTML content
      email?: string;
      phone?: string;
      faq?: Array<{ question: string; answer: string }>;
    };
  };
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// Subscription plan configuration (stored in Firestore for dynamic pricing)
export interface SubscriptionPlanConfig {
  plan: SubscriptionPlan;
  name: string;
  price: number; // Price in KES
  maxBranches: number; // -1 for unlimited
  maxUsers: number; // -1 for unlimited
  features: {
    advancedReports: boolean;
    apiAccess: boolean;
    etimsIntegration: boolean;
    multiLocation: boolean;
  };
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// Get platform configuration
export const getPlatformConfig = async (): Promise<PlatformConfig | null> => {
  try {
    const configDoc = await getDoc(doc(db, 'platform', 'config'));
    if (configDoc.exists()) {
      return { id: configDoc.id, ...configDoc.data() } as PlatformConfig;
    }
    return null;
  } catch (error) {
    console.error('Error getting platform config:', error);
    return null;
  }
};

// Helper function to remove undefined values from an object
const removeUndefined = (obj: any): any => {
  if (obj === null || obj === undefined) {
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(removeUndefined);
  }
  
  if (typeof obj === 'object') {
    const cleaned: any = {};
    for (const key in obj) {
      if (obj[key] !== undefined) {
        cleaned[key] = removeUndefined(obj[key]);
      }
    }
    return cleaned;
  }
  
  return obj;
};

// Update platform configuration
export const updatePlatformConfig = async (
  config: Partial<Omit<PlatformConfig, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<void> => {
  try {
    const configRef = doc(db, 'platform', 'config');
    const existing = await getDoc(configRef);
    
    const now = Timestamp.now();
    
    // Remove undefined values before saving
    const cleanedConfig = removeUndefined(config);
    
    if (existing.exists()) {
      await updateDoc(configRef, {
        ...cleanedConfig,
        updatedAt: now,
      });
    } else {
      await setDoc(configRef, {
        ...cleanedConfig,
        createdAt: now,
        updatedAt: now,
      });
    }
  } catch (error) {
    console.error('Error updating platform config:', error);
    throw error;
  }
};

// Get all subscription plan configurations
export const getSubscriptionPlanConfigs = async (): Promise<SubscriptionPlanConfig[]> => {
  try {
    const plansRef = collection(db, 'subscriptionPlans');
    const snapshot = await getDocs(plansRef);
    
    return snapshot.docs.map((doc) => ({
      ...doc.data(),
    })) as SubscriptionPlanConfig[];
  } catch (error) {
    console.error('Error getting subscription plan configs:', error);
    return [];
  }
};

// Get a specific subscription plan configuration
export const getSubscriptionPlanConfig = async (
  plan: SubscriptionPlan
): Promise<SubscriptionPlanConfig | null> => {
  try {
    const planDoc = await getDoc(doc(db, 'subscriptionPlans', plan));
    if (planDoc.exists()) {
      return planDoc.data() as SubscriptionPlanConfig;
    }
    return null;
  } catch (error) {
    console.error('Error getting subscription plan config:', error);
    return null;
  }
};

// Update subscription plan configuration
export const updateSubscriptionPlanConfig = async (
  planConfig: Omit<SubscriptionPlanConfig, 'createdAt' | 'updatedAt'>
): Promise<void> => {
  try {
    const planRef = doc(db, 'subscriptionPlans', planConfig.plan);
    const existing = await getDoc(planRef);
    
    const now = Timestamp.now();
    
    if (existing.exists()) {
      await updateDoc(planRef, {
        ...planConfig,
        updatedAt: now,
      });
    } else {
      await setDoc(planRef, {
        ...planConfig,
        createdAt: now,
        updatedAt: now,
      });
    }
  } catch (error) {
    console.error('Error updating subscription plan config:', error);
    throw error;
  }
};

// Get all subscriptions across all companies
export const getAllSubscriptions = async (): Promise<Array<{
  companyId: string;
  companyName?: string;
  subscription: Subscription;
}>> => {
  try {
    const subscriptionsRef = collection(db, 'subscriptions');
    const snapshot = await getDocs(subscriptionsRef);
    
    const subscriptions = await Promise.all(
      snapshot.docs.map(async (subscriptionDoc) => {
        const subscription = subscriptionDoc.data() as Subscription;
        const companyId = subscriptionDoc.id;
        
        // Get company name
        let companyName = 'Unknown Company';
        try {
          const companyDocRef = doc(db, 'companies', companyId);
          const companyDocSnapshot = await getDoc(companyDocRef);
          if (companyDocSnapshot.exists()) {
            const companyData = companyDocSnapshot.data() as { name?: string };
            companyName = companyData.name || 'Unknown Company';
          }
        } catch (error) {
          console.error('Error getting company name:', error);
        }
        
        return {
          companyId,
          companyName,
          subscription,
        };
      })
    );
    
    return subscriptions;
  } catch (error) {
    console.error('Error getting all subscriptions:', error);
    return [];
  }
};

// Initialize default subscription plans (run once)
export const initializeSubscriptionPlans = async (): Promise<void> => {
  const defaultPlans: Omit<SubscriptionPlanConfig, 'createdAt' | 'updatedAt'>[] = [
    {
      plan: SubscriptionPlan.FREE,
      name: 'Free',
      price: 0,
      maxBranches: 1,
      maxUsers: 1,
      features: {
        advancedReports: false,
        apiAccess: false,
        etimsIntegration: false,
        multiLocation: false,
      },
      isActive: true,
    },
    {
      plan: SubscriptionPlan.BASIC,
      name: 'Basic',
      price: 2499,
      maxBranches: 1,
      maxUsers: 3,
      features: {
        advancedReports: false,
        apiAccess: false,
        etimsIntegration: true,
        multiLocation: false,
      },
      isActive: true,
    },
    {
      plan: SubscriptionPlan.PROFESSIONAL,
      name: 'Professional',
      price: 5999,
      maxBranches: 5,
      maxUsers: 10,
      features: {
        advancedReports: true,
        apiAccess: false,
        etimsIntegration: true,
        multiLocation: true,
      },
      isActive: true,
    },
    {
      plan: SubscriptionPlan.ENTERPRISE,
      name: 'Enterprise',
      price: 12999,
      maxBranches: -1,
      maxUsers: -1,
      features: {
        advancedReports: true,
        apiAccess: true,
        etimsIntegration: true,
        multiLocation: true,
      },
      isActive: true,
    },
  ];

  const now = Timestamp.now();
  
  for (const plan of defaultPlans) {
    const planRef = doc(db, 'subscriptionPlans', plan.plan);
    const existing = await getDoc(planRef);
    
    if (!existing.exists()) {
      await setDoc(planRef, {
        ...plan,
        createdAt: now,
        updatedAt: now,
      });
    }
  }
};

