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
import { PurchaseReturn, PurchaseBill, Supplier, PaymentMethod, SaleTransaction, TransactionStatus } from '@/types';
import { getSupplier } from './suppliers';
import { getBranch } from './branches';
import { getPurchaseBill } from './purchase-bills';

export interface PurchaseReturnListItem {
  id: string;
  returnNumber: string;
  date: Date;
  originalBillNumber: string;
  supplierName: string;
  branchName: string;
  total: number;
  status: 'pending' | 'completed' | 'cancelled';
}

// Get purchase returns with supplier and branch names
export const getPurchaseReturns = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<PurchaseReturnListItem[]> => {
  try {
    const returnsRef = collection(db, 'purchaseReturns');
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
    const returns: PurchaseReturnListItem[] = [];

    // Cache for branches, suppliers, and bills
    const branchCache = new Map<string, string>();
    const supplierCache = new Map<string, string>();
    const billCache = new Map<string, string>();

    for (const docSnapshot of snapshot.docs) {
      const returnDoc = { id: docSnapshot.id, ...docSnapshot.data() } as PurchaseReturn;
      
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

      // Get supplier name
      let supplierName = 'Unknown Supplier';
      if (returnDoc.supplierId) {
        if (supplierCache.has(returnDoc.supplierId)) {
          supplierName = supplierCache.get(returnDoc.supplierId)!;
        } else {
          const supplier = await getSupplier(returnDoc.supplierId);
          if (supplier) {
            supplierName = supplier.name;
            supplierCache.set(returnDoc.supplierId, supplierName);
          }
        }
      }

      // Get original bill number
      let originalBillNumber = returnDoc.originalBillNumber;
      if (!originalBillNumber && returnDoc.originalBillId) {
        if (billCache.has(returnDoc.originalBillId)) {
          originalBillNumber = billCache.get(returnDoc.originalBillId)!;
        } else {
          const bill = await getPurchaseBill(returnDoc.originalBillId);
          if (bill) {
            originalBillNumber = bill.billNumber;
            billCache.set(returnDoc.originalBillId, originalBillNumber);
          }
        }
      }

      returns.push({
        id: returnDoc.id,
        returnNumber: returnDoc.returnNumber,
        date: returnDoc.createdAt.toDate(),
        originalBillNumber: originalBillNumber || 'N/A',
        supplierName,
        branchName,
        total: returnDoc.total,
        status: returnDoc.status,
      });
    }

    return returns;
  } catch (error) {
    console.error('Error getting purchase returns:', error);
    return [];
  }
};

// Create purchase return (WILL affect inventory - reduces stock)
export const createPurchaseReturn = async (
  returnData: Omit<PurchaseReturn, 'id' | 'returnNumber' | 'createdAt' | 'updatedAt' | 'status' | 'etimsSynced' | 'etimsSyncAttempts' | 'isFiscalized'>
): Promise<string> => {
  try {
    // Get original bill
    const originalBill = await getPurchaseBill(returnData.originalBillId);
    if (!originalBill) {
      throw new Error('Original purchase bill not found');
    }

    // Check if original bill is fiscalized by supplier
    // If supplier's invoice is fiscalized, we need to create a credit note for eTIMS compliance
    const isOriginalFiscalized = originalBill.supplierFiscalized || false;

    // Validate return items
    for (const returnItem of returnData.items) {
      const originalItem = originalBill.items[returnItem.originalItemIndex];
      if (!originalItem) {
        throw new Error(`Invalid item index: ${returnItem.originalItemIndex}`);
      }
      if (returnItem.quantity > originalItem.quantity) {
        throw new Error(`Return quantity cannot exceed original quantity for ${returnItem.productName}`);
      }
    }

    // Generate return number
    const returnNumber = `PRET-${Date.now()}`;

    // Calculate if this is a partial or full return
    const totalReturned = returnData.items.reduce((sum, item) => sum + item.total, 0);
    const existingRefundedAmount = originalBill.refundedAmount || 0;
    const newRefundedAmount = existingRefundedAmount + totalReturned;
    const isFullReturn = newRefundedAmount >= originalBill.total;
    const isPartialReturn = !isFullReturn && totalReturned > 0;

    // Create return document
    const returnDoc: Omit<PurchaseReturn, 'id'> = {
      ...returnData,
      returnNumber,
      originalBillNumber: originalBill.billNumber,
      status: 'pending',
      // eTIMS fields - will be populated if original bill is fiscalized
      etimsSynced: false,
      etimsSyncAttempts: 0,
      isFiscalized: false,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Use transaction to ensure atomicity
    const returnId = await runTransaction(db, async (tx) => {
      // STEP 1: Read all inventory and supplier documents FIRST (all reads must happen before writes)
      const inventoryData: Array<{ ref: any; item: any; doc: any }> = [];
      
      for (const returnItem of returnData.items) {
        const inventoryId = `${returnData.companyId}_${returnData.branchId}_${returnItem.productId}`;
        const inventoryRef = doc(db, 'inventory', inventoryId);
        const inventoryDoc = await tx.get(inventoryRef);

        if (!inventoryDoc.exists()) {
          throw new Error(`Inventory not found for product ${returnItem.productName}`);
        }

        const currentQuantity = inventoryDoc.data().quantity;
        if (currentQuantity < returnItem.quantity) {
          throw new Error(`Insufficient stock to return for ${returnItem.productName}`);
        }

        inventoryData.push({ ref: inventoryRef, item: returnItem, doc: inventoryDoc });
      }

      // Read supplier document
      const supplierRef = doc(db, 'suppliers', returnData.supplierId);
      const supplierDoc = await tx.get(supplierRef);

      // STEP 2: Now do all writes (return document, inventory updates, supplier update)
      const returnRef = doc(collection(db, 'purchaseReturns'));
      tx.set(returnRef, returnDoc);

      // Update inventory - subtract returned items from stock
      for (const { ref, item } of inventoryData) {
        tx.update(ref, {
          quantity: increment(-item.quantity),
          lastUpdated: Timestamp.now(),
        });
      }

      // Update supplier balance (reduce what we owe)
      if (supplierDoc.exists()) {
        const supplier = supplierDoc.data() as Supplier;
        const currentBalance = supplier.currentBalance || 0;
        const newBalance = Math.max(0, currentBalance - returnData.total);
        tx.update(supplierRef, {
          currentBalance: newBalance,
          updatedAt: Timestamp.now(),
        });
      }

      // Update original bill with refunded amount
      const originalBillRef = doc(db, 'purchaseBills', returnData.originalBillId);
      const originalBillDoc = await tx.get(originalBillRef);
      
      if (originalBillDoc.exists()) {
        const billData = originalBillDoc.data() as PurchaseBill;
        const totalReturned = returnData.items.reduce((sum, item) => sum + item.total, 0);
        const existingRefundedAmount = billData.refundedAmount || 0;
        const newRefundedAmount = existingRefundedAmount + totalReturned;
        
        tx.update(originalBillRef, {
          refundedAmount: newRefundedAmount,
          updatedAt: Timestamp.now(),
        });
      }

      return returnRef.id;
    });

    // Update return status to completed
    await updateDoc(doc(db, 'purchaseReturns', returnId), {
      status: 'completed',
      updatedAt: Timestamp.now(),
    });

    // If original bill is fiscalized by supplier, create credit note transaction for eTIMS
    // Both partial and full returns need credit notes for eTIMS compliance
    if (isOriginalFiscalized) {
      try {
        // Create credit note transaction for eTIMS compliance
        // Note: Purchase returns create credit notes that reference the supplier's fiscalized invoice
        const { createSaleTransaction } = await import('./pos');
        const creditNoteItems = returnData.items.map((returnItem) => {
          const originalItem = originalBill.items[returnItem.originalItemIndex];
          return {
            productId: returnItem.productId,
            productName: returnItem.productName,
            sku: returnItem.productId.substring(0, 20), // Use productId as SKU (PurchaseBillItem doesn't have sku field)
            quantity: returnItem.quantity,
            unitPrice: returnItem.unitCost, // Use unit cost for purchase returns
            costPrice: returnItem.unitCost, // Cost price is the same as unit cost for purchases
            oos: false, // Returns don't have OOS items
            taxRate: returnItem.taxRate,
            taxAmount: returnItem.taxAmount,
            discountAmount: returnItem.discountAmount,
            total: returnItem.total,
            profit: 0, // Purchase returns don't affect profit (cost adjustment only)
          };
        });

        // Note: profitLocked and other fields will be set by createSaleTransaction
        const creditNoteTransaction: Omit<SaleTransaction, 'id' | 'transactionNumber' | 'createdAt' | 'updatedAt' | 'etimsSynced' | 'etimsSyncAttempts' | 'isFiscalized'> = {
          companyId: returnData.companyId,
          branchId: returnData.branchId,
          customerId: undefined, // Purchase returns don't have customers
          items: creditNoteItems,
          subtotal: returnData.subtotal,
          taxAmount: returnData.taxAmount,
          discountAmount: returnData.discountAmount,
          total: returnData.total,
          paymentMethod: PaymentMethod.CASH, // Default for purchase returns
          paymentDetails: {},
          invoiceType: 'credit_note' as const, // Credit note for eTIMS
          status: TransactionStatus.COMPLETED,
          cashierId: returnData.createdBy,
          notes: `${isFullReturn ? 'Full' : 'Partial'} purchase return for bill ${originalBill.billNumber}${originalBill.supplierCuInvoiceNumber ? ` (Supplier eTIMS Invoice: ${originalBill.supplierCuInvoiceNumber})` : ''}. Reason: ${returnData.reason}`,
          profitLocked: false,
          totalProfit: 0,
          hasOOSItems: false,
        };

        const creditNoteTransactionId = await createSaleTransaction(creditNoteTransaction);

        // Update return with credit note transaction ID
        await updateDoc(doc(db, 'purchaseReturns', returnId), {
          creditNoteTransactionId,
          updatedAt: Timestamp.now(),
        });

        // Update credit note transaction notes to include original invoice reference
        if (originalBill.supplierCuInvoiceNumber) {
          await updateDoc(doc(db, 'transactions', creditNoteTransactionId), {
            notes: `${isFullReturn ? 'Full' : 'Partial'} purchase return for bill ${originalBill.billNumber} (Original Supplier eTIMS Invoice: ${originalBill.supplierCuInvoiceNumber}). Reason: ${returnData.reason}`,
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
              await updateDoc(doc(db, 'purchaseReturns', returnId), {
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
            console.error('Error submitting purchase return credit note to eTIMS:', error);
          }
        }, 100);
      } catch (error) {
        // Log but don't fail the return - eTIMS is optional
        console.error('Error creating credit note for purchase return:', error);
      }
    }

    return returnId;
  } catch (error) {
    console.error('Error creating purchase return:', error);
    throw error;
  }
};

// Get purchase return by ID
export const getPurchaseReturn = async (returnId: string): Promise<PurchaseReturn | null> => {
  try {
    const returnDoc = await getDoc(doc(db, 'purchaseReturns', returnId));
    if (returnDoc.exists()) {
      return { id: returnDoc.id, ...returnDoc.data() } as PurchaseReturn;
    }
    return null;
  } catch (error) {
    console.error('Error getting purchase return:', error);
    return null;
  }
};

