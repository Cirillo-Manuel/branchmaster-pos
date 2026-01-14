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
import { Supplier } from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';
import { capitalizePartyName, capitalizeAddress, capitalizeCity } from '@/lib/utils/capitalize';

// Get supplier by ID
export const getSupplier = async (supplierId: string): Promise<Supplier | null> => {
  try {
    const supplierDoc = await getDoc(doc(db, 'suppliers', supplierId));
    if (supplierDoc.exists()) {
      return { id: supplierDoc.id, ...supplierDoc.data() } as Supplier;
    }
    return null;
  } catch (error) {
    console.error('Error getting supplier:', error);
    return null;
  }
};

// Get suppliers for a company
export const getSuppliers = async (
  companyId: string,
  limitCount: number = 100
): Promise<Supplier[]> => {
  try {
    const suppliersRef = collection(db, 'suppliers');
    const q = query(
      suppliersRef,
      where('companyId', '==', companyId),
      where('isActive', '==', true),
      orderBy('name', 'asc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Supplier[];
  } catch (error) {
    console.error('Error getting suppliers:', error);
    return [];
  }
};

// Search suppliers
export const searchSuppliers = async (
  companyId: string,
  searchTerm: string,
  limitCount: number = 50
): Promise<Supplier[]> => {
  try {
    const suppliers = await getSuppliers(companyId, limitCount * 2);
    const term = searchTerm.toLowerCase();
    
    return suppliers
      .filter(
        (s) =>
          s.name.toLowerCase().includes(term) ||
          s.phone.includes(term) ||
          s.email?.toLowerCase().includes(term) ||
          s.contactPerson?.toLowerCase().includes(term)
      )
      .slice(0, limitCount);
  } catch (error) {
    console.error('Error searching suppliers:', error);
    return [];
  }
};

// Create supplier
export const createSupplier = async (
  supplierData: Omit<Supplier, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'>,
  openingBalance?: number
): Promise<string> => {
  try {
    // Capitalize name-related fields
    const supplier: Omit<Supplier, 'id'> = {
      ...supplierData,
      name: capitalizePartyName(supplierData.name),
      contactPerson: supplierData.contactPerson ? capitalizePartyName(supplierData.contactPerson) : undefined,
      address: supplierData.address ? capitalizeAddress(supplierData.address) : undefined,
      currentBalance: openingBalance || 0,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const supplierRef = doc(collection(db, 'suppliers'));
    await setDoc(supplierRef, supplier);
    return supplierRef.id;
  } catch (error) {
    console.error('Error creating supplier:', error);
    
    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'create',
        collection: 'suppliers',
        data: supplierData,
      });
    }
    
    throw error;
  }
};

// Update supplier
export const updateSupplier = async (
  supplierId: string,
  updates: Partial<Supplier>
): Promise<void> => {
  try {
    // Capitalize name-related fields if they're being updated
    const capitalizedUpdates: Partial<Supplier> = { ...updates };
    if (updates.name !== undefined) {
      capitalizedUpdates.name = capitalizePartyName(updates.name);
    }
    if (updates.contactPerson !== undefined && updates.contactPerson !== null) {
      capitalizedUpdates.contactPerson = capitalizePartyName(updates.contactPerson);
    }
    if (updates.address !== undefined && updates.address !== null) {
      capitalizedUpdates.address = capitalizeAddress(updates.address);
    }

    const supplierRef = doc(db, 'suppliers', supplierId);
    await updateDoc(supplierRef, {
      ...capitalizedUpdates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating supplier:', error);
    
    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'suppliers',
        docId: supplierId,
        data: updates,
      });
    }
    
    throw error;
  }
};

