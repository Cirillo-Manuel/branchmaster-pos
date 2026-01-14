import {
  collection,
  doc,
  getDocs,
  updateDoc,
  query,
  where,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { SaleTransaction, SaleItem } from '@/types';

/**
 * Update OOS (Out of Stock) transactions with cost price from purchase
 * This maintains integrity by updating cost price and recalculating profit
 * for transactions that were made with 0 or negative inventory
 * 
 * Note: This function can update fiscalized transactions because:
 * - Cost price updates don't affect fiscal data (receipt number, signature, QR code)
 * - eTIMS only cares about sale amounts, not cost prices
 * - Profit recalculation is internal and doesn't change what was reported to KRA
 */
export const updateOOSTransactionsWithCostPrice = async (
  companyId: string,
  branchId: string,
  productId: string,
  costPrice: number
): Promise<{ updatedCount: number; updatedTransactions: string[] }> => {
  try {
    // Find all transactions with OOS items for this product
    // Note: We include fiscalized transactions because cost price updates are allowed
    // even after eTIMS submission (cost prices don't affect fiscal data)
    const transactionsRef = collection(db, 'transactions');
    const q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('branchId', '==', branchId),
      where('hasOOSItems', '==', true),
      where('status', '==', 'completed')
    );

    const snapshot = await getDocs(q);
    const transactionsToUpdate: Array<{
      transactionId: string;
      transaction: SaleTransaction;
    }> = [];

    // Filter transactions that have OOS items for this specific product
    snapshot.docs.forEach((doc) => {
      const transaction = { id: doc.id, ...doc.data() } as SaleTransaction;
      const hasOOSItemForProduct = transaction.items.some(
        (item) => item.productId === productId && item.oos === true
      );

      if (hasOOSItemForProduct) {
        transactionsToUpdate.push({
          transactionId: doc.id,
          transaction,
        });
      }
    });

    if (transactionsToUpdate.length === 0) {
      return { updatedCount: 0, updatedTransactions: [] };
    }

    // Update transactions in batch
    const batch = writeBatch(db);
    const updatedTransactionIds: string[] = [];

    for (const { transactionId, transaction } of transactionsToUpdate) {
      // Update items with OOS flag for this product
      const updatedItems: SaleItem[] = transaction.items.map((item) => {
        if (item.productId === productId && item.oos === true) {
          // Update cost price
          const updatedCostPrice = costPrice;
          
          // Recalculate profit with new cost price
          const updatedProfit =
            (item.unitPrice - updatedCostPrice) * item.quantity -
            (item.discountAmount || 0);

          return {
            ...item,
            costPrice: updatedCostPrice,
            profit: updatedProfit,
            oos: false, // Remove OOS flag as cost price is now set
          };
        }
        return item;
      });

      // Check if all OOS items are now resolved
      const hasRemainingOOSItems = updatedItems.some((item) => item.oos === true);

      // Recalculate total profit
      const totalProfit = updatedItems.reduce((sum, item) => {
        return sum + (item.profit || 0);
      }, 0);

      // Update transaction
      // Note: We can update fiscalized transactions because:
      // - Cost price and profit are internal calculations
      // - eTIMS fiscal data (receipt number, signature, QR code) remains unchanged
      // - Only the internal profit calculation is updated for reporting accuracy
      const transactionRef = doc(db, 'transactions', transactionId);
      batch.update(transactionRef, {
        items: updatedItems,
        totalProfit,
        hasOOSItems: hasRemainingOOSItems,
        profitLocked: !hasRemainingOOSItems, // Lock profit if no more OOS items
        profitLockedAt: hasRemainingOOSItems ? undefined : Timestamp.now(),
        profitLockedBy: hasRemainingOOSItems
          ? undefined
          : transaction.cashierId,
        updatedAt: Timestamp.now(),
        // Note: We don't update isFiscalized, etimsSynced, or fiscal data
        // because cost price updates don't affect eTIMS compliance
      });

      updatedTransactionIds.push(transactionId);
    }

    // Commit all updates
    await batch.commit();

    console.log(
      `Updated ${updatedTransactionIds.length} OOS transactions for product ${productId} with cost price ${costPrice}`
    );

    return {
      updatedCount: updatedTransactionIds.length,
      updatedTransactions: updatedTransactionIds,
    };
  } catch (error) {
    console.error('Error updating OOS transactions:', error);
    throw error;
  }
};

