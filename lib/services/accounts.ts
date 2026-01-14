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
import { Account } from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';

/**
 * Create a new account
 */
export const createAccount = async (
  accountData: Omit<Account, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  try {
    // Filter out undefined values (Firestore doesn't allow undefined)
    const cleanAccountData: any = {
      companyId: accountData.companyId,
      name: accountData.name,
      type: accountData.type,
      currency: accountData.currency,
      isActive: accountData.isActive ?? true,
      useInPOS: accountData.useInPOS ?? false,
      currentBalance: 0,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Only include optional fields if they have values
    if (accountData.branchId !== undefined) {
      cleanAccountData.branchId = accountData.branchId;
    }
    if (accountData.accountNumber) {
      cleanAccountData.accountNumber = accountData.accountNumber;
    }
    if (accountData.bankName) {
      cleanAccountData.bankName = accountData.bankName;
    }
    if (accountData.notes) {
      cleanAccountData.notes = accountData.notes;
    }

    const accountRef = doc(collection(db, 'accounts'));
    await setDoc(accountRef, cleanAccountData);
    return accountRef.id;
  } catch (error) {
    console.error('Error creating account:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'create',
        collection: 'accounts',
        data: accountData,
      });
    }

    throw error;
  }
};

/**
 * Get account by ID
 */
export const getAccount = async (accountId: string): Promise<Account | null> => {
  try {
    const accountDoc = await getDoc(doc(db, 'accounts', accountId));
    if (accountDoc.exists()) {
      return { id: accountDoc.id, ...accountDoc.data() } as Account;
    }
    return null;
  } catch (error) {
    console.error('Error getting account:', error);
    return null;
  }
};

/**
 * Get all accounts for a company/branch
 */
export const getAccounts = async (
  companyId: string,
  branchId?: string,
  includeInactive: boolean = false
): Promise<Account[]> => {
  try {
    const accountsRef = collection(db, 'accounts');
    let q = query(
      accountsRef,
      where('companyId', '==', companyId),
      orderBy('name', 'asc')
    );

    if (branchId) {
      q = query(
        accountsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('name', 'asc')
      );
    } else {
      // Get company-wide accounts (branchId is null)
      q = query(
        accountsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', null),
        orderBy('name', 'asc')
      );
    }

    const snapshot = await getDocs(q);
    let accounts = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Account[];

    if (!includeInactive) {
      accounts = accounts.filter((a) => a.isActive);
    }

    return accounts;
  } catch (error) {
    console.error('Error getting accounts:', error);
    return [];
  }
};

/**
 * Get POS-enabled accounts for a company/branch
 */
export const getPOSAccounts = async (
  companyId: string,
  branchId?: string
): Promise<Account[]> => {
  try {
    // Get both company-wide and branch-specific accounts
    const [companyAccounts, branchAccounts] = await Promise.all([
      getAccounts(companyId, undefined, false), // Company-wide accounts
      branchId ? getAccounts(companyId, branchId, false) : [], // Branch-specific accounts
    ]);

    // Combine and filter for POS-enabled accounts
    const allAccounts = [...companyAccounts, ...branchAccounts];
    const posAccounts = allAccounts.filter(
      (account) => account.useInPOS === true && account.isActive === true
    );

    // Sort by name
    posAccounts.sort((a, b) => a.name.localeCompare(b.name));

    return posAccounts;
  } catch (error) {
    console.error('Error getting POS accounts:', error);
    return [];
  }
};

/**
 * Update account
 */
export const updateAccount = async (
  accountId: string,
  updates: Partial<Account>
): Promise<void> => {
  try {
    // Remove fields that shouldn't be updated
    const { id, currentBalance, createdAt, ...updateableFields } = updates;
    
    // Filter out undefined values (Firestore doesn't allow undefined)
    const cleanUpdates: any = {};
    Object.keys(updateableFields).forEach((key) => {
      const value = (updateableFields as any)[key];
      if (value !== undefined) {
        cleanUpdates[key] = value;
      }
    });

    const accountRef = doc(db, 'accounts', accountId);
    await updateDoc(accountRef, {
      ...cleanUpdates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating account:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'accounts',
        docId: accountId,
        data: updates,
      });
    }

    throw error;
  }
};

/**
 * Update account balance
 */
export const updateAccountBalance = async (
  accountId: string,
  amount: number,
  operation: 'add' | 'subtract'
): Promise<void> => {
  try {
    const accountRef = doc(db, 'accounts', accountId);
    const accountDoc = await getDoc(accountRef);

    if (!accountDoc.exists()) {
      throw new Error('Account not found');
    }

    await runTransaction(db, async (tx) => {
      const account = accountDoc.data() as Account;
      const newBalance =
        operation === 'add'
          ? account.currentBalance + amount
          : account.currentBalance - amount;

      tx.update(accountRef, {
        currentBalance: newBalance,
        updatedAt: Timestamp.now(),
      });
    });
  } catch (error) {
    console.error('Error updating account balance:', error);
    throw error;
  }
};


