/**
 * SMS Usage Tracking Service
 * Tracks SMS usage and manages billing warnings
 */

import { doc, updateDoc, getDoc, Timestamp, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Subscription, SubscriptionStatus } from '@/types';
import { SUBSCRIPTION_PLANS } from '@/lib/utils/constants';

/**
 * Track SMS usage - increments the SMS counter
 */
export const trackSMSUsage = async (
  companyId: string,
  count: number = 1
): Promise<void> => {
  try {
    const subscriptionRef = doc(db, 'subscriptions', companyId);
    
    await runTransaction(db, async (transaction) => {
      const subscriptionDoc = await transaction.get(subscriptionRef);
      
      if (!subscriptionDoc.exists()) {
        throw new Error('Subscription not found');
      }
      
      const subscription = subscriptionDoc.data() as Subscription;
      const now = Timestamp.now();
      
      // Initialize SMS usage if not exists
      const currentUsage = subscription.billing?.smsUsage || {
        includedCredits: subscription.features.smsCredits || 0,
        purchasedCredits: 0,
        totalCredits: subscription.features.smsCredits || 0,
        smsUsed: 0,
        smsUsedThisMonth: 0,
        lastResetDate: now,
      };
      
      // Check if we need to reset monthly usage
      const lastResetDate = currentUsage.lastResetDate;
      const shouldReset = !lastResetDate || 
        (lastResetDate && shouldResetMonthlyUsage(lastResetDate.toDate()));
      
      let smsUsed = currentUsage.smsUsed || 0;
      let smsUsedThisMonth = currentUsage.smsUsedThisMonth || 0;
      
      if (shouldReset) {
        // Reset monthly usage (keep purchased credits, reset included credits)
        smsUsedThisMonth = count;
        smsUsed = (smsUsed || 0) + count;
      } else {
        // Increment usage
        smsUsedThisMonth = (smsUsedThisMonth || 0) + count;
        smsUsed = (smsUsed || 0) + count;
      }
      
      // Recalculate total credits (included credits reset monthly, purchased credits persist)
      const includedCredits = subscription.features.smsCredits || 0;
      const purchasedCredits = currentUsage.purchasedCredits || 0;
      const totalCredits = includedCredits + purchasedCredits;
      
      const updatedBilling = {
        ...(subscription.billing || {}),
        smsUsage: {
          includedCredits,
          purchasedCredits,
          totalCredits,
          smsUsed,
          smsUsedThisMonth,
          lastResetDate: shouldReset ? now : (lastResetDate || now),
        },
      };
      
      transaction.update(subscriptionRef, {
        billing: updatedBilling,
        updatedAt: now,
      });
    });
  } catch (error) {
    console.error('Error tracking SMS usage:', error);
    // Don't throw - usage tracking shouldn't block SMS sending
  }
};

/**
 * Check if monthly usage should be reset
 */
const shouldResetMonthlyUsage = (lastResetDate: Date): boolean => {
  const now = new Date();
  const lastReset = new Date(lastResetDate);
  
  // Reset if it's a new month
  return now.getMonth() !== lastReset.getMonth() || 
         now.getFullYear() !== lastReset.getFullYear();
};

/**
 * Get SMS usage statistics
 */
export const getSMSUsage = async (companyId: string): Promise<{
  used: number;
  usedThisMonth: number;
  credits?: number;
  remaining?: number;
  hasCredits: boolean;
  isLow: boolean;
  isExceeded: boolean;
}> => {
  try {
    const subscriptionDoc = await getDoc(doc(db, 'subscriptions', companyId));
    
    if (!subscriptionDoc.exists()) {
      return {
        used: 0,
        usedThisMonth: 0,
        hasCredits: false,
        isLow: false,
        isExceeded: false,
      };
    }
    
    const subscription = subscriptionDoc.data() as Subscription;
    const smsUsage = subscription.billing?.smsUsage;
    
    if (!smsUsage) {
      return {
        used: 0,
        usedThisMonth: 0,
        hasCredits: false,
        isLow: false,
        isExceeded: false,
      };
    }
    
    const used = smsUsage.smsUsed || 0;
    const usedThisMonth = smsUsage.smsUsedThisMonth || 0;
    const totalCredits = smsUsage.totalCredits || 0;
    const hasCredits = totalCredits > 0;
    const remaining = hasCredits ? Math.max(0, totalCredits - usedThisMonth) : 0;
    const isLow = hasCredits && remaining < (totalCredits * 0.2); // Less than 20% remaining
    const isExceeded = hasCredits && remaining <= 0;
    
    return {
      used,
      usedThisMonth,
      credits: totalCredits,
      remaining,
      hasCredits,
      isLow,
      isExceeded,
    };
  } catch (error) {
    console.error('Error getting SMS usage:', error);
    return {
      used: 0,
      usedThisMonth: 0,
      hasCredits: false,
      isLow: false,
      isExceeded: false,
    };
  }
};

/**
 * Check if SMS billing is active
 * SMS is active if:
 * 1. Subscription is active, trialing, or past_due (past_due still has access)
 * 2. Company has SMS credits (either included in plan or purchased)
 *    OR subscription plan includes SMS (Basic, Professional, Enterprise)
 * 
 * Note: We check for credits first, then fall back to plan-based check
 * This handles cases where subscriptions might not have smsNotifications feature flag set
 */
export const isSMSBillingActive = async (companyId: string): Promise<boolean> => {
  try {
    const subscriptionDoc = await getDoc(doc(db, 'subscriptions', companyId));
    
    if (!subscriptionDoc.exists()) {
      console.log('[isSMSBillingActive] No subscription found for company:', companyId);
      return false;
    }
    
    const subscription = subscriptionDoc.data() as Subscription;
    
    // Check subscription status (active, trialing, or past_due all have access)
    const hasAccess = subscription.status === SubscriptionStatus.ACTIVE || 
                     subscription.status === SubscriptionStatus.TRIALING ||
                     subscription.status === SubscriptionStatus.PAST_DUE;
    
    if (!hasAccess) {
      console.log('[isSMSBillingActive] Subscription not active. Status:', subscription.status);
      return false;
    }
    
    // Check if company has SMS credits (either included or purchased)
    const includedCredits = subscription.features?.smsCredits || 0;
    const purchasedCredits = subscription.billing?.smsUsage?.purchasedCredits || 0;
    const totalCredits = includedCredits + purchasedCredits;
    
    // If they have credits, SMS is active
    if (totalCredits > 0) {
      console.log('[isSMSBillingActive] SMS active - has credits:', { includedCredits, purchasedCredits, totalCredits });
      return true;
    }
    
    // Fallback: Check if plan includes SMS (for subscriptions that might not have credits initialized)
    const planKey = subscription.plan.toUpperCase() as keyof typeof SUBSCRIPTION_PLANS;
    const planConfig = SUBSCRIPTION_PLANS[planKey];
    const planHasSMS = planConfig?.features?.smsNotifications === true && (planConfig?.smsCredits || 0) > 0;
    
    if (planHasSMS) {
      console.log('[isSMSBillingActive] SMS active - plan includes SMS:', subscription.plan);
      return true;
    }
    
    // Also check the smsNotifications feature flag as a final check
    if (subscription.features?.smsNotifications === true) {
      console.log('[isSMSBillingActive] SMS active - feature flag enabled');
      return true;
    }
    
    console.log('[isSMSBillingActive] SMS not active:', {
      plan: subscription.plan,
      status: subscription.status,
      smsNotifications: subscription.features?.smsNotifications,
      smsCredits: subscription.features?.smsCredits,
      purchasedCredits: subscription.billing?.smsUsage?.purchasedCredits,
      totalCredits,
      planHasSMS,
    });
    
    return false;
  } catch (error) {
    console.error('[isSMSBillingActive] Error checking SMS billing status:', error);
    return false;
  }
};

/**
 * Reset monthly SMS usage (called when billing period renews)
 */
export const resetMonthlySMSUsage = async (companyId: string): Promise<void> => {
  try {
    const subscriptionRef = doc(db, 'subscriptions', companyId);
    const subscriptionDoc = await getDoc(subscriptionRef);
    
    if (!subscriptionDoc.exists()) {
      return;
    }
    
    const subscription = subscriptionDoc.data() as Subscription;
    
    if (!subscription.billing?.smsUsage) {
      return;
    }
    
    const includedCredits = subscription.features.smsCredits || 0;
    const purchasedCredits = subscription.billing.smsUsage.purchasedCredits || 0;
    const totalCredits = includedCredits + purchasedCredits;
    
    await updateDoc(subscriptionRef, {
      'billing.smsUsage.smsUsedThisMonth': 0,
      'billing.smsUsage.lastResetDate': Timestamp.now(),
      'billing.smsUsage.includedCredits': includedCredits,
      'billing.smsUsage.totalCredits': totalCredits,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error resetting monthly SMS usage:', error);
  }
};

