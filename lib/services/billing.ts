import {
  collection,
  doc,
  getDocs,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { BillingHistory } from '@/types';

/**
 * Get billing history for a company
 */
export const getBillingHistory = async (
  companyId: string,
  limitCount: number = 50
): Promise<BillingHistory[]> => {
  try {
    const billingHistoryRef = collection(db, 'billingHistory');
    const q = query(
      billingHistoryRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as BillingHistory[];
  } catch (error) {
    console.error('Error getting billing history:', error);
    return [];
  }
};

/**
 * Create a billing history entry
 */
export const createBillingHistory = async (
  billingData: Omit<BillingHistory, 'id' | 'createdAt'>
): Promise<string> => {
  try {
    const billingHistoryRef = collection(db, 'billingHistory');
    const newDoc = doc(billingHistoryRef);
    
    const billingHistory: BillingHistory = {
      ...billingData,
      id: newDoc.id,
      createdAt: Timestamp.now(),
    };

    await setDoc(newDoc, billingHistory);
    
    return newDoc.id;
  } catch (error) {
    console.error('Error creating billing history:', error);
    throw error;
  }
};

