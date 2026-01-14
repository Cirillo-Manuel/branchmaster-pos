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
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Product, ProductBranchOverride } from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';
import { capitalizeItemName, capitalizeCategory, capitalizeBrand, capitalizeDescription } from '@/lib/utils/capitalize';

// Get product by ID
export const getProduct = async (productId: string): Promise<Product | null> => {
  try {
    const productDoc = await getDoc(doc(db, 'products', productId));
    if (productDoc.exists()) {
      return { id: productDoc.id, ...productDoc.data() } as Product;
    }
    return null;
  } catch (error) {
    console.error('Error getting product:', error);
    return null;
  }
};

// Get all products for a company
export const getCompanyProducts = async (
  companyId: string,
  includeInactive: boolean = false,
  limitCount: number = 100
): Promise<Product[]> => {
  try {
    const productsRef = collection(db, 'products');
    let q = query(
      productsRef,
      where('companyId', '==', companyId),
      orderBy('name', 'asc'),
      limit(limitCount)
    );

    const snapshot = await getDocs(q);
    let products = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Product[];

    if (!includeInactive) {
      products = products.filter((p) => p.isActive);
    }

    return products;
  } catch (error) {
    console.error('Error getting company products:', error);
    return [];
  }
};

// Search products
export const searchProducts = async (
  companyId: string,
  searchTerm: string,
  limitCount: number = 50
): Promise<Product[]> => {
  try {
    // Firestore doesn't support full-text search natively
    // This is a basic implementation - for production, consider Algolia or similar
    const products = await getCompanyProducts(companyId, false, limitCount * 2);
    
    const term = searchTerm.toLowerCase();
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.sku.toLowerCase().includes(term) ||
          p.barcode?.toLowerCase().includes(term) ||
          p.description?.toLowerCase().includes(term)
      )
      .slice(0, limitCount);
  } catch (error) {
    console.error('Error searching products:', error);
    return [];
  }
};

// Get product with branch override pricing
export const getProductWithPricing = async (
  companyId: string,
  branchId: string,
  productId: string
): Promise<{
  product: Product;
  override?: ProductBranchOverride;
  effectivePrice: number;
  effectiveWholesalePrice?: number;
}> => {
  const product = await getProduct(productId);
  
  if (!product) {
    throw new Error('Product not found');
  }

  // Check for branch override
  const overrideId = `${companyId}_${branchId}_${productId}`;
  const overrideDoc = await getDoc(doc(db, 'productBranchOverrides', overrideId));
  
  const override = overrideDoc.exists()
    ? ({ id: overrideDoc.id, ...overrideDoc.data() } as ProductBranchOverride)
    : undefined;

  return {
    product,
    override,
    effectivePrice: override?.sellingPrice ?? product.sellingPrice,
    effectiveWholesalePrice: override?.wholesalePrice ?? product.wholesalePrice,
  };
};

// Create product
export const createProduct = async (
  productData: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>,
  openingStock?: Array<{ branchId: string; quantity: number }>
): Promise<string> => {
  try {
    // Capitalize name-related fields and remove undefined values (Firestore doesn't allow undefined)
    const cleanProductData: any = {
      companyId: productData.companyId,
      name: capitalizeItemName(productData.name),
      sku: productData.sku,
      category: capitalizeCategory(productData.category),
      unit: productData.unit,
      taxType: productData.taxType,
      pricingType: productData.pricingType,
      costPrice: productData.costPrice,
      sellingPrice: productData.sellingPrice,
      trackBatch: productData.trackBatch,
      trackSerial: productData.trackSerial,
      isActive: productData.isActive,
    };

    // Only include optional fields if they have values
    if (productData.barcode) {
      cleanProductData.barcode = productData.barcode;
    }
    if (productData.description) {
      cleanProductData.description = capitalizeDescription(productData.description);
    }
    if (productData.brand) {
      cleanProductData.brand = capitalizeBrand(productData.brand);
    }
    if (productData.wholesalePrice !== undefined) {
      cleanProductData.wholesalePrice = productData.wholesalePrice;
    }
    if (productData.minSellingPrice !== undefined) {
      cleanProductData.minSellingPrice = productData.minSellingPrice;
    }

    const product: Omit<Product, 'id'> = {
      ...cleanProductData,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const productRef = doc(collection(db, 'products'));
    await setDoc(productRef, product);
    const productId = productRef.id;

    // Create inventory entries for branches with opening stock (allow negative or zero)
    if (openingStock && openingStock.length > 0) {
      const batch = writeBatch(db);

      for (const stock of openingStock) {
        // Allow negative, zero, or positive stock levels
        const inventoryId = `${productData.companyId}_${stock.branchId}_${productId}`;
        const inventoryRef = doc(db, 'inventory', inventoryId);
        
        batch.set(inventoryRef, {
          companyId: productData.companyId,
          branchId: stock.branchId,
          productId: productId,
          quantity: stock.quantity, // Can be negative, zero, or positive
          reservedQuantity: 0,
          reorderLevel: 10, // Default, can be updated later
          reorderQuantity: 20, // Default, can be updated later
          lastUpdated: Timestamp.now(),
        });
      }

      await batch.commit();
    }

    return productId;
  } catch (error) {
    console.error('Error creating product:', error);
    
    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'create',
        collection: 'products',
        data: productData,
      });
    }
    
    throw error;
  }
};

// Update product
export const updateProduct = async (
  productId: string,
  updates: Partial<Product>
): Promise<void> => {
  try {
    // Capitalize name-related fields if they're being updated and remove undefined values
    const cleanUpdates: any = {};
    
    Object.keys(updates).forEach((key) => {
      const value = (updates as any)[key];
      if (value !== undefined) {
        // Capitalize specific fields
        if (key === 'name') {
          cleanUpdates[key] = capitalizeItemName(value);
        } else if (key === 'category') {
          cleanUpdates[key] = capitalizeCategory(value);
        } else if (key === 'brand' && value !== null) {
          cleanUpdates[key] = capitalizeBrand(value);
        } else if (key === 'description' && value !== null) {
          cleanUpdates[key] = capitalizeDescription(value);
        } else {
          cleanUpdates[key] = value;
        }
      }
    });

    const productRef = doc(db, 'products', productId);
    await updateDoc(productRef, {
      ...cleanUpdates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating product:', error);
    
    if (!navigator.onLine) {
      await offlineSyncManager.queueOperation({
        type: 'update',
        collection: 'products',
        docId: productId,
        data: updates,
      });
    }
    
    throw error;
  }
};

// Create or update branch override
export const setBranchOverride = async (
  override: Omit<ProductBranchOverride, 'id'>
): Promise<void> => {
  try {
    const overrideId = `${override.companyId}_${override.branchId}_${override.productId}`;
    const overrideRef = doc(db, 'productBranchOverrides', overrideId);
    await setDoc(overrideRef, override, { merge: true });
  } catch (error) {
    console.error('Error setting branch override:', error);
    throw error;
  }
};

