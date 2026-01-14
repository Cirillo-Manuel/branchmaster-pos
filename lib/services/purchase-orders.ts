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
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { PurchaseOrder, Supplier } from '@/types';
import { getSupplier } from './suppliers';
import { getBranch } from './branches';

export interface PurchaseOrderListItem {
  id: string;
  orderNumber: string;
  date: Date;
  supplierName: string;
  branchName: string;
  total: number;
  expectedDate?: Date;
  receivedDate?: Date;
  status: 'draft' | 'pending' | 'received' | 'cancelled';
}

// Get purchase orders with supplier and branch names
export const getPurchaseOrders = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<PurchaseOrderListItem[]> => {
  try {
    const ordersRef = collection(db, 'purchaseOrders');
    let q = query(
      ordersRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        ordersRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    const orders: PurchaseOrderListItem[] = [];

    // Cache for branches and suppliers
    const branchCache = new Map<string, string>();
    const supplierCache = new Map<string, string>();

    for (const docSnapshot of snapshot.docs) {
      const order = { id: docSnapshot.id, ...docSnapshot.data() } as PurchaseOrder;
      
      // Get branch name
      let branchName = 'Unknown Branch';
      if (order.branchId) {
        if (branchCache.has(order.branchId)) {
          branchName = branchCache.get(order.branchId)!;
        } else {
          const branch = await getBranch(order.branchId);
          if (branch) {
            branchName = branch.name;
            branchCache.set(order.branchId, branchName);
          }
        }
      }

      // Get supplier name
      let supplierName = 'Unknown Supplier';
      if (order.supplierId) {
        if (supplierCache.has(order.supplierId)) {
          supplierName = supplierCache.get(order.supplierId)!;
        } else {
          const supplier = await getSupplier(order.supplierId);
          if (supplier) {
            supplierName = supplier.name;
            supplierCache.set(order.supplierId, supplierName);
          }
        }
      }

      orders.push({
        id: order.id,
        orderNumber: order.orderNumber,
        date: order.createdAt.toDate(),
        supplierName,
        branchName,
        total: order.total,
        expectedDate: order.expectedDate?.toDate(),
        receivedDate: order.receivedDate?.toDate(),
        status: order.status,
      });
    }

    return orders;
  } catch (error) {
    console.error('Error getting purchase orders:', error);
    return [];
  }
};

// Create purchase order (does NOT affect inventory)
export const createPurchaseOrder = async (
  orderData: Omit<PurchaseOrder, 'id' | 'orderNumber' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  try {
    // Generate order number
    const orderNumber = `PO-${Date.now()}`;

    const order: Omit<PurchaseOrder, 'id'> = {
      ...orderData,
      orderNumber,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const orderRef = doc(collection(db, 'purchaseOrders'));
    await setDoc(orderRef, order);
    return orderRef.id;
  } catch (error) {
    console.error('Error creating purchase order:', error);
    throw error;
  }
};

// Get purchase order by ID
export const getPurchaseOrder = async (orderId: string): Promise<PurchaseOrder | null> => {
  try {
    const orderDoc = await getDoc(doc(db, 'purchaseOrders', orderId));
    if (orderDoc.exists()) {
      return { id: orderDoc.id, ...orderDoc.data() } as PurchaseOrder;
    }
    return null;
  } catch (error) {
    console.error('Error getting purchase order:', error);
    return null;
  }
};

// Update purchase order
export const updatePurchaseOrder = async (
  orderId: string,
  updates: Partial<PurchaseOrder>
): Promise<void> => {
  try {
    const orderRef = doc(db, 'purchaseOrders', orderId);
    await updateDoc(orderRef, {
      ...updates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating purchase order:', error);
    throw error;
  }
};

// Mark purchase order as received (updates status only, inventory is updated when bill is created)
export const markPurchaseOrderAsReceived = async (orderId: string): Promise<void> => {
  try {
    await updatePurchaseOrder(orderId, {
      status: 'received',
      receivedDate: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error marking purchase order as received:', error);
    throw error;
  }
};
