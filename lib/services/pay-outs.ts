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
  increment,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { PayOut, PaymentMethod, Supplier } from '@/types';
import { getAccount } from './accounts';

/**
 * Generate pay-out number
 */
const generatePayOutNumber = async (
  companyId: string,
  branchId: string
): Promise<string> => {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
  const counterRef = doc(db, 'counters', `payout_${companyId}_${branchId}_${dateStr}`);

  try {
    return await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);

      if (!counterDoc.exists()) {
        transaction.set(counterRef, { count: 1 });
        return `POUT-${dateStr}-0001`;
      }

      const currentCount = counterDoc.data().count;
      transaction.update(counterRef, { count: (currentCount || 0) + 1 });

      return `POUT-${dateStr}-${String((currentCount || 0) + 1).padStart(4, '0')}`;
    });
  } catch (error) {
    console.error('Error generating pay-out number:', error);
    return `POUT-${Date.now()}`;
  }
};

/**
 * Create a pay-out (money going out)
 */
export const createPayOut = async (
  payOutData: Omit<PayOut, 'id' | 'payOutNumber' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  try {
    const payOutNumber = await generatePayOutNumber(
      payOutData.companyId,
      payOutData.branchId
    );

    // Filter out undefined values (Firestore doesn't allow undefined)
    const cleanPayOutData: any = {
      companyId: payOutData.companyId,
      branchId: payOutData.branchId,
      accountId: payOutData.accountId,
      amount: payOutData.amount,
      date: payOutData.date,
      paymentMethod: payOutData.paymentMethod,
      category: payOutData.category,
      description: payOutData.description,
      paidBy: payOutData.paidBy,
    };

    // Only include optional fields if they have values
    if (payOutData.reference) {
      cleanPayOutData.reference = payOutData.reference;
    }
    if (payOutData.categoryId) {
      cleanPayOutData.categoryId = payOutData.categoryId;
    }
    if (payOutData.supplierId) {
      cleanPayOutData.supplierId = payOutData.supplierId;
    }
    if (payOutData.payee) {
      cleanPayOutData.payee = payOutData.payee;
    }
    if (payOutData.notes) {
      cleanPayOutData.notes = payOutData.notes;
    }
    if (payOutData.receiptUrl) {
      cleanPayOutData.receiptUrl = payOutData.receiptUrl;
    }

    const payOut: Omit<PayOut, 'id'> = {
      ...cleanPayOutData,
      payOutNumber,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Use transaction to ensure atomicity
    const payOutId = await runTransaction(db, async (tx) => {
      // STEP 1: Read all documents FIRST (all reads must happen before writes)
      const accountRef = doc(db, 'accounts', payOutData.accountId);
      const accountDoc = await tx.get(accountRef);

      // Validate account balance before proceeding
      if (accountDoc.exists()) {
        const account = accountDoc.data() as any;
        if (account.currentBalance < payOutData.amount) {
          throw new Error(`Insufficient balance in account. Available: ${account.currentBalance}`);
        }
      }

      let supplierDoc = null;
      let supplierRef = null;
      if (payOutData.supplierId) {
        supplierRef = doc(db, 'suppliers', payOutData.supplierId);
        supplierDoc = await tx.get(supplierRef);
      }

      // STEP 2: Now do all writes (pay-out document, account update, and supplier update)
      const payOutRef = doc(collection(db, 'payOuts'));
      tx.set(payOutRef, payOut);

      // Update account balance (subtract)
      if (accountDoc.exists()) {
        tx.update(accountRef, {
          currentBalance: increment(-payOutData.amount),
          updatedAt: Timestamp.now(),
        });
      }

      // Update supplier balance if supplier is linked
      // If supplier has no debt (balance <= 0), payment creates debt (positive balance = company owes supplier)
      // If supplier has debt (balance > 0), payment reduces debt
      if (supplierDoc?.exists() && supplierRef) {
        const supplier = supplierDoc.data() as Supplier;
        const currentBalance = supplier.currentBalance || 0;
        
        // If supplier has no debt (balance <= 0), payment creates debt (positive balance)
        // If supplier has debt (balance > 0), payment reduces debt
        const newBalance = currentBalance - payOutData.amount;
        
        tx.update(supplierRef, {
          currentBalance: newBalance,
          updatedAt: Timestamp.now(),
        });
      }

      return payOutRef.id;
    });

    return payOutId;
  } catch (error) {
    console.error('Error creating pay-out:', error);
    throw error;
  }
};

/**
 * Get pay-out by ID
 */
export const getPayOut = async (payOutId: string): Promise<PayOut | null> => {
  try {
    const payOutDoc = await getDoc(doc(db, 'payOuts', payOutId));
    if (payOutDoc.exists()) {
      return { id: payOutDoc.id, ...payOutDoc.data() } as PayOut;
    }
    return null;
  } catch (error) {
    console.error('Error getting pay-out:', error);
    return null;
  }
};

/**
 * Get pay-outs for a company/branch
 */
export const getPayOuts = async (
  companyId: string,
  branchId?: string,
  accountId?: string,
  category?: PayOut['category'],
  startDate?: Date,
  endDate?: Date,
  limitCount: number = 100
): Promise<PayOut[]> => {
  try {
    const payOutsRef = collection(db, 'payOuts');
    let q = query(
      payOutsRef,
      where('companyId', '==', companyId),
      orderBy('date', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        payOutsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('date', 'desc'),
        limit(limitCount)
      );
    }

    if (accountId) {
      const baseQuery = branchId
        ? query(
            payOutsRef,
            where('companyId', '==', companyId),
            where('branchId', '==', branchId),
            where('accountId', '==', accountId)
          )
        : query(
            payOutsRef,
            where('companyId', '==', companyId),
            where('accountId', '==', accountId)
          );
      q = query(baseQuery, orderBy('date', 'desc'), limit(limitCount));
    }

    if (category) {
      const baseQuery = accountId
        ? query(
            payOutsRef,
            where('companyId', '==', companyId),
            where('accountId', '==', accountId),
            where('category', '==', category)
          )
        : query(
            payOutsRef,
            where('companyId', '==', companyId),
            where('category', '==', category)
          );
      q = query(baseQuery, orderBy('date', 'desc'), limit(limitCount));
    }

    if (startDate && endDate) {
      const baseQuery = category
        ? query(
            payOutsRef,
            where('companyId', '==', companyId),
            where('category', '==', category),
            where('date', '>=', Timestamp.fromDate(startDate)),
            where('date', '<=', Timestamp.fromDate(endDate))
          )
        : query(
            payOutsRef,
            where('companyId', '==', companyId),
            where('date', '>=', Timestamp.fromDate(startDate)),
            where('date', '<=', Timestamp.fromDate(endDate))
          );
      q = query(baseQuery, orderBy('date', 'desc'), limit(limitCount));
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as PayOut[];
  } catch (error) {
    console.error('Error getting pay-outs:', error);
    return [];
  }
};

/**
 * Auto-create pay-out from purchase bill
 */
export const createPayOutFromPurchase = async (
  billId: string,
  companyId: string,
  branchId: string,
  accountId: string,
  amount: number,
  paymentMethod: PaymentMethod,
  supplierName: string,
  paidBy: string
): Promise<string> => {
  try {
    const payOutData: Omit<PayOut, 'id' | 'payOutNumber' | 'createdAt' | 'updatedAt'> = {
      companyId,
      branchId,
      accountId,
      amount,
      date: Timestamp.now(),
      paymentMethod,
      reference: billId,
      category: 'purchase',
      categoryId: billId,
      payee: supplierName,
      description: `Purchase bill payment - ${supplierName}`,
      paidBy,
    };

    return await createPayOut(payOutData);
  } catch (error) {
    console.error('Error creating pay-out from purchase:', error);
    throw error;
  }
};

/**
 * Auto-create pay-out from expense
 */
export const createPayOutFromExpense = async (
  expenseId: string,
  companyId: string,
  branchId: string,
  accountId: string,
  amount: number,
  paymentMethod: PaymentMethod,
  description: string,
  paidBy: string
): Promise<string> => {
  try {
    const payOutData: Omit<PayOut, 'id' | 'payOutNumber' | 'createdAt' | 'updatedAt'> = {
      companyId,
      branchId,
      accountId,
      amount,
      date: Timestamp.now(),
      paymentMethod,
      reference: expenseId,
      category: 'expense',
      categoryId: expenseId,
      description,
      paidBy,
    };

    return await createPayOut(payOutData);
  } catch (error) {
    console.error('Error creating pay-out from expense:', error);
    throw error;
  }
};

