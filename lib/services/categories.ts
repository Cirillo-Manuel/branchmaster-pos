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
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Category } from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';

// Get category by ID
export const getCategory = async (categoryId: string): Promise<Category | null> => {
  try {
    const categoryDoc = await getDoc(doc(db, 'categories', categoryId));
    if (categoryDoc.exists()) {
      return { id: categoryDoc.id, ...categoryDoc.data() } as Category;
    }
    return null;
  } catch (error) {
    console.error('Error getting category:', error);
    return null;
  }
};

// Get all categories for a company
export const getCompanyCategories = async (companyId: string, includeInactive: boolean = false): Promise<Category[]> => {
  try {
    const categoriesRef = collection(db, 'categories');
    let q = query(
      categoriesRef,
      where('companyId', '==', companyId),
      orderBy('name', 'asc')
    );

    const snapshot = await getDocs(q);
    let categories = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Category[];

    if (!includeInactive) {
      categories = categories.filter((c) => c.isActive);
    }

    return categories;
  } catch (error) {
    console.error('Error getting company categories:', error);
    return [];
  }
};

// Create a new category
export const createCategory = async (
  categoryData: Omit<Category, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  try {
    // Check if category name already exists for this company
    const categoriesRef = collection(db, 'categories');
    const nameQuery = query(
      categoriesRef,
      where('companyId', '==', categoryData.companyId),
      where('name', '==', categoryData.name.trim())
    );
    const nameSnapshot = await getDocs(nameQuery);
    
    if (!nameSnapshot.empty) {
      throw new Error('Category name already exists for this company');
    }

    const now = Timestamp.now();
    
    // Remove undefined values from categoryData (Firestore doesn't allow undefined)
    const cleanCategoryData: any = {};
    Object.keys(categoryData).forEach((key) => {
      const value = (categoryData as any)[key];
      if (value !== undefined) {
        cleanCategoryData[key] = value;
      }
    });
    
    const category: Omit<Category, 'id'> = {
      ...cleanCategoryData,
      name: categoryData.name.trim(),
      createdAt: now,
      updatedAt: now,
    };

    const categoryRef = doc(collection(db, 'categories'));
    await setDoc(categoryRef, category);

    return categoryRef.id;
  } catch (error: any) {
    console.error('Error creating category:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'create',
        collection: 'categories',
        data: categoryData,
      });
    }

    throw error;
  }
};

// Update category
export const updateCategory = async (
  categoryId: string,
  updates: Partial<Omit<Category, 'id' | 'companyId' | 'createdAt'>>
): Promise<void> => {
  try {
    const categoryRef = doc(db, 'categories', categoryId);
    
    // If name is being updated, check for duplicates
    if (updates.name) {
      const category = await getCategory(categoryId);
      if (category) {
        const categoriesRef = collection(db, 'categories');
        const nameQuery = query(
          categoriesRef,
          where('companyId', '==', category.companyId),
          where('name', '==', updates.name.trim())
        );
        const nameSnapshot = await getDocs(nameQuery);
        
        const duplicate = nameSnapshot.docs.find(doc => doc.id !== categoryId);
        if (duplicate) {
          throw new Error('Category name already exists for this company');
        }
      }
    }

    // Clean updates to remove undefined values
    const cleanUpdates: any = {};
    Object.keys(updates).forEach((key) => {
      const value = (updates as any)[key];
      if (value !== undefined) {
        cleanUpdates[key] = key === 'name' && typeof value === 'string' ? value.trim() : value;
      }
    });

    await updateDoc(categoryRef, {
      ...cleanUpdates,
      updatedAt: Timestamp.now(),
    });
  } catch (error: any) {
    console.error('Error updating category:', error);

    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'categories',
        docId: categoryId,
        data: updates,
      });
    }

    throw error;
  }
};

// Delete category (soft delete by setting isActive to false)
export const deleteCategory = async (categoryId: string): Promise<void> => {
  try {
    await updateCategory(categoryId, { isActive: false });
  } catch (error) {
    console.error('Error deleting category:', error);
    throw error;
  }
};

