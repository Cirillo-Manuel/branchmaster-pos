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
  increment,
  runTransaction,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { PayIn, PaymentMethod, Customer } from '@/types';
import { getAccount } from './accounts';

/**
 * Generate pay-in number
 */
const generatePayInNumber = async (
  companyId: string,
  branchId: string
): Promise<string> => {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
  const counterRef = doc(db, 'counters', `payin_${companyId}_${branchId}_${dateStr}`);

  try {
    return await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);

      if (!counterDoc.exists()) {
        transaction.set(counterRef, { count: 1 });
        return `PIN-${dateStr}-0001`;
      }

      const currentCount = counterDoc.data().count;
      transaction.update(counterRef, { count: (currentCount || 0) + 1 });

      return `PIN-${dateStr}-${String((currentCount || 0) + 1).padStart(4, '0')}`;
    });
  } catch (error) {
    console.error('Error generating pay-in number:', error);
    return `PIN-${Date.now()}`;
  }
};

/**
 * Create a pay-in (money coming in)
 */
export const createPayIn = async (
  payInData: Omit<PayIn, 'id' | 'payInNumber' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  try {
    const payInNumber = await generatePayInNumber(
      payInData.companyId,
      payInData.branchId
    );

    // Filter out undefined values (Firestore doesn't allow undefined)
    const cleanPayInData: any = {
      companyId: payInData.companyId,
      branchId: payInData.branchId,
      accountId: payInData.accountId,
      amount: payInData.amount,
      date: payInData.date,
      paymentMethod: payInData.paymentMethod,
      source: payInData.source,
      description: payInData.description,
      receivedBy: payInData.receivedBy,
    };

    // Only include optional fields if they have values
    if (payInData.reference) {
      cleanPayInData.reference = payInData.reference;
    }
    if (payInData.sourceId) {
      cleanPayInData.sourceId = payInData.sourceId;
    }
    if (payInData.customerId) {
      cleanPayInData.customerId = payInData.customerId;
    }
    if (payInData.notes) {
      cleanPayInData.notes = payInData.notes;
    }

    const payIn: Omit<PayIn, 'id'> = {
      ...cleanPayInData,
      payInNumber,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Use transaction to ensure atomicity
    const payInId = await runTransaction(db, async (tx) => {
      // STEP 1: Read all documents FIRST (all reads must happen before writes)
      const accountRef = doc(db, 'accounts', payInData.accountId);
      const accountDoc = await tx.get(accountRef);

      let customerDoc = null;
      let customerRef = null;
      if (payInData.customerId) {
        customerRef = doc(db, 'customers', payInData.customerId);
        customerDoc = await tx.get(customerRef);
      }

      // STEP 2: Now do all writes (pay-in document, account update, and customer update)
      const payInRef = doc(collection(db, 'payIns'));
      tx.set(payInRef, payIn);

      // Update account balance
      if (accountDoc.exists()) {
        tx.update(accountRef, {
          currentBalance: increment(payInData.amount),
          updatedAt: Timestamp.now(),
        });
      }

      // Update customer balance if customer is linked
      // If customer has no debt (balance >= 0), payment creates credit (negative balance = company owes customer)
      if (customerDoc?.exists() && customerRef) {
        const customer = customerDoc.data() as Customer;
        const currentBalance = customer.currentBalance || 0;
        
        // If customer has no debt (balance >= 0), payment creates credit (negative balance)
        // If customer has debt (balance < 0), payment reduces debt
        const newBalance = currentBalance - payInData.amount;
        
        tx.update(customerRef, {
          currentBalance: newBalance,
          updatedAt: Timestamp.now(),
        });
      }

      return payInRef.id;
    });

    return payInId;
  } catch (error) {
    console.error('Error creating pay-in:', error);
    throw error;
  }
};

/**
 * Get pay-in by ID
 */
export const getPayIn = async (payInId: string): Promise<PayIn | null> => {
  try {
    const payInDoc = await getDoc(doc(db, 'payIns', payInId));
    if (payInDoc.exists()) {
      return { id: payInDoc.id, ...payInDoc.data() } as PayIn;
    }
    return null;
  } catch (error) {
    console.error('Error getting pay-in:', error);
    return null;
  }
};

/**
 * Get pay-ins for a company/branch
 */
export const getPayIns = async (
  companyId: string,
  branchId?: string,
  accountId?: string,
  startDate?: Date,
  endDate?: Date,
  limitCount: number = 100
): Promise<PayIn[]> => {
  try {
    const payInsRef = collection(db, 'payIns');
    let q = query(
      payInsRef,
      where('companyId', '==', companyId),
      orderBy('date', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        payInsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('date', 'desc'),
        limit(limitCount)
      );
    }

    if (accountId) {
      const baseQuery = branchId
        ? query(
            payInsRef,
            where('companyId', '==', companyId),
            where('branchId', '==', branchId),
            where('accountId', '==', accountId)
          )
        : query(
            payInsRef,
            where('companyId', '==', companyId),
            where('accountId', '==', accountId)
          );
      q = query(baseQuery, orderBy('date', 'desc'), limit(limitCount));
    }

    if (startDate && endDate) {
      const baseQuery = accountId
        ? query(
            payInsRef,
            where('companyId', '==', companyId),
            where('accountId', '==', accountId),
            where('date', '>=', Timestamp.fromDate(startDate)),
            where('date', '<=', Timestamp.fromDate(endDate))
          )
        : query(
            payInsRef,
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
    })) as PayIn[];
  } catch (error) {
    console.error('Error getting pay-ins:', error);
    return [];
  }
};

/**
 * Auto-create pay-in from sale transaction
 */
export const createPayInFromSale = async (
  transactionId: string,
  companyId: string,
  branchId: string,
  accountId: string,
  amount: number,
  paymentMethod: PaymentMethod,
  receivedBy: string
): Promise<string> => {
  try {
    const payInData: Omit<PayIn, 'id' | 'payInNumber' | 'createdAt' | 'updatedAt'> = {
      companyId,
      branchId,
      accountId,
      amount,
      date: Timestamp.now(),
      paymentMethod,
      reference: transactionId,
      source: 'sale',
      sourceId: transactionId,
      description: `Sale transaction ${transactionId}`,
      receivedBy,
    };

    return await createPayIn(payInData);
  } catch (error) {
    console.error('Error creating pay-in from sale:', error);
    throw error;
  }
};

