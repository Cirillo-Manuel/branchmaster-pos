/**
 * eTIMS Sync Service
 * Handles automatic submission of transactions to eTIMS
 */

import { doc, getDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { SaleTransaction, Branch, Company, Customer } from '@/types';
import { getBranch } from './branches';
import { getCompany } from './companies';
import { getCustomer } from './customers';
import { 
  convertTransactionToETIMSInvoice, 
  submitInvoiceToETIMS, 
  retryETIMSSubmission 
} from './etims';
import { offlineSyncManager } from '@/lib/utils/offline-sync';
import logger from '@/lib/utils/logger';

/**
 * Submit transaction to eTIMS
 */
export const submitTransactionToETIMS = async (
  transactionId: string,
  userId?: string
): Promise<{ success: boolean; fiscalData?: any; error?: string }> => {
  try {
    // Get transaction
    const transactionDoc = await getDoc(doc(db, 'transactions', transactionId));
    if (!transactionDoc.exists()) {
      return { success: false, error: 'Transaction not found' };
    }

    const transaction = { id: transactionDoc.id, ...transactionDoc.data() } as SaleTransaction;

    // Check if already fiscalized
    if (transaction.isFiscalized) {
      return { 
        success: true, 
        fiscalData: {
          cuInvoiceNumber: transaction.cuInvoiceNumber,
          fiscalSignature: transaction.fiscalSignature,
          qrCode: transaction.qrCode,
        }
      };
    }

    // Get branch and company
    const [branch, company] = await Promise.all([
      getBranch(transaction.branchId),
      getCompany(transaction.companyId),
    ]);

    if (!branch || !company) {
      return { success: false, error: 'Branch or company not found' };
    }

    // Check if eTIMS is enabled - if not, gracefully return (don't throw error)
    // Sales can proceed without eTIMS - it's optional for compliance
    if (!company.settings.etimsEnabled) {
      return { success: false, error: 'eTIMS is not enabled at company level' };
    }

    if (!branch.settings.etims?.isActive) {
      return { success: false, error: 'eTIMS is not enabled for this branch' };
    }

    const etimsConfig = branch.settings.etims;
    if (!etimsConfig) {
      return { success: false, error: 'eTIMS configuration not found' };
    }

    // Convert transaction to eTIMS invoice
    // For credit notes, reference the original invoice's CU invoice number
    let originalInvoiceNumber: string | undefined = undefined;
    if (transaction.invoiceType === 'credit_note') {
      // Try to extract from notes first
      // Format for sales returns: "Original eTIMS Invoice: CU-12345"
      // Format for purchase returns: "Original Supplier eTIMS Invoice: CU-12345"
      const salesMatch = transaction.notes?.match(/Original eTIMS Invoice: ([A-Z0-9-]+)/);
      const purchaseMatch = transaction.notes?.match(/Original Supplier eTIMS Invoice: ([A-Z0-9-]+)/);
      
      if (salesMatch) {
        originalInvoiceNumber = salesMatch[1];
      } else if (purchaseMatch) {
        originalInvoiceNumber = purchaseMatch[1];
      } else {
        // If not in notes, we need to get it from the original transaction/return
        // This would require querying the salesReturns or purchaseReturns collection
        // For now, we'll log a warning
        logger.warn('Credit note transaction missing original invoice number reference');
      }
    }
    
    // Get customer data if transaction has a customer
    let customerName: string | undefined = undefined;
    let customerTaxId: string | undefined = undefined;
    
    if (transaction.customerId) {
      try {
        const customer = await getCustomer(transaction.customerId);
        if (customer) {
          customerName = customer.name;
          customerTaxId = customer.taxId; // KRA PIN
        }
      } catch (error) {
        // Log but don't fail - customer data is optional for eTIMS
        logger.warn('Error fetching customer data for eTIMS:', error);
      }
    }

    const invoice = convertTransactionToETIMSInvoice(
      transaction,
      company.name,
      branch.name,
      company.taxId,
      originalInvoiceNumber,
      customerName,
      customerTaxId
    );

    // Submit to eTIMS with retry
    const response = await retryETIMSSubmission(invoice, etimsConfig, 3);

    if (response.success && response.invoiceNumber && response.fiscalSignature) {
      // Update transaction with fiscal data
      await updateDoc(doc(db, 'transactions', transactionId), {
        cuInvoiceNumber: response.invoiceNumber,
        fiscalSignature: response.fiscalSignature,
        qrCode: response.qrCode || '',
        receiptNumber: response.invoiceNumber, // eTIMS receipt number
        etimsSynced: true,
        isFiscalized: true,
        fiscalizedAt: Timestamp.now(),
        etimsSubmittedAt: Timestamp.now(),
        etimsSubmittedBy: userId,
        etimsSyncAttempts: transaction.etimsSyncAttempts + 1,
        updatedAt: Timestamp.now(),
      });

      // Update branch sync status
      await updateDoc(doc(db, 'branches', branch.id), {
        'settings.etims.lastSyncAt': Timestamp.now(),
        'settings.etims.syncStatus': 'active',
        'settings.etims.errorMessage': null,
        updatedAt: Timestamp.now(),
      });

      return {
        success: true,
        fiscalData: {
          cuInvoiceNumber: response.invoiceNumber,
          fiscalSignature: response.fiscalSignature,
          qrCode: response.qrCode,
        },
      };
    } else {
      // Update transaction with error
      await updateDoc(doc(db, 'transactions', transactionId), {
        etimsSyncAttempts: transaction.etimsSyncAttempts + 1,
        updatedAt: Timestamp.now(),
      });

      // Update branch sync status
      await updateDoc(doc(db, 'branches', branch.id), {
        'settings.etims.syncStatus': 'error',
        'settings.etims.errorMessage': response.errorMessage || 'Unknown error',
        updatedAt: Timestamp.now(),
      });

      return {
        success: false,
        error: response.errorMessage || 'Failed to submit to eTIMS',
      };
    }
  } catch (error: any) {
    logger.error('Error submitting transaction to eTIMS:', error);
    return {
      success: false,
      error: error.message || 'Failed to submit to eTIMS',
    };
  }
};

/**
 * Process eTIMS queue (for offline transactions)
 */
export const processETIMSQueue = async (): Promise<void> => {
  try {
    // Get queued transactions from offline sync manager
    const queue = await offlineSyncManager.getPendingOperations();
    
    for (const operation of queue) {
      if (operation.type === 'create' && operation.data?.transactionId) {
        await submitTransactionToETIMS(operation.data.transactionId);
      }
    }
  } catch (error) {
    logger.error('Error processing eTIMS queue:', error);
  }
};

/**
 * Check if transaction can be edited (not fiscalized)
 */
export const canEditTransaction = (transaction: SaleTransaction): boolean => {
  return !transaction.isFiscalized;
};

/**
 * Check if transaction can be deleted (not fiscalized)
 */
export const canDeleteTransaction = (transaction: SaleTransaction): boolean => {
  return !transaction.isFiscalized;
};

