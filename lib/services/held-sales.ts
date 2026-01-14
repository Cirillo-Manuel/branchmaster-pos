import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { CartItem } from '@/store/pos-store';
import { Customer } from '@/types';

export interface HeldSale {
  id: string;
  companyId: string;
  branchId: string;
  cart: CartItem[];
  selectedCustomer: Customer | null;
  isCredit: boolean;
  isWholesale: boolean;
  notes: string;
  accountPayments: Record<string, string>; // accountId -> amount
  totals: {
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    total: number;
  };
  heldBy: string; // User ID
  heldAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Save a sale to hold
 */
export const holdSale = async (
  companyId: string,
  branchId: string,
  cart: CartItem[],
  selectedCustomer: Customer | null,
  isCredit: boolean,
  isWholesale: boolean,
  notes: string,
  accountPayments: Record<string, string>,
  totals: {
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    total: number;
  },
  userId: string
): Promise<string> => {
  try {
    const heldSaleRef = doc(collection(db, 'heldSales'));
    const heldSale: Omit<HeldSale, 'id'> = {
      companyId,
      branchId,
      cart,
      selectedCustomer: selectedCustomer || null,
      isCredit,
      isWholesale,
      notes: notes || '',
      accountPayments,
      totals,
      heldBy: userId,
      heldAt: Timestamp.now(),
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    await setDoc(heldSaleRef, heldSale);
    return heldSaleRef.id;
  } catch (error) {
    console.error('Error holding sale:', error);
    throw error;
  }
};

/**
 * Get held sale by ID
 */
export const getHeldSale = async (heldSaleId: string): Promise<HeldSale | null> => {
  try {
    const heldSaleDoc = await getDoc(doc(db, 'heldSales', heldSaleId));
    if (heldSaleDoc.exists()) {
      return { id: heldSaleDoc.id, ...heldSaleDoc.data() } as HeldSale;
    }
    return null;
  } catch (error) {
    console.error('Error getting held sale:', error);
    return null;
  }
};

/**
 * Get all held sales for a company/branch
 */
export const getHeldSales = async (
  companyId: string,
  branchId?: string
): Promise<HeldSale[]> => {
  try {
    const heldSalesRef = collection(db, 'heldSales');
    let q = query(
      heldSalesRef,
      where('companyId', '==', companyId),
      orderBy('heldAt', 'desc')
    );

    if (branchId) {
      q = query(
        heldSalesRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('heldAt', 'desc')
      );
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as HeldSale[];
  } catch (error) {
    console.error('Error getting held sales:', error);
    return [];
  }
};

/**
 * Delete a held sale
 */
export const deleteHeldSale = async (heldSaleId: string): Promise<void> => {
  try {
    await deleteDoc(doc(db, 'heldSales', heldSaleId));
  } catch (error) {
    console.error('Error deleting held sale:', error);
    throw error;
  }
};

