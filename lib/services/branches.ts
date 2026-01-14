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
  Timestamp,
  runTransaction,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Branch, PaymentMethod } from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';
import { canAddBranch } from './subscription';

// Get branch by ID
export const getBranch = async (branchId: string): Promise<Branch | null> => {
  try {
    const branchDoc = await getDoc(doc(db, 'branches', branchId));
    if (branchDoc.exists()) {
      return { id: branchDoc.id, ...branchDoc.data() } as Branch;
    }
    return null;
  } catch (error) {
    console.error('Error getting branch:', error);
    return null;
  }
};

// Get all branches for a company
export const getCompanyBranches = async (companyId: string): Promise<Branch[]> => {
  try {
    const branchesRef = collection(db, 'branches');
    // Query without orderBy to avoid requiring an index
    // We'll sort in memory instead
    const q = query(
      branchesRef,
      where('companyId', '==', companyId),
      where('isActive', '==', true)
    );

    const snapshot = await getDocs(q);
    const branches = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Branch[];
    
    // Sort by name in memory
    return branches.sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    console.error('Error getting company branches:', error);
    return [];
  }
};

// Get branches excluding a specific branch (useful for transfers)
export const getOtherBranches = async (
  companyId: string,
  excludeBranchId: string
): Promise<Branch[]> => {
  try {
    const branches = await getCompanyBranches(companyId);
    return branches.filter((branch) => branch.id !== excludeBranchId);
  } catch (error) {
    console.error('Error getting other branches:', error);
    return [];
  }
};

// Create a new branch
export const createBranch = async (
  branchData: Omit<Branch, 'id' | 'createdAt' | 'updatedAt'>,
  skipLimitCheck: boolean = false
): Promise<string> => {
  try {
    // Check subscription limits (skip for first/default branch during signup)
    if (!skipLimitCheck) {
      const canAdd = await canAddBranch(branchData.companyId);
      if (!canAdd) {
        throw new Error('Branch limit reached. Please upgrade your subscription to add more branches.');
      }
    }

    // Check if branch code already exists for this company
    // Skip this check during signup (skipLimitCheck = true) to avoid permission issues
    // The first branch code 'MAIN' is always unique for a new company
    if (!skipLimitCheck) {
      const branchesRef = collection(db, 'branches');
      const codeQuery = query(
        branchesRef,
        where('companyId', '==', branchData.companyId),
        where('code', '==', branchData.code)
      );
      const codeSnapshot = await getDocs(codeQuery);
      
      if (!codeSnapshot.empty) {
        throw new Error('Branch code already exists for this company');
      }
    }

    const now = Timestamp.now();
    
    // Remove undefined values from branchData (Firestore doesn't allow undefined)
    const cleanBranchData: any = {};
    Object.keys(branchData).forEach((key) => {
      const value = (branchData as any)[key];
      if (value !== undefined) {
        // If it's an object (like settings), also clean nested undefined values
        if (typeof value === 'object' && value !== null && !(value instanceof Date) && !(value.constructor?.name === 'Timestamp')) {
          const cleanNested: any = {};
          Object.keys(value).forEach((nestedKey) => {
            const nestedValue = value[nestedKey];
            if (nestedValue !== undefined) {
              cleanNested[nestedKey] = nestedValue;
            }
          });
          cleanBranchData[key] = cleanNested;
        } else {
          cleanBranchData[key] = value;
        }
      }
    });
    
    const branch: Omit<Branch, 'id'> = {
      ...cleanBranchData,
      createdAt: now,
      updatedAt: now,
    };

    const branchRef = doc(collection(db, 'branches'));
    await setDoc(branchRef, branch);
    const branchId = branchRef.id;

    // Create inventory entries with 0 quantity for all existing products
    // Run in background - don't block branch creation
    setTimeout(async () => {
      try {
        const { getCompanyProducts } = await import('@/lib/services/products');
        const products = await getCompanyProducts(branchData.companyId, false, 1000);
        
        if (products.length > 0) {
          const batch = writeBatch(db);
          const now = Timestamp.now();
          
          for (const product of products) {
            const inventoryId = `${branchData.companyId}_${branchId}_${product.id}`;
            const inventoryRef = doc(db, 'inventory', inventoryId);
            
            // Check if inventory already exists (shouldn't, but just in case)
            const inventoryDoc = await getDoc(inventoryRef);
            if (!inventoryDoc.exists()) {
              batch.set(inventoryRef, {
                companyId: branchData.companyId,
                branchId: branchId,
                productId: product.id,
                quantity: 0, // New branch starts with 0 stock for all items
                reservedQuantity: 0,
                reorderLevel: 10, // Default
                reorderQuantity: 20, // Default
                lastUpdated: now,
              });
            }
          }
          
          if (products.length > 0) {
            await batch.commit();
          }
        }
      } catch (error) {
        console.error('Error creating inventory entries for new branch:', error);
        // Don't throw - this is a background operation
      }
    }, 100);

    // Update multi-branch status if this is the second branch
    // Run in background - don't block branch creation
    setTimeout(async () => {
      try {
        const { updateMultiBranchStatus } = await import('@/lib/utils/multi-branch');
        await updateMultiBranchStatus(branchData.companyId);
      } catch (error) {
        console.error('Error updating multi-branch status:', error);
      }
    }, 200);

    return branchId;
  } catch (error: any) {
    console.error('Error creating branch:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'create',
        collection: 'branches',
        data: branchData,
      });
    }

    throw error;
  }
};

// Update branch
export const updateBranch = async (
  branchId: string,
  updates: Partial<Omit<Branch, 'id' | 'companyId' | 'createdAt'>>
): Promise<void> => {
  try {
    const branchRef = doc(db, 'branches', branchId);
    
    // If code is being updated, check for duplicates
    if (updates.code) {
      const branch = await getBranch(branchId);
      if (branch) {
        const branchesRef = collection(db, 'branches');
        const codeQuery = query(
          branchesRef,
          where('companyId', '==', branch.companyId),
          where('code', '==', updates.code)
        );
        const codeSnapshot = await getDocs(codeQuery);
        
        const duplicate = codeSnapshot.docs.find(doc => doc.id !== branchId);
        if (duplicate) {
          throw new Error('Branch code already exists for this company');
        }
      }
    }

    await updateDoc(branchRef, {
      ...updates,
      updatedAt: Timestamp.now(),
    });
  } catch (error: any) {
    console.error('Error updating branch:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'branches',
        docId: branchId,
        data: updates,
      });
    }

    throw error;
  }
};

// Delete branch (soft delete by setting isActive to false)
export const deleteBranch = async (branchId: string): Promise<void> => {
  try {
    // Get branch to get companyId before deleting
    const branch = await getBranch(branchId);
    if (!branch) {
      throw new Error('Branch not found');
    }

    await updateBranch(branchId, { isActive: false });

    // Update multi-branch status if needed
    // Run in background - don't block branch deletion
    setTimeout(async () => {
      try {
        const { updateMultiBranchStatus } = await import('@/lib/utils/multi-branch');
        await updateMultiBranchStatus(branch.companyId);
      } catch (error) {
        console.error('Error updating multi-branch status:', error);
      }
    }, 100);
  } catch (error) {
    console.error('Error deleting branch:', error);
    throw error;
  }
};
