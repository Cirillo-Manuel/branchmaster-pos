/**
 * Promotional SMS Service
 * Handles creating and sending promotional SMS campaigns
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { PromotionalSMS } from '@/types';
import { getCompany } from './companies';
import { getCompanyUsers } from './users';
import { hasFeatureAccess } from './subscription';
import { sendSMS } from './sms';
import { getCustomer, getCustomers } from './customers';
import { SaleTransaction, TransactionStatus } from '@/types';
import { trackSMSUsage } from './sms-usage';
import { getSMSConfigForSending } from './sms-config';
import { getBranch } from './branches';

/**
 * Get customer purchase statistics
 */
const getCustomerStats = async (companyId: string, customerId: string): Promise<{
  totalPurchases: number;
  lastPurchaseDate: Timestamp | null;
}> => {
  try {
    const transactionsRef = collection(db, 'transactions');
    const q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('customerId', '==', customerId),
      where('status', '==', TransactionStatus.COMPLETED),
      orderBy('createdAt', 'desc')
    );
    
    const snapshot = await getDocs(q);
    const transactions = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    })) as SaleTransaction[];
    
    const totalPurchases = transactions.length;
    const lastPurchaseDate = transactions.length > 0 
      ? transactions[0].createdAt 
      : null;
    
    return { totalPurchases, lastPurchaseDate };
  } catch (error) {
    console.error('Error getting customer stats:', error);
    return { totalPurchases: 0, lastPurchaseDate: null };
  }
};

/**
 * Create a promotional SMS campaign
 */
export const createPromotionalSMS = async (
  companyId: string,
  smsData: Omit<PromotionalSMS, 'id' | 'createdAt' | 'updatedAt' | 'totalRecipients' | 'sentCount' | 'failedCount' | 'companyName' | 'branchName'>
): Promise<string> => {
  try {
    // Check SMS feature access
    const hasSMSAccess = await hasFeatureAccess(companyId, 'smsNotifications');
    if (!hasSMSAccess) {
      throw new Error('SMS notifications not available in subscription plan');
    }

    // Get company settings and name
    const company = await getCompany(companyId);
    if (!company || !company.settings.sms || !company.settings.sms.enabled) {
      throw new Error('SMS notifications not enabled');
    }

    // Get branch name if branchId is provided
    let branchName: string | undefined;
    if (smsData.branchId) {
      const branch = await getBranch(smsData.branchId);
      branchName = branch?.name;
    }

    // Calculate total recipients
    let totalRecipients = 0;
    if (smsData.recipientType === 'all') {
      const customers = await getCustomers(companyId);
      totalRecipients = customers.filter(c => c.phone).length;
    } else if (smsData.recipientType === 'selected' && smsData.recipientIds) {
      totalRecipients = smsData.recipientIds.length;
    } else if (smsData.recipientType === 'segment' && smsData.segment) {
      const customers = await getCustomers(companyId);
      // Filter by segment criteria - calculate stats for each customer
      const filtered = await Promise.all(
        customers.map(async (c) => {
          if (!c.phone) return null;
          
          // Get customer statistics
          const stats = await getCustomerStats(companyId, c.id);
          
          if (smsData.segment?.minPurchases && stats.totalPurchases < smsData.segment.minPurchases) {
            return null;
          }
          if (smsData.segment?.lastPurchaseDays) {
            const daysSinceLastPurchase = stats.lastPurchaseDate
              ? Math.floor((Date.now() - stats.lastPurchaseDate.toMillis()) / (1000 * 60 * 60 * 24))
              : Infinity;
            if (daysSinceLastPurchase > smsData.segment.lastPurchaseDays) {
              return null;
            }
          }
          // Add tag filtering if needed
          return c;
        })
      );
      totalRecipients = filtered.filter(c => c !== null).length;
    }

    const now = Timestamp.now();
    const smsRef = doc(collection(db, 'promotionalSMS'));
    
    // Remove undefined values to avoid Firestore errors
    const promotionalSMS: Omit<PromotionalSMS, 'id'> = {
      companyId: smsData.companyId,
      companyName: company.name, // Store company name
      ...(smsData.branchId && { branchId: smsData.branchId }),
      ...(branchName && { branchName }), // Store branch name if available
      title: smsData.title,
      message: smsData.message,
      type: smsData.type,
      status: smsData.status,
      recipientType: smsData.recipientType,
      ...(smsData.recipientIds && { recipientIds: smsData.recipientIds }),
      ...(smsData.segment && { segment: smsData.segment }),
      ...(smsData.scheduledAt && { scheduledAt: smsData.scheduledAt }),
      createdBy: smsData.createdBy || '',
      totalRecipients,
      sentCount: 0,
      failedCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(smsRef, promotionalSMS);
    return smsRef.id;
  } catch (error: any) {
    console.error('Error creating promotional SMS:', error);
    throw error;
  }
};

/**
 * Get all promotional SMS campaigns for a company
 */
export const getPromotionalSMS = async (
  companyId: string
): Promise<PromotionalSMS[]> => {
  try {
    const { withRetry } = await import('@/lib/utils/firestore-retry');
    
    return await withRetry(async () => {
      const smsRef = collection(db, 'promotionalSMS');
      const q = query(
        smsRef,
        where('companyId', '==', companyId),
        orderBy('createdAt', 'desc')
      );

      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      })) as PromotionalSMS[];
    }, {
      maxRetries: 3,
      initialDelay: 1000,
    });
  } catch (error: any) {
    console.error('Error getting promotional SMS:', error);
    // Return empty array on error to prevent UI breakage
    return [];
  }
};

/**
 * Get a single promotional SMS campaign
 */
export const getPromotionalSMSById = async (
  smsId: string
): Promise<PromotionalSMS | null> => {
  try {
    const smsDoc = await getDoc(doc(db, 'promotionalSMS', smsId));
    if (smsDoc.exists()) {
      return { id: smsDoc.id, ...smsDoc.data() } as PromotionalSMS;
    }
    return null;
  } catch (error) {
    console.error('Error getting promotional SMS:', error);
    return null;
  }
};

/**
 * Send promotional SMS campaign
 */
export const sendPromotionalSMS = async (
  smsId: string
): Promise<{ success: boolean; sent: number; failed: number; error?: string }> => {
  try {
    const sms = await getPromotionalSMSById(smsId);
    if (!sms) {
      return { success: false, sent: 0, failed: 0, error: 'Promotional SMS not found' };
    }

    if (sms.status === 'completed' || sms.status === 'cancelled') {
      return { success: false, sent: 0, failed: 0, error: 'Campaign already completed or cancelled' };
    }

    // Update status to sending
    await updateDoc(doc(db, 'promotionalSMS', smsId), {
      status: 'sending',
      updatedAt: Timestamp.now(),
    });

    // Get SMS configuration - ALWAYS uses platform ballistics credentials (all companies use the same credentials)
    // Phone numbers and message are automatically filled from the campaign data
    const smsConfigResult = await getSMSConfigForSending(sms.companyId);
    if (!smsConfigResult.canSend || !smsConfigResult.config) {
      throw new Error(smsConfigResult.error || 'SMS service not available');
    }

    // Get recipients (phone numbers are automatically formatted to international format in backend)
    let recipients: Array<{ id: string; phone: string }> = [];
    
    if (sms.recipientType === 'all') {
      const customers = await getCustomers(sms.companyId);
      recipients = customers
        .filter(c => c.phone)
        .map(c => ({ id: c.id, phone: c.phone! }));
    } else if (sms.recipientType === 'selected' && sms.recipientIds) {
      for (const customerId of sms.recipientIds) {
        const customer = await getCustomer(customerId);
        if (customer && customer.phone) {
          recipients.push({ id: customer.id, phone: customer.phone });
        }
      }
    } else if (sms.recipientType === 'segment' && sms.segment) {
      const customers = await getCustomers(sms.companyId);
      // Filter by segment criteria - calculate stats for each customer
      const filtered = (await Promise.all(
        customers.map(async (c) => {
          if (!c.phone) return null;
          
          // Get customer statistics
          const stats = await getCustomerStats(sms.companyId, c.id);
          
          if (sms.segment?.minPurchases && stats.totalPurchases < sms.segment.minPurchases) {
            return null;
          }
          if (sms.segment?.lastPurchaseDays) {
            const daysSinceLastPurchase = stats.lastPurchaseDate
              ? Math.floor((Date.now() - stats.lastPurchaseDate.toMillis()) / (1000 * 60 * 60 * 24))
              : Infinity;
            if (daysSinceLastPurchase > sms.segment.lastPurchaseDays) {
              return null;
            }
          }
          return c;
        })
      )).filter((c): c is NonNullable<typeof c> => c !== null);
      recipients = filtered.map(c => ({ id: c.id, phone: c.phone! }));
    }

    // Send SMS to all recipients
    let sentCount = 0;
    let failedCount = 0;

    // Send in batches to avoid overwhelming the API
    const batchSize = 10;
    for (let i = 0; i < recipients.length; i += batchSize) {
      const batch = recipients.slice(i, i + batchSize);
      
      await Promise.all(
        batch.map(async (recipient) => {
          try {
            console.log(`[Promotional SMS] Sending to ${recipient.phone}...`);
            const result = await sendSMS(smsConfigResult.config!, {
              to: recipient.phone,
              message: sms.message,
            });

            console.log(`[Promotional SMS] Result for ${recipient.phone}:`, {
              success: result.success,
              errorCode: result.errorCode,
              errorMessage: result.errorMessage,
              messageId: result.messageId,
            });

            if (result.success) {
              sentCount++;
              // Track SMS usage (only count successful sends)
              await trackSMSUsage(sms.companyId, 1);
            } else {
              failedCount++;
              console.error(`[Promotional SMS] Failed to send to ${recipient.phone}:`, {
                errorCode: result.errorCode,
                errorMessage: result.errorMessage,
              });
            }
          } catch (error: any) {
            failedCount++;
            console.error(`[Promotional SMS] Exception sending to ${recipient.phone}:`, {
              error: error.message,
              stack: error.stack,
              name: error.name,
            });
          }
        })
      );

      // Small delay between batches to avoid rate limiting
      if (i + batchSize < recipients.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // Update campaign status
    await updateDoc(doc(db, 'promotionalSMS', smsId), {
      status: 'completed',
      sentCount,
      failedCount,
      sentAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    return { success: true, sent: sentCount, failed: failedCount };
  } catch (error: any) {
    console.error('Error sending promotional SMS:', error);
    
    // Update campaign status to error
    try {
      await updateDoc(doc(db, 'promotionalSMS', smsId), {
        status: 'draft',
        updatedAt: Timestamp.now(),
      });
    } catch (updateError) {
      console.error('Error updating campaign status:', updateError);
    }

    return { success: false, sent: 0, failed: 0, error: error.message || 'Failed to send promotional SMS' };
  }
};

/**
 * Cancel a promotional SMS campaign
 */
export const cancelPromotionalSMS = async (smsId: string): Promise<void> => {
  try {
    await updateDoc(doc(db, 'promotionalSMS', smsId), {
      status: 'cancelled',
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error cancelling promotional SMS:', error);
    throw error;
  }
};

/**
 * Helper function to remove undefined values from an object
 */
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

/**
 * Update promotional SMS campaign
 */
export const updatePromotionalSMS = async (
  smsId: string,
  updates: Partial<Omit<PromotionalSMS, 'id' | 'createdAt' | 'createdBy' | 'sentCount' | 'failedCount'>>
): Promise<void> => {
  try {
    // Remove undefined values before saving
    const cleanedUpdates = removeUndefined(updates);
    
    await updateDoc(doc(db, 'promotionalSMS', smsId), {
      ...cleanedUpdates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating promotional SMS:', error);
    throw error;
  }
};

