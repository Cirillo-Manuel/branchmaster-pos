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
import { SupplierProductPrice } from '@/types';

/**
 * Get supplier product price
 */
export const getSupplierProductPrice = async (
  supplierId: string,
  productId: string
): Promise<SupplierProductPrice | null> => {
  try {
    const priceId = `${supplierId}_${productId}`;
    const priceDoc = await getDoc(doc(db, 'supplierProductPrices', priceId));
    if (priceDoc.exists()) {
      return { id: priceDoc.id, ...priceDoc.data() } as SupplierProductPrice;
    }
    return null;
  } catch (error) {
    console.error('Error getting supplier product price:', error);
    return null;
  }
};

/**
 * Get all product prices for a supplier
 */
export const getSupplierPrices = async (
  companyId: string,
  supplierId: string,
  limitCount: number = 200
): Promise<SupplierProductPrice[]> => {
  try {
    const pricesRef = collection(db, 'supplierProductPrices');
    const q = query(
      pricesRef,
      where('companyId', '==', companyId),
      where('supplierId', '==', supplierId),
      orderBy('updatedAt', 'desc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SupplierProductPrice[];
  } catch (error) {
    console.error('Error getting supplier prices:', error);
    return [];
  }
};

/**
 * Get all supplier prices for a product
 */
export const getProductSupplierPrices = async (
  companyId: string,
  productId: string,
  limitCount: number = 50
): Promise<SupplierProductPrice[]> => {
  try {
    const pricesRef = collection(db, 'supplierProductPrices');
    const q = query(
      pricesRef,
      where('companyId', '==', companyId),
      where('productId', '==', productId),
      orderBy('updatedAt', 'desc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SupplierProductPrice[];
  } catch (error) {
    console.error('Error getting product supplier prices:', error);
    return [];
  }
};

/**
 * Create or update supplier product price
 */
export const setSupplierProductPrice = async (
  companyId: string,
  supplierId: string,
  productId: string,
  costPrice: number,
  lastPurchasePrice?: number,
  lastPurchaseDate?: Date
): Promise<void> => {
  try {
    const priceId = `${supplierId}_${productId}`;
    const priceRef = doc(db, 'supplierProductPrices', priceId);
    const existingDoc = await getDoc(priceRef);

    const priceData: Omit<SupplierProductPrice, 'id'> = {
      companyId,
      supplierId,
      productId,
      costPrice,
      lastPurchasePrice: lastPurchasePrice || costPrice,
      lastPurchaseDate: lastPurchaseDate ? Timestamp.fromDate(lastPurchaseDate) : Timestamp.now(),
      updatedAt: Timestamp.now(),
      createdAt: existingDoc.exists()
        ? (existingDoc.data().createdAt as Timestamp)
        : Timestamp.now(),
    };

    await setDoc(priceRef, priceData, { merge: true });
  } catch (error) {
    console.error('Error setting supplier product price:', error);
    throw error;
  }
};

/**
 * Update supplier product price after purchase
 */
export const updateSupplierProductPriceAfterPurchase = async (
  companyId: string,
  supplierId: string,
  productId: string,
  purchasePrice: number
): Promise<void> => {
  try {
    await setSupplierProductPrice(
      companyId,
      supplierId,
      productId,
      purchasePrice,
      purchasePrice,
      new Date()
    );
  } catch (error) {
    console.error('Error updating supplier product price after purchase:', error);
    throw error;
  }
};

