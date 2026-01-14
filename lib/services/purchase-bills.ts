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
import { PurchaseBill, Supplier, PaymentMethod } from '@/types';
import { getSupplier } from './suppliers';
import { getBranch } from './branches';

export interface PurchaseBillListItem {
  id: string;
  billNumber: string;
  date: Date;
  supplierName: string;
  branchName: string;
  total: number;
  dueDate?: Date;
  status: 'pending' | 'paid' | 'partial';
  paymentMethod: PaymentMethod;
}

// Get purchase bills with supplier and branch names
export const getPurchaseBills = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<PurchaseBillListItem[]> => {
  try {
    const billsRef = collection(db, 'purchaseBills');
    let q = query(
      billsRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        billsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    const bills: PurchaseBillListItem[] = [];

    // Cache for branches and suppliers
    const branchCache = new Map<string, string>();
    const supplierCache = new Map<string, string>();

    for (const docSnapshot of snapshot.docs) {
      const bill = { id: docSnapshot.id, ...docSnapshot.data() } as PurchaseBill;
      
      // Get branch name
      let branchName = 'Unknown Branch';
      if (bill.branchId) {
        if (branchCache.has(bill.branchId)) {
          branchName = branchCache.get(bill.branchId)!;
        } else {
          const branch = await getBranch(bill.branchId);
          if (branch) {
            branchName = branch.name;
            branchCache.set(bill.branchId, branchName);
          }
        }
      }

      // Get supplier name
      let supplierName = 'Unknown Supplier';
      if (bill.supplierId) {
        if (supplierCache.has(bill.supplierId)) {
          supplierName = supplierCache.get(bill.supplierId)!;
        } else {
          const supplier = await getSupplier(bill.supplierId);
          if (supplier) {
            supplierName = supplier.name;
            supplierCache.set(bill.supplierId, supplierName);
          }
        }
      }

      bills.push({
        id: bill.id,
        billNumber: bill.billNumber,
        date: bill.billDate.toDate(),
        supplierName,
        branchName,
        total: bill.total,
        dueDate: bill.dueDate?.toDate(),
        status: bill.status,
        paymentMethod: bill.paymentMethod,
      });
    }

    return bills;
  } catch (error) {
    console.error('Error getting purchase bills:', error);
    return [];
  }
};

// Create purchase bill (WILL affect inventory - adds stock)
export const createPurchaseBill = async (
  billData: Omit<PurchaseBill, 'id' | 'billNumber' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  try {
    // Generate bill number
    const billNumber = `PB-${Date.now()}`;

    const bill: Omit<PurchaseBill, 'id'> = {
      ...billData,
      billNumber,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Use transaction to ensure atomicity
    const billId = await runTransaction(db, async (tx) => {
      // Create bill document
      const billRef = doc(collection(db, 'purchaseBills'));
      tx.set(billRef, bill);

      // Update inventory - add purchased items to stock
      const batch = writeBatch(db);
      
      for (const item of billData.items) {
        const inventoryId = `${billData.companyId}_${billData.branchId}_${item.productId}`;
        const inventoryRef = doc(db, 'inventory', inventoryId);
        const inventoryDoc = await tx.get(inventoryRef);

        if (inventoryDoc.exists()) {
          batch.update(inventoryRef, {
            quantity: increment(item.quantity),
            lastUpdated: Timestamp.now(),
          });
        } else {
          // Create inventory entry if it doesn't exist
          batch.set(inventoryRef, {
            companyId: billData.companyId,
            branchId: billData.branchId,
            productId: item.productId,
            quantity: item.quantity,
            reservedQuantity: 0,
            reorderLevel: 10,
            reorderQuantity: 20,
            lastUpdated: Timestamp.now(),
          });
        }
      }

      // Update supplier balance if pending payment (credit purchase)
      // For credit purchases, we owe the supplier, so balance increases
      if (billData.status === 'pending') {
        const supplierRef = doc(db, 'suppliers', billData.supplierId);
        const supplierDoc = await tx.get(supplierRef);
        
        if (supplierDoc.exists()) {
          const supplier = supplierDoc.data() as Supplier;
          const newBalance = (supplier.currentBalance || 0) + billData.total;
          batch.update(supplierRef, {
            currentBalance: newBalance,
            updatedAt: Timestamp.now(),
          });
        }
      }

      await batch.commit();
      return billRef.id;
    });

    // After transaction, handle price tracking, reviews, and OOS transaction updates
    // This is done outside the transaction to avoid transaction timeouts
    for (const item of billData.items) {
      try {
        // Update supplier product price
        const { updateSupplierProductPriceAfterPurchase } = await import('./supplier-prices');
        await updateSupplierProductPriceAfterPurchase(
          billData.companyId,
          billData.supplierId,
          item.productId,
          item.unitCost
        );

        // Update OOS transactions with the new cost price
        // This maintains integrity by updating cost price and recalculating profit
        // for transactions that were made with 0 or negative inventory
        const { updateOOSTransactionsWithCostPrice } = await import('./update-oos-transactions');
        const oosUpdateResult = await updateOOSTransactionsWithCostPrice(
          billData.companyId,
          billData.branchId,
          item.productId,
          item.unitCost
        );

        if (oosUpdateResult.updatedCount > 0) {
          console.log(
            `Updated ${oosUpdateResult.updatedCount} OOS transactions for product ${item.productId} with cost price ${item.unitCost}`
          );
        }

        // Get product to check previous cost price
        const { getProduct } = await import('./products');
        const product = await getProduct(item.productId);
        
        if (product) {
          // Create price review if price changed
          const { createPriceReview } = await import('./price-review');
          await createPriceReview(
            billData.companyId,
            item.productId,
            billData.supplierId,
            billId,
            item.unitCost,
            product.costPrice
          );
        }
      } catch (error) {
        // Log but don't fail the purchase bill creation
        console.error(`Error handling price tracking for product ${item.productId}:`, error);
      }
    }

    return billId;
  } catch (error) {
    console.error('Error creating purchase bill:', error);
    throw error;
  }
};

// Get purchase bill by ID
export const getPurchaseBill = async (billId: string): Promise<PurchaseBill | null> => {
  try {
    const billDoc = await getDoc(doc(db, 'purchaseBills', billId));
    if (billDoc.exists()) {
      return { id: billDoc.id, ...billDoc.data() } as PurchaseBill;
    }
    return null;
  } catch (error) {
    console.error('Error getting purchase bill:', error);
    return null;
  }
};

// Update purchase bill
export const updatePurchaseBill = async (
  billId: string,
  updates: Partial<PurchaseBill>
): Promise<void> => {
  try {
    const billRef = doc(db, 'purchaseBills', billId);
    await updateDoc(billRef, {
      ...updates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating purchase bill:', error);
    throw error;
  }
};

// Get purchase bills available for return
export const getPurchaseBillsForReturn = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 50
): Promise<PurchaseBill[]> => {
  try {
    const billsRef = collection(db, 'purchaseBills');
    let q = query(
      billsRef,
      where('companyId', '==', companyId),
      where('status', 'in', ['paid', 'partial']),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        billsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        where('status', 'in', ['paid', 'partial']),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as PurchaseBill[];
  } catch (error) {
    console.error('Error getting purchase bills for return:', error);
    return [];
  }
};
