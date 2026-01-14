import { doc, setDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Subscription, SubscriptionPlan, SubscriptionStatus } from '@/types';
import {
  CustomSubscriptionConfig,
  calculateCustomSubscriptionPrice,
  DEFAULT_CUSTOM_PRICING,
} from '@/lib/utils/custom-subscription-pricing';

// Create or update a custom subscription
export const createCustomSubscription = async (
  companyId: string,
  config: CustomSubscriptionConfig,
  paymentMethod: 'card' | 'bank_transfer' = 'card'
): Promise<void> => {
  const pricing = calculateCustomSubscriptionPrice(config, DEFAULT_CUSTOM_PRICING);
  const now = Timestamp.now();
  
  // Calculate end date based on duration
  const durationMonths: Record<typeof config.duration, number> = {
    monthly: 1,
    quarterly: 3,
    semiAnnual: 6,
    annual: 12,
  };
  
  const months = durationMonths[config.duration];
  const endDate = new Date(now.toDate());
  endDate.setMonth(endDate.getMonth() + months);
  
  const subscription: Subscription = {
    plan: SubscriptionPlan.CUSTOM,
    status: SubscriptionStatus.ACTIVE,
    currentPeriodStart: now,
    currentPeriodEnd: Timestamp.fromDate(endDate),
    cancelAtPeriodEnd: false,
    features: {
      maxBranches: config.maxBranches,
      maxUsers: config.maxUsers,
      advancedReports: config.features.advancedReports,
      apiAccess: config.features.apiAccess,
      etimsIntegration: config.features.etimsIntegration,
      multiLocation: config.features.multiLocation,
      smsNotifications: config.features.smsNotifications,
      smsCredits: (config.features as any).smsCredits || 0,
    },
    billing: {
      mrr: pricing.monthlyPrice,
      currency: 'KES',
      paymentMethod,
      nextBillingDate: Timestamp.fromDate(endDate),
    },
  };
  
  await setDoc(doc(db, 'subscriptions', companyId), subscription);
};

// Update custom subscription configuration
export const updateCustomSubscription = async (
  companyId: string,
  config: CustomSubscriptionConfig
): Promise<void> => {
  const existingSubscription = await getSubscription(companyId);
  if (!existingSubscription) {
    throw new Error('Subscription not found');
  }
  
  if (existingSubscription.plan !== SubscriptionPlan.CUSTOM) {
    throw new Error('Subscription is not a custom plan');
  }
  
  const pricing = calculateCustomSubscriptionPrice(config, DEFAULT_CUSTOM_PRICING);
  const now = Timestamp.now();
  
  // Calculate end date based on duration
  const durationMonths: Record<typeof config.duration, number> = {
    monthly: 1,
    quarterly: 3,
    semiAnnual: 6,
    annual: 12,
  };
  
  const months = durationMonths[config.duration];
  const endDate = new Date(now.toDate());
  endDate.setMonth(endDate.getMonth() + months);
  
  await updateDoc(doc(db, 'subscriptions', companyId), {
    features: {
      maxBranches: config.maxBranches,
      maxUsers: config.maxUsers,
      advancedReports: config.features.advancedReports,
      apiAccess: config.features.apiAccess,
      etimsIntegration: config.features.etimsIntegration,
      multiLocation: config.features.multiLocation,
      smsNotifications: config.features.smsNotifications,
    },
    billing: {
      ...existingSubscription.billing,
      mrr: pricing.monthlyPrice,
      nextBillingDate: Timestamp.fromDate(endDate),
    },
    currentPeriodEnd: Timestamp.fromDate(endDate),
  });
};

// Import getSubscription for type checking
import { getSubscription } from './subscription';

