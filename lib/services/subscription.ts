import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  Subscription,
  SubscriptionPlan,
  SubscriptionStatus,
  SubscriptionFeatures,
} from '@/types';
import { SUBSCRIPTION_PLANS } from '@/lib/utils/constants';

// Get subscription for a company
export const getSubscription = async (
  companyId: string
): Promise<Subscription | null> => {
  try {
    const subscriptionDoc = await getDoc(
      doc(db, 'subscriptions', companyId)
    );
    
    if (subscriptionDoc.exists()) {
      return subscriptionDoc.data() as Subscription;
    }
    return null;
  } catch (error) {
    console.error('Error getting subscription:', error);
    return null;
  }
};

// Create initial subscription (free trial)
export const createInitialSubscription = async (
  companyId: string
): Promise<void> => {
  const freePlan = SUBSCRIPTION_PLANS.FREE;
  const now = Timestamp.now();
  
  const subscription: Subscription = {
    plan: SubscriptionPlan.FREE,
    status: SubscriptionStatus.ACTIVE,
    currentPeriodStart: now,
    currentPeriodEnd: new Timestamp(now.seconds + 30 * 24 * 60 * 60, 0), // 30 days trial
    cancelAtPeriodEnd: false,
    features: {
      maxBranches: freePlan.maxBranches,
      maxUsers: freePlan.maxUsers,
      advancedReports: freePlan.features.advancedReports,
      apiAccess: freePlan.features.apiAccess,
      etimsIntegration: freePlan.features.etimsIntegration,
      multiLocation: freePlan.features.multiLocation,
      smsNotifications: freePlan.features.smsNotifications,
      smsCredits: freePlan.smsCredits,
    },
    billing: {
      mrr: freePlan.price,
      currency: 'KES',
      paymentMethod: 'card',
      nextBillingDate: new Timestamp(now.seconds + 30 * 24 * 60 * 60, 0),
      smsUsage: {
        includedCredits: freePlan.smsCredits,
        purchasedCredits: 0,
        totalCredits: freePlan.smsCredits,
        smsUsed: 0,
        smsUsedThisMonth: 0,
        lastResetDate: now,
      },
    },
  };

  await setDoc(doc(db, 'subscriptions', companyId), subscription);
};

// Update subscription plan
export const updateSubscriptionPlan = async (
  companyId: string,
  newPlan: SubscriptionPlan
): Promise<void> => {
  // Custom plans cannot be updated this way - use updateCustomSubscription instead
  if (newPlan === SubscriptionPlan.CUSTOM) {
    throw new Error('Cannot update to custom plan using this method. Use createCustomSubscription or updateCustomSubscription instead.');
  }

  const planKey = newPlan.toUpperCase() as keyof typeof SUBSCRIPTION_PLANS;
  const plan = SUBSCRIPTION_PLANS[planKey];
  const subscription = await getSubscription(companyId);

  if (!subscription) {
    throw new Error('Subscription not found');
  }

  const updatedSubscription: Partial<Subscription> = {
    plan: newPlan,
    features: {
      maxBranches: plan.maxBranches,
      maxUsers: plan.maxUsers,
      advancedReports: plan.features.advancedReports,
      apiAccess: plan.features.apiAccess,
      etimsIntegration: plan.features.etimsIntegration,
      multiLocation: plan.features.multiLocation,
      smsNotifications: plan.features.smsNotifications,
      smsCredits: plan.smsCredits,
    },
    billing: {
      ...(subscription.billing || {}),
      mrr: plan.price,
      smsUsage: {
        includedCredits: plan.smsCredits,
        purchasedCredits: subscription.billing?.smsUsage?.purchasedCredits || 0,
        totalCredits: plan.smsCredits + (subscription.billing?.smsUsage?.purchasedCredits || 0),
        smsUsed: subscription.billing?.smsUsage?.smsUsed || 0,
        smsUsedThisMonth: subscription.billing?.smsUsage?.smsUsedThisMonth || 0,
        lastResetDate: subscription.billing?.smsUsage?.lastResetDate || Timestamp.now(),
      },
    },
  };

  await updateDoc(doc(db, 'subscriptions', companyId), updatedSubscription);
};

// Update payment method
export const updatePaymentMethod = async (
  companyId: string,
  paymentMethod: 'mpesa' | 'card' | 'bank_transfer' | 'cash'
): Promise<void> => {
  const subscription = await getSubscription(companyId);

  if (!subscription) {
    throw new Error('Subscription not found');
  }

  await updateDoc(doc(db, 'subscriptions', companyId), {
    'billing.paymentMethod': paymentMethod,
  });
};

// Grant access to company with cash payment (super admin only)
export const grantAccessWithCash = async (
  companyId: string,
  plan: SubscriptionPlan,
  months: number,
  amount: number,
  notes?: string
): Promise<void> => {
  try {
    const now = Timestamp.now();
    const periodEnd = new Timestamp(
      now.seconds + months * 30 * 24 * 60 * 60,
      now.nanoseconds
    );

    // Get plan details
    const planKey = plan.toUpperCase() as keyof typeof SUBSCRIPTION_PLANS;
    const planDetails = SUBSCRIPTION_PLANS[planKey];

    // Check if subscription exists
    let subscription = await getSubscription(companyId);
    
    const subscriptionData: Subscription = subscription ? {
      ...subscription,
      plan,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: false,
      features: {
        maxBranches: planDetails.maxBranches,
        maxUsers: planDetails.maxUsers,
        advancedReports: planDetails.features.advancedReports,
        apiAccess: planDetails.features.apiAccess,
        etimsIntegration: planDetails.features.etimsIntegration,
        multiLocation: planDetails.features.multiLocation,
        smsNotifications: planDetails.features.smsNotifications,
        smsCredits: planDetails.smsCredits || 0,
      },
      billing: {
        ...(subscription.billing || {}),
        mrr: planDetails.price,
        currency: 'KES',
        paymentMethod: 'cash',
        nextBillingDate: periodEnd,
        lastPaymentDate: now,
        lastPaymentAmount: amount,
        smsUsage: {
          includedCredits: planDetails.smsCredits,
          purchasedCredits: subscription.billing?.smsUsage?.purchasedCredits || 0,
          totalCredits: planDetails.smsCredits + (subscription.billing?.smsUsage?.purchasedCredits || 0),
          smsUsed: subscription.billing?.smsUsage?.smsUsed || 0,
          smsUsedThisMonth: subscription.billing?.smsUsage?.smsUsedThisMonth || 0,
          lastResetDate: subscription.billing?.smsUsage?.lastResetDate || now,
        },
      },
    } : {
      plan,
      status: SubscriptionStatus.ACTIVE,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: false,
      features: {
        maxBranches: planDetails.maxBranches,
        maxUsers: planDetails.maxUsers,
        advancedReports: planDetails.features.advancedReports,
        apiAccess: planDetails.features.apiAccess,
        etimsIntegration: planDetails.features.etimsIntegration,
        multiLocation: planDetails.features.multiLocation,
        smsNotifications: planDetails.features.smsNotifications,
        smsCredits: planDetails.smsCredits || 0,
      },
      billing: {
        mrr: planDetails.price,
        currency: 'KES',
        paymentMethod: 'cash',
        nextBillingDate: periodEnd,
        lastPaymentDate: now,
        lastPaymentAmount: amount,
      },
    };

    // Create or update subscription
    await setDoc(doc(db, 'subscriptions', companyId), subscriptionData);

    // Create billing history entry
    if (notes || amount > 0) {
      const { collection } = await import('firebase/firestore');
      const billingHistoryRef = doc(collection(db, 'billingHistory'));
      await setDoc(billingHistoryRef, {
        companyId,
        invoiceNumber: `CASH-${companyId}-${Date.now()}`,
        amount,
        currency: 'KES',
        plan,
        periodStart: now,
        periodEnd,
        paymentMethod: 'cash',
        paymentStatus: 'completed',
        paymentDate: now,
        createdAt: now,
        notes: notes || `Cash payment for ${months} month(s) - ${planDetails.name} plan`,
      });
    }

    // Update company subscription reference
    const { getCompany, updateCompany } = await import('./companies');
    const company = await getCompany(companyId);
    if (company) {
      await updateCompany(companyId, {
        subscription: subscriptionData,
      });
    }
  } catch (error) {
    console.error('Error granting access with cash:', error);
    throw error;
  }
};

// Check if company has access to a feature
export const hasFeatureAccess = async (
  companyId: string,
  feature: keyof SubscriptionFeatures
): Promise<boolean> => {
  const subscription = await getSubscription(companyId);
  
  if (!subscription) {
    return false;
  }

  if (subscription.status !== SubscriptionStatus.ACTIVE && 
      subscription.status !== SubscriptionStatus.TRIALING) {
    return false;
  }

  const featureValue = subscription.features[feature];
  return typeof featureValue === 'boolean' ? featureValue : false;
};

// Get usage statistics for a company
export const getUsageStats = async (companyId: string): Promise<{
  branchCount: number;
  userCount: number;
  maxBranches: number;
  maxUsers: number;
  canAddBranch: boolean;
  canAddUser: boolean;
}> => {
  const subscription = await getSubscription(companyId);
  
  // Get actual branch count
  const { getCompanyBranches } = await import('./branches');
  const branches = await getCompanyBranches(companyId);
  const branchCount = branches.length;

  // Get actual user count
  const { getCompanyUsers } = await import('./users');
  const users = await getCompanyUsers(companyId);
  const userCount = users.length;

  // If no subscription exists, allow first branch and first user
  if (!subscription) {
    return {
      branchCount,
      userCount,
      maxBranches: 1, // Default to 1 if no subscription
      maxUsers: 1, // Default to 1 if no subscription
      canAddBranch: branchCount === 0, // Allow first branch
      canAddUser: userCount === 0, // Allow first user
    };
  }

  const maxBranches = subscription.features.maxBranches === -1 ? Infinity : subscription.features.maxBranches;
  const maxUsers = subscription.features.maxUsers === -1 ? Infinity : subscription.features.maxUsers;

  return {
    branchCount,
    userCount,
    maxBranches,
    maxUsers,
    // Always allow first branch, then check subscription limits
    canAddBranch: branchCount === 0 || maxBranches === Infinity || branchCount < maxBranches,
    canAddUser: maxUsers === Infinity || userCount < maxUsers,
  };
};

// Check if company can add more branches
export const canAddBranch = async (companyId: string): Promise<boolean> => {
  const stats = await getUsageStats(companyId);
  
  // Always allow creating the first branch, even if subscription limit would block it
  // Every company needs at least one branch to function
  if (stats.branchCount === 0) {
    return true;
  }
  
  return stats.canAddBranch;
};

// Check if company can add more users
export const canAddUser = async (companyId: string): Promise<boolean> => {
  const stats = await getUsageStats(companyId);
  return stats.canAddUser;
};

// Update subscription status and billing info
export const updateSubscriptionStatus = async (
  companyId: string,
  updates: Partial<Subscription>
): Promise<void> => {
  try {
    const subscription = await getSubscription(companyId);
    if (!subscription) {
      throw new Error('Subscription not found');
    }

    await updateDoc(doc(db, 'subscriptions', companyId), {
      ...updates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating subscription status:', error);
    throw error;
  }
};

// Purchase additional SMS credits
export const purchaseSMSCredits = async (
  companyId: string,
  credits: number,
  amount: number,
  paymentMethod: 'mpesa' | 'lipana' | 'card' | 'bank_transfer' | 'cash' = 'cash'
): Promise<void> => {
  try {
    const subscription = await getSubscription(companyId);
    if (!subscription) {
      throw new Error('Subscription not found');
    }

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new Error('Subscription must be active to purchase SMS credits');
    }

    if (!subscription.features.smsNotifications) {
      throw new Error('SMS notifications must be enabled in your plan to purchase additional credits');
    }

    const now = Timestamp.now();
    const currentUsage = subscription.billing?.smsUsage || {
      includedCredits: subscription.features.smsCredits || 0,
      purchasedCredits: 0,
      totalCredits: subscription.features.smsCredits || 0,
      smsUsed: 0,
      smsUsedThisMonth: 0,
      lastResetDate: now,
    };

    // Add purchased credits to existing purchased credits
    const newPurchasedCredits = (currentUsage.purchasedCredits || 0) + credits;
    const newTotalCredits = (currentUsage.includedCredits || 0) + newPurchasedCredits;

    const updatedBilling = {
      ...(subscription.billing || {}),
      smsUsage: {
        ...currentUsage,
        purchasedCredits: newPurchasedCredits,
        totalCredits: newTotalCredits,
      },
      lastPaymentDate: now,
      lastPaymentAmount: amount,
    };

    await updateDoc(doc(db, 'subscriptions', companyId), {
      billing: updatedBilling,
      updatedAt: now,
    });

    // Record billing history
    const { collection } = await import('firebase/firestore');
    const billingHistoryRef = doc(collection(db, 'billingHistory'));
    await setDoc(billingHistoryRef, {
      companyId,
      invoiceNumber: `SMS-${companyId}-${Date.now()}`,
      amount,
      currency: 'KES',
      plan: subscription.plan,
      periodStart: now,
      periodEnd: subscription.currentPeriodEnd,
      paymentMethod,
      paymentStatus: 'completed',
      paymentDate: now,
      createdAt: now,
      notes: `Purchase of ${credits} additional SMS credits`,
    });
  } catch (error) {
    console.error('Error purchasing SMS credits:', error);
    throw error;
  }
};

