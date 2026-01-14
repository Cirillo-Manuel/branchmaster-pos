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
import { Customer } from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';
import { capitalizePartyName, capitalizeAddress, capitalizeCity } from '@/lib/utils/capitalize';

// Get customer by ID
export const getCustomer = async (customerId: string): Promise<Customer | null> => {
  try {
    const customerDoc = await getDoc(doc(db, 'customers', customerId));
    if (customerDoc.exists()) {
      return { id: customerDoc.id, ...customerDoc.data() } as Customer;
    }
    return null;
  } catch (error) {
    console.error('Error getting customer:', error);
    return null;
  }
};

// Get customers for a company/branch
export const getCustomers = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<Customer[]> => {
  try {
    const customersRef = collection(db, 'customers');
    let q = query(
      customersRef,
      where('companyId', '==', companyId),
      orderBy('name', 'asc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        customersRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('name', 'asc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Customer[];
  } catch (error) {
    console.error('Error getting customers:', error);
    return [];
  }
};

// Search customers
export const searchCustomers = async (
  companyId: string,
  searchTerm: string,
  branchId?: string,
  limitCount: number = 50
): Promise<Customer[]> => {
  try {
    const customers = await getCustomers(companyId, branchId, limitCount * 2);
    const term = searchTerm.toLowerCase();
    
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(term) ||
          c.phone.includes(term) ||
          c.email?.toLowerCase().includes(term)
      )
      .slice(0, limitCount);
  } catch (error) {
    console.error('Error searching customers:', error);
    return [];
  }
};

// Create customer
export const createCustomer = async (
  customerData: Omit<Customer, 'id' | 'currentBalance' | 'loyaltyPoints' | 'createdAt' | 'updatedAt'>,
  openingBalance?: number
): Promise<string> => {
  try {
    // Filter out undefined values (Firestore doesn't allow undefined)
    const cleanCustomerData: any = {
      companyId: customerData.companyId,
      name: capitalizePartyName(customerData.name),
      phone: customerData.phone,
      isActive: customerData.isActive ?? true,
      currentBalance: openingBalance || 0,
      loyaltyPoints: 0,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    // Only include optional fields if they have values
    if (customerData.branchId !== undefined) {
      cleanCustomerData.branchId = customerData.branchId;
    }
    if (customerData.email) {
      cleanCustomerData.email = customerData.email;
    }
    if (customerData.address) {
      cleanCustomerData.address = capitalizeAddress(customerData.address);
    }
    if (customerData.taxId) {
      cleanCustomerData.taxId = customerData.taxId;
    }
    if (customerData.creditLimit !== undefined) {
      cleanCustomerData.creditLimit = customerData.creditLimit;
    }
    if (customerData.tags && customerData.tags.length > 0) {
      cleanCustomerData.tags = customerData.tags;
    }
    if (customerData.notes) {
      cleanCustomerData.notes = customerData.notes;
    }

    const customerRef = doc(collection(db, 'customers'));
    await setDoc(customerRef, cleanCustomerData);
    return customerRef.id;
  } catch (error) {
    console.error('Error creating customer:', error);
    
    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'create',
        collection: 'customers',
        data: customerData,
      });
    }
    
    throw error;
  }
};

// Update customer
export const updateCustomer = async (
  customerId: string,
  updates: Partial<Customer>
): Promise<void> => {
  try {
    // Capitalize name-related fields if they're being updated
    const capitalizedUpdates: Partial<Customer> = { ...updates };
    if (updates.name !== undefined) {
      capitalizedUpdates.name = capitalizePartyName(updates.name);
    }
    if (updates.address !== undefined && updates.address !== null) {
      capitalizedUpdates.address = capitalizeAddress(updates.address);
    }

    const customerRef = doc(db, 'customers', customerId);
    await updateDoc(customerRef, {
      ...capitalizedUpdates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating customer:', error);
    
    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'customers',
        docId: customerId,
        data: updates,
      });
    }
    
    throw error;
  }
};

// Update customer balance (for credit sales)
export const updateCustomerBalance = async (
  customerId: string,
  amount: number
): Promise<void> => {
  try {
    const customerRef = doc(db, 'customers', customerId);
    const customerDoc = await getDoc(customerRef);
    
    if (!customerDoc.exists()) {
      throw new Error('Customer not found');
    }

    const currentBalance = customerDoc.data().currentBalance || 0;
    const newBalance = currentBalance + amount;

    await updateDoc(customerRef, {
      currentBalance: newBalance,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating customer balance:', error);
    throw error;
  }
};

// Update loyalty points
export const updateLoyaltyPoints = async (
  customerId: string,
  points: number
): Promise<void> => {
  try {
    const customerRef = doc(db, 'customers', customerId);
    const customerDoc = await getDoc(customerRef);
    
    if (!customerDoc.exists()) {
      throw new Error('Customer not found');
    }

    const currentPoints = customerDoc.data().loyaltyPoints || 0;
    const newPoints = Math.max(0, currentPoints + points); // Prevent negative points

    await updateDoc(customerRef, {
      loyaltyPoints: newPoints,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating loyalty points:', error);
    throw error;
  }
};

