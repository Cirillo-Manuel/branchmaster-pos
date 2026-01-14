import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
  increment,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  SaleTransaction,
  SaleItem,
  PaymentDetails,
  PaymentMethod,
  TransactionStatus,
  TaxType,
} from '@/types';
import { KENYA_VAT_RATE } from '@/lib/utils/constants';
import { offlineSyncManager } from '@/lib/utils/offline-sync';
import { getBranch } from './branches';
import logger from '@/lib/utils/logger';

// Calculate tax amount
export const calculateTax = (
  amount: number,
  taxType: TaxType,
  pricingType: 'tax_inclusive' | 'tax_exclusive'
): number => {
  let taxRate = 0;
  
  switch (taxType) {
    case TaxType.VAT_16:
      taxRate = KENYA_VAT_RATE;
      break;
    case TaxType.ZERO_RATED:
    case TaxType.EXEMPT:
      taxRate = 0;
      break;
  }

  if (pricingType === 'tax_inclusive') {
    // Tax is already included in the price
    return (amount * taxRate) / (1 + taxRate);
  } else {
    // Tax is added to the price
    return amount * taxRate;
  }
};

// Calculate transaction totals
export const calculateTransactionTotals = (
  items: SaleItem[]
): {
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
} => {
  let subtotal = 0;
  let taxAmount = 0;
  let discountAmount = 0;

  items.forEach((item) => {
    const itemSubtotal = item.quantity * item.unitPrice;
    subtotal += itemSubtotal;
    taxAmount += item.taxAmount;
    discountAmount += item.discountAmount;
  });

  const total = subtotal + taxAmount - discountAmount;

  return { subtotal, taxAmount, discountAmount, total };
};

// Generate transaction number
const generateTransactionNumber = async (
  companyId: string,
  branchId: string
): Promise<string> => {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
  const counterRef = doc(db, 'counters', `${companyId}_${branchId}_${dateStr}`);

  try {
    return await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);
      
      if (!counterDoc.exists()) {
        transaction.set(counterRef, { count: 1 });
        return `${dateStr}-0001`;
      }

      const currentCount = counterDoc.data().count;
      const newCount = currentCount + 1;
      transaction.update(counterRef, { count: increment(1) });

      return `${dateStr}-${String(newCount).padStart(4, '0')}`;
    });
  } catch (error) {
    console.error('Error generating transaction number:', error);
    // Fallback to timestamp-based number
    return `TXN-${Date.now()}`;
  }
};

// Create a sale transaction
export const createSaleTransaction = async (
  transactionData: Omit<SaleTransaction, 'id' | 'transactionNumber' | 'createdAt' | 'updatedAt' | 'etimsSynced' | 'etimsSyncAttempts' | 'isFiscalized'>,
  options?: { sendSMS?: boolean } // Optional: allow user to control SMS sending
): Promise<string> => {
  const transactionNumber = await generateTransactionNumber(
    transactionData.companyId,
    transactionData.branchId
  );

  // Calculate total profit from items (sum of item profits)
  // If items have OOS flag, profit will be recalculated when purchase is entered
  // Note: OOS flags are set in the transaction function after checking inventory
  // We'll calculate hasOOSItems after inventory check

  // Filter out undefined values (Firestore doesn't allow undefined)
  const cleanTransactionData: any = {
    companyId: transactionData.companyId,
    branchId: transactionData.branchId,
    items: transactionData.items,
    subtotal: transactionData.subtotal,
    taxAmount: transactionData.taxAmount,
    discountAmount: transactionData.discountAmount,
    total: transactionData.total,
    paymentMethod: transactionData.paymentMethod,
    paymentDetails: transactionData.paymentDetails,
    invoiceType: transactionData.invoiceType || 'sale',
    transactionNumber,
    status: TransactionStatus.COMPLETED,
    etimsSynced: false,
    etimsSyncAttempts: 0,
    isFiscalized: false,
    profitLocked: false, // Will be set in transaction function after checking inventory
    totalProfit: 0, // Will be calculated in transaction function after checking inventory
    profitLockedAt: undefined, // Will be set in transaction function
    profitLockedBy: undefined, // Will be set in transaction function
    hasOOSItems: false, // Will be set in transaction function after checking inventory
    cashierId: transactionData.cashierId,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };

  // Only include optional fields if they have values
  if (transactionData.customerId) {
    cleanTransactionData.customerId = transactionData.customerId;
  }
  if (transactionData.notes) {
    cleanTransactionData.notes = transactionData.notes;
  }

  const transaction: Omit<SaleTransaction, 'id'> = cleanTransactionData;

  try {
    // Use transaction for atomicity
    const transactionId = await runTransaction(db, async (tx) => {
      // STEP 1: Read all inventory documents FIRST (all reads must happen before writes)
      const inventoryRefs: Array<{ ref: any; item: any; doc: any }> = [];
      
      for (const item of transaction.items) {
        const inventoryRef = doc(
          db,
          'inventory',
          `${transactionData.companyId}_${transactionData.branchId}_${item.productId}`
        );
        const inventoryDoc = await tx.get(inventoryRef);
        inventoryRefs.push({ ref: inventoryRef, item, doc: inventoryDoc });
      }

      // STEP 2: Check branch setting for negative stock sales
      const branch = await getBranch(transactionData.branchId);
      const allowNegativeStock = branch?.settings?.allowNegativeStock ?? false;

      // STEP 3: Check inventory and mark OOS items
      // If inventory is 0 or negative, mark item with OOS flag (unless negative stock is allowed)
      // Cost price will be set to 0 and updated when purchase is entered
      // Note: Items may already have OOS flag from frontend, but we verify here
      let hasOOSItems = false;
      for (const { ref, item, doc: inventoryDoc } of inventoryRefs) {
        if (inventoryDoc.exists()) {
          const currentQuantity = inventoryDoc.data().quantity;
          const willGoNegative = currentQuantity < item.quantity;
          
          // If negative stock is not allowed and sale would make inventory negative, mark as OOS
          if (!allowNegativeStock && willGoNegative) {
            // Mark item as OOS (Out of Stock) if not already marked
            if (!item.oos) {
              item.oos = true;
              item.costPrice = 0; // Set to 0 until purchase is entered
              item.profit = (item.unitPrice - 0) * item.quantity - (item.discountAmount || 0); // Temporary profit
            }
            hasOOSItems = true;
            console.warn(
              `Sale made with insufficient inventory for product ${item.productId}. ` +
              `Available: ${currentQuantity}, Required: ${item.quantity}. ` +
              `Cost price marked as OOS and will be updated when purchase is entered.`
            );
          } else if (allowNegativeStock && willGoNegative) {
            // Negative stock is allowed - just log a warning
            console.warn(
              `Sale will result in negative inventory for product ${item.productId}. ` +
              `Current: ${currentQuantity}, After sale: ${currentQuantity - item.quantity}. ` +
              `Negative stock sales are enabled for this branch.`
            );
          }
        } else {
          // No inventory record exists
          if (!allowNegativeStock) {
            // Mark as OOS if negative stock is not allowed
            if (!item.oos) {
              item.oos = true;
              item.costPrice = 0;
              item.profit = (item.unitPrice - 0) * item.quantity - (item.discountAmount || 0);
            }
            hasOOSItems = true;
          } else {
            // Negative stock allowed - just log
            console.warn(
              `Sale for product ${item.productId} with no inventory record. ` +
              `Negative stock sales are enabled for this branch.`
            );
          }
        }
      }

      // Calculate total profit from updated items
      const totalProfit = transaction.items.reduce((sum, item) => {
        return sum + (item.profit || 0);
      }, 0);

      // STEP 3: Update transaction with OOS flags and profit info
      transaction.profitLocked = !hasOOSItems;
      transaction.totalProfit = totalProfit;
      transaction.profitLockedAt = hasOOSItems ? undefined : Timestamp.now();
      transaction.profitLockedBy = hasOOSItems ? undefined : transactionData.cashierId;
      transaction.hasOOSItems = hasOOSItems;

      // STEP 4: Now do all writes (transaction document and inventory updates)
      const transactionRef = doc(collection(db, 'transactions'));
      tx.set(transactionRef, transaction);

      // Update inventory for each item
      // Note: We allow inventory to go negative (for backorders/sales before purchases)
      // The profit is already locked using the product's costPrice at time of sale
      for (const { ref, item, doc: inventoryDoc } of inventoryRefs) {
        if (inventoryDoc.exists()) {
          tx.update(ref, {
            quantity: increment(-item.quantity), // This can result in negative inventory, which is allowed
            lastUpdated: Timestamp.now(),
          });
        } else {
          // Create inventory entry if it doesn't exist (will start negative)
          tx.set(ref, {
            companyId: transactionData.companyId,
            branchId: transactionData.branchId,
            productId: item.productId,
            quantity: -item.quantity, // Negative quantity for sale before purchase
            reservedQuantity: 0,
            reorderLevel: 10,
            reorderQuantity: 20,
            lastUpdated: Timestamp.now(),
          });
        }
      }

      return transactionRef.id;
    });

    // Submit to eTIMS if online (non-blocking - sales proceed even if eTIMS fails)
    // eTIMS submission is completely optional and will not hinder sales
    if (navigator.onLine) {
      // Submit asynchronously without blocking transaction creation
      // Use setTimeout to ensure transaction is saved first
      setTimeout(async () => {
        try {
          // Import eTIMS sync service
          const { submitTransactionToETIMS } = await import('./etims-sync');
          // Submit to eTIMS (will gracefully fail if not configured)
          const result = await submitTransactionToETIMS(transactionId, transactionData.cashierId);
          if (!result.success) {
            // Log but don't throw - eTIMS is optional
            logger.warn('eTIMS submission skipped or failed (non-critical):', result.error);
          }
        } catch (error) {
          // Silently handle eTIMS errors - sales should never be blocked by eTIMS
          logger.error('eTIMS submission error (non-critical):', error);
        }
      }, 100);

      // Send SMS notification if enabled (non-blocking)
      setTimeout(async () => {
        try {
          const { sendSaleCompletedSMS } = await import('./sms-notifications');
          // Get the full transaction document to send SMS
          const transactionDoc = await getDoc(doc(db, 'transactions', transactionId));
          if (transactionDoc.exists()) {
            const fullTransaction = { id: transactionDoc.id, ...transactionDoc.data() } as SaleTransaction;
            await sendSaleCompletedSMS(transactionData.companyId, fullTransaction);
          }
        } catch (error) {
          // Silently handle SMS errors - sales should never be blocked by SMS
          console.error('SMS notification error (non-critical):', error);
        }
      }, 200);
    }

    return transactionId;
  } catch (error: any) {
    console.error('Error creating sale transaction:', error);
    throw error;
  }
};

// Helper function for backward compatibility
export const createTransaction = async (
  transactionData: Omit<SaleTransaction, 'id' | 'transactionNumber' | 'createdAt' | 'updatedAt' | 'etimsSynced' | 'etimsSyncAttempts' | 'isFiscalized'>
): Promise<string> => {
  return createSaleTransaction(transactionData);
};

// Get transaction by ID
export const getTransaction = async (transactionId: string): Promise<SaleTransaction | null> => {
  try {
    const transactionDoc = await getDoc(doc(db, 'transactions', transactionId));
    if (transactionDoc.exists()) {
      return { id: transactionDoc.id, ...transactionDoc.data() } as SaleTransaction;
    }
    return null;
  } catch (error) {
    console.error('Error getting transaction:', error);
    return null;
  }
};

// Get transactions for a branch
export const getBranchTransactions = async (
  companyId: string,
  branchId?: string,
  startDate?: Date,
  endDate?: Date,
  limitCount: number = 50
): Promise<SaleTransaction[]> => {
  try {
    const transactionsRef = collection(db, 'transactions');
    let q;

    // Build query based on filters
    if (branchId) {
      // Branch-specific query
      if (startDate && endDate) {
        q = query(
          transactionsRef,
          where('companyId', '==', companyId),
          where('branchId', '==', branchId),
          where('createdAt', '>=', Timestamp.fromDate(startDate)),
          where('createdAt', '<=', Timestamp.fromDate(endDate)),
          orderBy('createdAt', 'desc'),
          limit(limitCount)
        );
      } else {
        q = query(
          transactionsRef,
          where('companyId', '==', companyId),
          where('branchId', '==', branchId),
          orderBy('createdAt', 'desc'),
          limit(limitCount)
        );
      }
    } else {
      // Company-wide query (all branches)
      if (startDate && endDate) {
        q = query(
          transactionsRef,
          where('companyId', '==', companyId),
          where('createdAt', '>=', Timestamp.fromDate(startDate)),
          where('createdAt', '<=', Timestamp.fromDate(endDate)),
          orderBy('createdAt', 'desc'),
          limit(limitCount)
        );
      } else {
        q = query(
          transactionsRef,
          where('companyId', '==', companyId),
          orderBy('createdAt', 'desc'),
          limit(limitCount)
        );
      }
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SaleTransaction[];
  } catch (error) {
    console.error('Error getting branch transactions:', error);
    return [];
  }
};

// Void a transaction (requires manager approval, only before fiscalization)
export const voidTransaction = async (
  transactionId: string,
  reason: string,
  userId: string
): Promise<void> => {
  const transactionRef = doc(db, 'transactions', transactionId);
  const transactionDoc = await getDoc(transactionRef);

  if (!transactionDoc.exists()) {
    throw new Error('Transaction not found');
  }

  const transaction = transactionDoc.data() as SaleTransaction;

  if (transaction.status !== TransactionStatus.COMPLETED) {
    throw new Error('Can only void completed transactions');
  }

  // Check if transaction is fiscalized (locked) - cannot void fiscalized transactions
  if (transaction.isFiscalized) {
    throw new Error('Cannot void fiscalized transaction. Use refund/credit note instead.');
  }

  // Check if profit is locked - cannot void transactions with locked profit
  // Note: Transactions with OOS items have profitLocked = false until purchase updates cost
  // But we should still allow voiding if not fiscalized (OOS items will be resolved later)
  // However, if profit is locked (no OOS items), we prevent voiding to maintain integrity
  if (transaction.profitLocked && !transaction.hasOOSItems) {
    throw new Error('Cannot void transaction with locked profit. Profit has been calculated and locked. Use refund/credit note instead.');
  }

  // Reverse inventory
  await runTransaction(db, async (tx) => {
    // STEP 1: Read all inventory documents FIRST (all reads must happen before writes)
    const inventoryRefs: Array<{ ref: any; item: any }> = [];
    
    for (const item of transaction.items) {
      const inventoryRef = doc(
        db,
        'inventory',
        `${transaction.companyId}_${transaction.branchId}_${item.productId}`
      );
      // Read inventory to ensure it exists (optional check)
      await tx.get(inventoryRef);
      inventoryRefs.push({ ref: inventoryRef, item });
    }

    // STEP 2: Now do all writes (inventory updates and transaction status update)
    for (const { ref, item } of inventoryRefs) {
      tx.update(ref, {
        quantity: increment(item.quantity),
        lastUpdated: Timestamp.now(),
      });
    }

    // Update transaction status
    tx.update(transactionRef, {
      status: TransactionStatus.VOIDED,
      voidReason: reason,
      voidedBy: userId,
      voidedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
  });
};

// Process refund (partial or full)
export const processRefund = async (
  transactionId: string,
  itemsToRefund: Array<{ itemIndex: number; quantity: number }>,
  refundAmount: number,
  userId: string
): Promise<string> => {
  const originalTransaction = await getTransaction(transactionId);
  
  if (!originalTransaction) {
    throw new Error('Transaction not found');
  }

  // Create refund transaction
  const refundTransaction: Omit<SaleTransaction, 'id' | 'createdAt' | 'updatedAt'> = {
    ...originalTransaction,
    transactionNumber: `REF-${originalTransaction.transactionNumber}`,
    total: -refundAmount,
    subtotal: -refundAmount,
    paymentMethod: originalTransaction.paymentMethod,
    status: TransactionStatus.REFUNDED,
    etimsSynced: false,
    etimsSyncAttempts: 0,
    notes: `Refund for transaction ${originalTransaction.transactionNumber}`,
  };

  const refundId = await createSaleTransaction(refundTransaction);

  // Update original transaction
  const originalRef = doc(db, 'transactions', transactionId);
  const isPartialRefund = refundAmount < originalTransaction.total;
  
  await updateDoc(originalRef, {
    status: isPartialRefund ? TransactionStatus.PARTIALLY_REFUNDED : TransactionStatus.REFUNDED,
    refundedAmount: refundAmount,
    refundedBy: userId,
    refundedAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  return refundId;
};

