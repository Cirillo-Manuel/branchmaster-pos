import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Expense } from '@/types';

/**
 * Get expenses for a company/branch
 */
export const getExpenses = async (
  companyId: string,
  branchId?: string,
  category?: string,
  startDate?: Date,
  endDate?: Date,
  limitCount: number = 1000
): Promise<Expense[]> => {
  try {
    const expensesRef = collection(db, 'expenses');
    let q = query(
      expensesRef,
      where('companyId', '==', companyId),
      orderBy('date', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        expensesRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('date', 'desc'),
        limit(limitCount)
      );
    }

    if (category) {
      const baseQuery = branchId
        ? query(
            expensesRef,
            where('companyId', '==', companyId),
            where('branchId', '==', branchId),
            where('category', '==', category)
          )
        : query(
            expensesRef,
            where('companyId', '==', companyId),
            where('category', '==', category)
          );
      q = query(baseQuery, orderBy('date', 'desc'), limit(limitCount));
    }

    if (startDate && endDate) {
      const baseQuery = category
        ? query(
            expensesRef,
            where('companyId', '==', companyId),
            where('category', '==', category),
            where('date', '>=', Timestamp.fromDate(startDate)),
            where('date', '<=', Timestamp.fromDate(endDate))
          )
        : query(
            expensesRef,
            where('companyId', '==', companyId),
            where('date', '>=', Timestamp.fromDate(startDate)),
            where('date', '<=', Timestamp.fromDate(endDate))
          );
      q = query(baseQuery, orderBy('date', 'desc'), limit(limitCount));
    }

    const snapshot = await getDocs(q);
    let expenses = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Expense[];

    // Filter by date if provided (in case query didn't work)
    if (startDate || endDate) {
      expenses = expenses.filter((exp) => {
        const expDate = exp.date.toDate();
        if (startDate && expDate < startDate) return false;
        if (endDate && expDate > endDate) return false;
        return true;
      });
    }

    return expenses;
  } catch (error) {
    console.error('Error getting expenses:', error);
    return [];
  }
};


