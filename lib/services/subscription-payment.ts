/**
 * Subscription Payment Service
 * Handles subscription payments using platform owner's Daraja API
 */

import { getPlatformConfig } from './platform';
import { getSubscription, updateSubscriptionStatus } from './subscription';
// Daraja removed - will be re-implemented later
// import { initiateSTKPush } from './daraja';
import { SubscriptionStatus, Subscription } from '@/types';
import { Timestamp } from 'firebase/firestore';
// Phone number formatting utility (replaced Daraja dependency)
const formatPhoneNumberForMpesa = (phone: string): string => {
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '254' + cleaned.substring(1);
  } else if (!cleaned.startsWith('254')) {
    cleaned = '254' + cleaned;
  }
  return cleaned;
};

export interface SubscriptionPaymentRequest {
  companyId: string;
  phoneNumber: string; // User's phone number
  amount?: number; // Optional: if not provided, will fetch from subscription
}

export interface SubscriptionPaymentResponse {
  success: boolean;
  checkoutRequestID?: string;
  merchantRequestID?: string;
  customerMessage?: string;
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Initiate subscription payment using platform owner's Daraja API
 */
export const initiateSubscriptionPayment = async (
  request: SubscriptionPaymentRequest
): Promise<SubscriptionPaymentResponse> => {
  try {
    // Get platform configuration (platform owner's Daraja credentials)
    const platformConfig = await getPlatformConfig();
    if (!platformConfig || !platformConfig.paymentMethods.mpesa.enabled) {
      return {
        success: false,
        errorCode: 'MPESA_NOT_ENABLED',
        errorMessage: 'M-Pesa payment is not enabled on the platform',
      };
    }

    // Get subscription to determine payment amount
    const subscription = await getSubscription(request.companyId);
    if (!subscription) {
      return {
        success: false,
        errorCode: 'SUBSCRIPTION_NOT_FOUND',
        errorMessage: 'Subscription not found for this company',
      };
    }

    // Determine payment amount
    let amount = request.amount;
    if (!amount) {
      // Fetch amount from subscription billing
      amount = subscription.billing.mrr; // Monthly Recurring Revenue
      
      // If subscription is past due, calculate total due
      if (subscription.status === SubscriptionStatus.PAST_DUE) {
        const now = new Date();
        const periodEnd = subscription.currentPeriodEnd.toDate();
        const daysPastDue = Math.floor((now.getTime() - periodEnd.getTime()) / (1000 * 60 * 60 * 24));
        // Add any outstanding balance (simplified - in production, track actual outstanding)
        amount = subscription.billing.mrr;
      }
    }

    if (!amount || amount <= 0) {
      return {
        success: false,
        errorCode: 'INVALID_AMOUNT',
        errorMessage: 'Invalid payment amount',
      };
    }

    // Format phone number
    let formattedPhone: string;
    try {
      formattedPhone = formatPhoneNumberForMpesa(request.phoneNumber);
    } catch (error: any) {
      return {
        success: false,
        errorCode: 'INVALID_PHONE',
        errorMessage: `Invalid phone number: ${error.message}`,
      };
    }

    // Get platform owner's Daraja config from platform settings
    const mpesaConfig = platformConfig.paymentMethods.mpesa;
    
    if (!mpesaConfig.darajaConsumerKey || !mpesaConfig.darajaConsumerSecret || !mpesaConfig.darajaShortCode || !mpesaConfig.darajaPassKey) {
      return {
        success: false,
        errorCode: 'DARAJA_NOT_CONFIGURED',
        errorMessage: 'Platform owner has not configured Daraja API credentials. Please contact support.',
      };
    }

    // Daraja removed - subscription payment temporarily disabled
    return {
      success: false,
      errorCode: 'DARAJA_REMOVED',
      errorMessage: 'M-Pesa subscription payment is temporarily disabled. Will be re-implemented soon.',
    };
    
    /* Daraja removed - commented out for now
    const { decryptDarajaCredential } = await import('./daraja');
    
    const darajaConfig = {
      consumerKey: decryptDarajaCredential(mpesaConfig.darajaConsumerKey),
      consumerSecret: decryptDarajaCredential(mpesaConfig.darajaConsumerSecret),
      shortCode: mpesaConfig.darajaShortCode,
      passKey: decryptDarajaCredential(mpesaConfig.darajaPassKey),
      environment: mpesaConfig.sandboxMode ? 'sandbox' as const : 'production' as const,
      isActive: true,
      callbackUrl: mpesaConfig.darajaCallbackUrl || `${process.env.NEXT_PUBLIC_APP_URL || 'https://branchmaster-pos.vercel.app'}/api/daraja/subscription-payment/callback`,
      accountReference: `SUB-${request.companyId}`,
      transactionDesc: `Subscription Payment - ${subscription.plan}`,
    };

    const stkResponse = await initiateSTKPush(
      darajaConfig,
      {
        phoneNumber: formattedPhone,
        amount,
        accountReference: darajaConfig.accountReference,
        transactionDesc: darajaConfig.transactionDesc,
        callbackUrl: darajaConfig.callbackUrl,
      }
    );

    if (stkResponse.success && stkResponse.checkoutRequestID) {
      const { doc, setDoc, collection } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase/config');
      
      await setDoc(doc(collection(db, 'subscriptionPayments'), stkResponse.checkoutRequestID), {
        companyId: request.companyId,
        phoneNumber: formattedPhone,
        amount,
        checkoutRequestID: stkResponse.checkoutRequestID,
        merchantRequestID: stkResponse.merchantRequestID,
        status: 'pending',
        subscriptionPlan: subscription.plan,
        createdAt: Timestamp.now(),
      });
    }

    return {
      success: stkResponse.success,
      checkoutRequestID: stkResponse.checkoutRequestID,
      merchantRequestID: stkResponse.merchantRequestID,
      customerMessage: stkResponse.customerMessage,
      errorCode: stkResponse.errorCode,
      errorMessage: stkResponse.errorMessage,
    };
    */
  } catch (error: any) {
    console.error('Error initiating subscription payment:', error);
    return {
      success: false,
      errorCode: 'PAYMENT_ERROR',
      errorMessage: error.message || 'Failed to initiate payment',
    };
  }
};

/**
 * Process subscription payment callback and update subscription status
 */
export const processSubscriptionPaymentCallback = async (
  paymentStatus: {
    checkoutRequestID: string;
    merchantRequestID: string;
    resultCode: number;
    mpesaReceiptNumber?: string;
    amount?: number;
    phoneNumber?: string;
  }
): Promise<{ success: boolean; subscriptionUpdated: boolean; error?: string }> => {
  try {
    const { doc, getDoc, updateDoc, Timestamp } = await import('firebase/firestore');
    const { db } = await import('@/lib/firebase/config');

    // Find subscription payment record
    const paymentDoc = await getDoc(doc(db, 'subscriptionPayments', paymentStatus.checkoutRequestID));
    
    if (!paymentDoc.exists()) {
      return {
        success: false,
        subscriptionUpdated: false,
        error: 'Payment record not found',
      };
    }

    const paymentData = paymentDoc.data();
    const companyId = paymentData.companyId;

    // Update payment record
    await updateDoc(doc(db, 'subscriptionPayments', paymentStatus.checkoutRequestID), {
      status: paymentStatus.resultCode === 0 ? 'completed' : 'failed',
      mpesaReceiptNumber: paymentStatus.mpesaReceiptNumber,
      amount: paymentStatus.amount,
      phoneNumber: paymentStatus.phoneNumber,
      updatedAt: Timestamp.now(),
    });

    // If payment successful, update subscription status
    if (paymentStatus.resultCode === 0) {
      const subscription = await getSubscription(companyId);
      if (subscription) {
        const now = Timestamp.now();
        const periodEnd = new Timestamp(
          now.seconds + 30 * 24 * 60 * 60, // 30 days from now
          now.nanoseconds
        );

        // Update subscription to ACTIVE and extend period
        await updateSubscriptionStatus(companyId, {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          billing: {
            ...subscription.billing,
            nextBillingDate: periodEnd,
            lastPaymentDate: now,
            lastPaymentAmount: paymentStatus.amount || subscription.billing.mrr,
            paymentMethod: 'mpesa', // Update payment method
          },
        });

        // Create billing history entry
        const { createBillingHistory } = await import('./billing');
        await createBillingHistory({
          companyId,
          invoiceNumber: `INV-${now.toMillis()}-${companyId.slice(0, 8)}`,
          amount: paymentStatus.amount || subscription.billing.mrr,
          currency: 'KES',
          plan: subscription.plan,
          periodStart: subscription.currentPeriodStart,
          periodEnd: periodEnd,
          paymentMethod: 'mpesa',
          paymentStatus: 'completed',
          paymentDate: now,
          transactionId: paymentStatus.mpesaReceiptNumber,
          notes: `Subscription payment for ${subscription.plan} plan`,
        });

        return {
          success: true,
          subscriptionUpdated: true,
        };
      }
    }

    return {
      success: paymentStatus.resultCode === 0,
      subscriptionUpdated: false,
    };
  } catch (error: any) {
    console.error('Error processing subscription payment callback:', error);
    return {
      success: false,
      subscriptionUpdated: false,
      error: error.message || 'Failed to process payment callback',
    };
  }
};

/**
 * Get subscription payment history for a company
 */
export const getSubscriptionPaymentHistory = async (
  companyId: string
): Promise<Array<{
  id: string;
  amount: number;
  status: 'pending' | 'completed' | 'failed';
  checkoutRequestID: string;
  mpesaReceiptNumber?: string;
  createdAt: Timestamp;
}>> => {
  try {
    const { collection, query, where, orderBy, getDocs } = await import('firebase/firestore');
    const { db } = await import('@/lib/firebase/config');

    const paymentsRef = collection(db, 'subscriptionPayments');
    const q = query(
      paymentsRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as any;
  } catch (error) {
    console.error('Error getting subscription payment history:', error);
    return [];
  }
};

