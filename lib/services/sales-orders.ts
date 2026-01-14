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
import { SalesOrder, Customer } from '@/types';
import { getCustomer } from './customers';
import { getBranch } from './branches';

export interface SalesOrderListItem {
  id: string;
  orderNumber: string;
  date: Date;
  customerName: string;
  branchName: string;
  total: number;
  paymentStatus: 'pending' | 'partial' | 'paid';
  deliveryDate?: Date;
  status: 'draft' | 'confirmed' | 'delivered' | 'cancelled';
}

// Get sales orders with customer and branch names
export const getSalesOrders = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<SalesOrderListItem[]> => {
  try {
    const ordersRef = collection(db, 'salesOrders');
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
    const orders: SalesOrderListItem[] = [];

    // Cache for branches and customers
    const branchCache = new Map<string, string>();
    const customerCache = new Map<string, string>();

    for (const docSnapshot of snapshot.docs) {
      const order = { id: docSnapshot.id, ...docSnapshot.data() } as SalesOrder;
      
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

      // Get customer name
      let customerName = 'Walk-in Customer';
      if (order.customerId) {
        if (customerCache.has(order.customerId)) {
          customerName = customerCache.get(order.customerId)!;
        } else {
          const customer = await getCustomer(order.customerId);
          if (customer) {
            customerName = customer.name;
            customerCache.set(order.customerId, customerName);
          }
        }
      }

      orders.push({
        id: order.id,
        orderNumber: order.orderNumber,
        date: order.createdAt.toDate(),
        customerName,
        branchName,
        total: order.total,
        paymentStatus: order.paymentStatus,
        deliveryDate: order.deliveryDate?.toDate(),
        status: order.status,
      });
    }

    return orders;
  } catch (error) {
    console.error('Error getting sales orders:', error);
    return [];
  }
};

// Create sales order
export const createSalesOrder = async (
  orderData: Omit<SalesOrder, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  try {
    // Filter out undefined values (Firestore doesn't allow undefined)
    const cleanOrderData: any = {
      companyId: orderData.companyId,
      branchId: orderData.branchId,
      orderNumber: orderData.orderNumber,
      items: orderData.items,
      subtotal: orderData.subtotal,
      taxAmount: orderData.taxAmount,
      discountAmount: orderData.discountAmount,
      total: orderData.total,
      paymentStatus: orderData.paymentStatus,
      status: orderData.status,
      createdBy: orderData.createdBy,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Only include optional fields if they have values
    if (orderData.customerId) {
      cleanOrderData.customerId = orderData.customerId;
    }
    if (orderData.deliveryDate) {
      cleanOrderData.deliveryDate = orderData.deliveryDate;
    }
    if (orderData.notes) {
      cleanOrderData.notes = orderData.notes;
    }
    // Include paidAmount if provided (for partial/paid orders)
    if ((orderData as any).paidAmount !== undefined) {
      cleanOrderData.paidAmount = (orderData as any).paidAmount;
    }

    const orderRef = doc(collection(db, 'salesOrders'));
    await setDoc(orderRef, cleanOrderData);
    return orderRef.id;
  } catch (error) {
    console.error('Error creating sales order:', error);
    throw error;
  }
};

// Get sales order by ID
export const getSalesOrder = async (orderId: string): Promise<SalesOrder | null> => {
  try {
    const orderDoc = await getDoc(doc(db, 'salesOrders', orderId));
    if (orderDoc.exists()) {
      return { id: orderDoc.id, ...orderDoc.data() } as SalesOrder;
    }
    return null;
  } catch (error) {
    console.error('Error getting sales order:', error);
    return null;
  }
};

// Update sales order
export const updateSalesOrder = async (
  orderId: string,
  updates: Partial<SalesOrder>
): Promise<void> => {
  try {
    const orderRef = doc(db, 'salesOrders', orderId);
    await updateDoc(orderRef, {
      ...updates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating sales order:', error);
    throw error;
  }
};

