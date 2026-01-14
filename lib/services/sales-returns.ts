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
  limit,
  Timestamp,
  runTransaction,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { SalesReturn, SaleTransaction, TransactionStatus, PaymentMethod, Customer } from '@/types';
import { getCustomer } from './customers';
import { getBranch } from './branches';
import { getTransaction } from './pos';
import { updateInventoryQuantity } from './inventory';

export interface SalesReturnListItem {
  id: string;
  returnNumber: string;
  date: Date;
  originalInvoiceNo: string;
  customerName: string;
  branchName: string;
  total: number;
  status: 'pending' | 'completed' | 'cancelled';
}

// Get sales returns with customer and branch names
export const getSalesReturns = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<SalesReturnListItem[]> => {
  try {
    const returnsRef = collection(db, 'salesReturns');
    let q = query(
      returnsRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        returnsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    const returns: SalesReturnListItem[] = [];

    // Cache for branches, customers, and transactions
    const branchCache = new Map<string, string>();
    const customerCache = new Map<string, string>();
    const transactionCache = new Map<string, string>();

    for (const docSnapshot of snapshot.docs) {
      const returnDoc = { id: docSnapshot.id, ...docSnapshot.data() } as SalesReturn;
      
      // Get branch name
      let branchName = 'Unknown Branch';
      if (returnDoc.branchId) {
        if (branchCache.has(returnDoc.branchId)) {
          branchName = branchCache.get(returnDoc.branchId)!;
        } else {
          const branch = await getBranch(returnDoc.branchId);
          if (branch) {
            branchName = branch.name;
            branchCache.set(returnDoc.branchId, branchName);
          }
        }
      }

      // Get customer name
      let customerName = 'Walk-in Customer';
      if (returnDoc.customerId) {
        if (customerCache.has(returnDoc.customerId)) {
          customerName = customerCache.get(returnDoc.customerId)!;
        } else {
          const customer = await getCustomer(returnDoc.customerId);
          if (customer) {
            customerName = customer.name;
            customerCache.set(returnDoc.customerId, customerName);
          }
        }
      }

      // Get original transaction number
      let originalInvoiceNo = returnDoc.originalTransactionNumber;
      if (!originalInvoiceNo && returnDoc.originalTransactionId) {
        if (transactionCache.has(returnDoc.originalTransactionId)) {
          originalInvoiceNo = transactionCache.get(returnDoc.originalTransactionId)!;
        } else {
          const transaction = await getTransaction(returnDoc.originalTransactionId);
          if (transaction) {
            originalInvoiceNo = transaction.transactionNumber;
            transactionCache.set(returnDoc.originalTransactionId, originalInvoiceNo);
          }
        }
      }

      returns.push({
        id: returnDoc.id,
        returnNumber: returnDoc.returnNumber,
        date: returnDoc.createdAt.toDate(),
        originalInvoiceNo: originalInvoiceNo || 'N/A',
        customerName,
        branchName,
        total: returnDoc.total,
        status: returnDoc.status,
      });
    }

    return returns;
  } catch (error) {
    console.error('Error getting sales returns:', error);
    return [];
  }
};

// Create sales return with full logic
export const createSalesReturn = async (
  returnData: Omit<SalesReturn, 'id' | 'returnNumber' | 'createdAt' | 'updatedAt' | 'status' | 'etimsSynced' | 'etimsSyncAttempts' | 'isFiscalized'>
): Promise<string> => {
  try {
    // Get original transaction
    const originalTransaction = await getTransaction(returnData.originalTransactionId);
    if (!originalTransaction) {
      throw new Error('Original transaction not found');
    }

    // Validate transaction status - cannot return voided transactions
    if (originalTransaction.status === TransactionStatus.VOIDED) {
      throw new Error('Cannot return a voided transaction');
    }

    // Check if original transaction is fiscalized
    // If fiscalized, we need to create a credit note transaction for eTIMS compliance
    const isOriginalFiscalized = originalTransaction.isFiscalized || false;

    // Validate return items
    for (const returnItem of returnData.items) {
      const originalItem = originalTransaction.items[returnItem.originalItemIndex];
      if (!originalItem) {
        throw new Error(`Invalid item index: ${returnItem.originalItemIndex}`);
      }
      if (returnItem.quantity > originalItem.quantity) {
        throw new Error(`Return quantity cannot exceed original quantity for ${returnItem.productName}`);
      }
    }

    // Generate return number
    const returnNumber = `RET-${Date.now()}`;

    // Create return document
    const returnDoc: Omit<SalesReturn, 'id'> = {
      ...returnData,
      returnNumber,
      originalTransactionNumber: originalTransaction.transactionNumber,
      status: 'pending',
      // eTIMS fields - will be populated if original transaction is fiscalized
      etimsSynced: false,
      etimsSyncAttempts: 0,
      isFiscalized: false,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Use transaction to ensure atomicity
    const returnId = await runTransaction(db, async (tx) => {
      // Create return document
      const returnRef = doc(collection(db, 'salesReturns'));
      tx.set(returnRef, returnDoc);

      // Update inventory - add returned items back
      const batch = writeBatch(db);
      
      for (const returnItem of returnData.items) {
        const inventoryId = `${returnData.companyId}_${returnData.branchId}_${returnItem.productId}`;
        const inventoryRef = doc(db, 'inventory', inventoryId);
        const inventoryDoc = await tx.get(inventoryRef);

        if (inventoryDoc.exists()) {
          batch.update(inventoryRef, {
            quantity: increment(returnItem.quantity),
            lastUpdated: Timestamp.now(),
          });
        } else {
          // Create inventory entry if it doesn't exist
          batch.set(inventoryRef, {
            companyId: returnData.companyId,
            branchId: returnData.branchId,
            productId: returnItem.productId,
            quantity: returnItem.quantity,
            lastUpdated: Timestamp.now(),
          });
        }
      }

      // Update customer balance if credit sale (check if customer exists and has balance)
      if (returnData.customerId) {
        const customerRef = doc(db, 'customers', returnData.customerId);
        const customerDoc = await tx.get(customerRef);
        
        if (customerDoc.exists()) {
          const customer = customerDoc.data() as Customer;
          // If customer has a balance, it's likely a credit sale
          // Reduce the balance by the return amount
          const currentBalance = customer.currentBalance || 0;
          if (currentBalance > 0) {
            const newBalance = Math.max(0, currentBalance - returnData.total);
            batch.update(customerRef, {
              currentBalance: newBalance,
              updatedAt: Timestamp.now(),
            });
          }
        }
      }

      // Update original transaction status
      const originalTransactionRef = doc(db, 'transactions', returnData.originalTransactionId);
      const originalTransactionDoc = await tx.get(originalTransactionRef);
      
      if (originalTransactionDoc.exists()) {
        const originalData = originalTransactionDoc.data() as SaleTransaction;
        const totalReturned = returnData.items.reduce((sum, item) => sum + item.total, 0);
        const isFullReturn = totalReturned >= originalData.total;
        
        // Check if already partially refunded
        const existingRefundedAmount = originalData.refundedAmount || 0;
        const newRefundedAmount = existingRefundedAmount + totalReturned;
        
        let newStatus = originalData.status;
        if (isFullReturn || newRefundedAmount >= originalData.total) {
          newStatus = TransactionStatus.REFUNDED;
        } else if (newRefundedAmount > 0) {
          newStatus = TransactionStatus.PARTIALLY_REFUNDED;
        }

        batch.update(originalTransactionRef, {
          status: newStatus,
          refundedAmount: newRefundedAmount,
          updatedAt: Timestamp.now(),
        });
      }

      await batch.commit();
      return returnRef.id;
    });

    // Update return status to completed
    await updateDoc(doc(db, 'salesReturns', returnId), {
      status: 'completed',
      updatedAt: Timestamp.now(),
    });

    // Calculate if this is a partial or full return
    const totalReturned = returnData.items.reduce((sum, item) => sum + item.total, 0);
    const existingRefundedAmount = originalTransaction.refundedAmount || 0;
    const newRefundedAmount = existingRefundedAmount + totalReturned;
    const isFullReturn = newRefundedAmount >= originalTransaction.total;
    const isPartialReturn = !isFullReturn && totalReturned > 0;

    // If original transaction is fiscalized, create credit note transaction for eTIMS
    // Both partial and full returns need credit notes for eTIMS compliance
    if (isOriginalFiscalized) {
      try {
        // Create credit note transaction for eTIMS compliance
        // Note: Both partial and full returns create credit notes
        // - Partial return: Creates partial credit note referencing original invoice
        // - Full return: Creates full credit note that cancels original invoice
        const { createSaleTransaction } = await import('./pos');
        const creditNoteItems = returnData.items.map((returnItem) => {
          const originalItem = originalTransaction.items[returnItem.originalItemIndex];
          return {
            productId: returnItem.productId,
            productName: returnItem.productName,
            sku: originalItem.sku,
            quantity: returnItem.quantity,
            unitPrice: returnItem.unitPrice,
            costPrice: originalItem.costPrice || 0, // Use original cost price
            oos: false, // Returns don't have OOS items
            taxRate: returnItem.taxRate,
            taxAmount: returnItem.taxAmount,
            discountAmount: returnItem.discountAmount,
            total: returnItem.total,
            profit: originalItem.profit 
              ? (originalItem.profit / originalItem.quantity) * returnItem.quantity 
              : 0, // Proportional profit adjustment
          };
        });

        // Calculate profit adjustment (negative for return)
        const profitAdjustment = creditNoteItems.reduce((sum, item) => sum + (item.profit || 0), 0);

        // Note: profitLocked and other fields will be set by createSaleTransaction
        // We only need to provide the required fields
        const creditNoteTransaction: Omit<SaleTransaction, 'id' | 'transactionNumber' | 'createdAt' | 'updatedAt' | 'etimsSynced' | 'etimsSyncAttempts' | 'isFiscalized'> = {
          companyId: returnData.companyId,
          branchId: returnData.branchId,
          customerId: returnData.customerId,
          items: creditNoteItems,
          subtotal: returnData.subtotal,
          taxAmount: returnData.taxAmount,
          discountAmount: returnData.discountAmount,
          total: returnData.total,
          paymentMethod: returnData.refundMethod,
          paymentDetails: returnData.refundDetails,
          invoiceType: 'credit_note' as const, // Credit note for eTIMS
          status: TransactionStatus.COMPLETED,
          cashierId: returnData.createdBy,
          notes: `${isFullReturn ? 'Full' : 'Partial'} return for transaction ${originalTransaction.transactionNumber}${originalTransaction.cuInvoiceNumber ? ` (Original eTIMS Invoice: ${originalTransaction.cuInvoiceNumber})` : ''}. Reason: ${returnData.reason}`,
          // These will be set by createSaleTransaction, but TypeScript requires them
          profitLocked: false,
          totalProfit: 0,
          hasOOSItems: false,
        };

        const creditNoteTransactionId = await createSaleTransaction(creditNoteTransaction);

        // Update return with credit note transaction ID
        // Also update the credit note transaction with reference to original invoice
        await updateDoc(doc(db, 'salesReturns', returnId), {
          creditNoteTransactionId,
          updatedAt: Timestamp.now(),
        });

        // Update credit note transaction notes to include original invoice reference
        if (originalTransaction.cuInvoiceNumber) {
          await updateDoc(doc(db, 'transactions', creditNoteTransactionId), {
            notes: `${isFullReturn ? 'Full' : 'Partial'} return for transaction ${originalTransaction.transactionNumber} (Original eTIMS Invoice: ${originalTransaction.cuInvoiceNumber}). Reason: ${returnData.reason}`,
            updatedAt: Timestamp.now(),
          });
        }

        // Submit credit note to eTIMS (non-blocking)
        setTimeout(async () => {
          try {
            const { submitTransactionToETIMS } = await import('./etims-sync');
            const result = await submitTransactionToETIMS(creditNoteTransactionId, returnData.createdBy);
            if (result.success && result.fiscalData) {
              // Update return with eTIMS fiscal data
              await updateDoc(doc(db, 'salesReturns', returnId), {
                etimsSynced: true,
                isFiscalized: true,
                cuInvoiceNumber: result.fiscalData.cuInvoiceNumber,
                fiscalSignature: result.fiscalData.fiscalSignature,
                qrCode: result.fiscalData.qrCode,
                etimsSubmittedAt: Timestamp.now(),
                etimsSubmittedBy: returnData.createdBy,
                fiscalizedAt: Timestamp.now(),
                updatedAt: Timestamp.now(),
              });
            }
          } catch (error) {
            // Log but don't fail - eTIMS submission is optional
            console.error('Error submitting credit note to eTIMS:', error);
          }
        }, 100);

        // Adjust profit on original transaction
        // Reduce profit by the returned items' profit
        if (originalTransaction.totalProfit !== undefined && profitAdjustment > 0) {
          const newTotalProfit = Math.max(0, originalTransaction.totalProfit - profitAdjustment);
          await updateDoc(doc(db, 'transactions', returnData.originalTransactionId), {
            totalProfit: newTotalProfit,
            updatedAt: Timestamp.now(),
          });
        }
      } catch (error) {
        // Log but don't fail the return - eTIMS is optional
        console.error('Error creating credit note for eTIMS:', error);
      }
    }

    return returnId;
  } catch (error) {
    console.error('Error creating sales return:', error);
    throw error;
  }
};

// Get sales return by ID
export const getSalesReturn = async (returnId: string): Promise<SalesReturn | null> => {
  try {
    const returnDoc = await getDoc(doc(db, 'salesReturns', returnId));
    if (returnDoc.exists()) {
      return { id: returnDoc.id, ...returnDoc.data() } as SalesReturn;
    }
    return null;
  } catch (error) {
    console.error('Error getting sales return:', error);
    return null;
  }
};

// Get transactions available for return (completed sales that haven't been fully returned)
export const getTransactionsForReturn = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 50
): Promise<SaleTransaction[]> => {
  try {
    const transactionsRef = collection(db, 'transactions');
    let q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('status', 'in', [TransactionStatus.COMPLETED, TransactionStatus.PARTIALLY_REFUNDED]),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        transactionsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        where('status', 'in', [TransactionStatus.COMPLETED, TransactionStatus.PARTIALLY_REFUNDED]),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SaleTransaction[];
  } catch (error) {
    console.error('Error getting transactions for return:', error);
    return [];
  }
};

