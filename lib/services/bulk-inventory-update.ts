/**
 * Bulk Inventory Update Service
 * Handles bulk updates of inventory quantities
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  writeBatch,
  runTransaction,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Inventory, StockMovement, StockMovementType, Product, TaxType, PricingType } from '@/types';
import { offlineSyncManager } from '@/lib/utils/offline-sync';
import { capitalizeItemName, capitalizeCategory, capitalizeBrand, capitalizeDescription } from '@/lib/utils/capitalize';

export interface BulkUpdateItem {
  productId: string;
  // Product fields (original values)
  productName: string;
  sku: string;
  barcode?: string;
  description?: string;
  category: string;
  brand?: string;
  unit: string;
  taxType: TaxType;
  pricingType: PricingType;
  costPrice: number;
  sellingPrice: number;
  wholesalePrice?: number;
  minSellingPrice?: number;
  isActive: boolean;
  // Editable fields (new values)
  newName?: string;
  newSku?: string;
  newBarcode?: string;
  newDescription?: string;
  newCategory?: string;
  newBrand?: string;
  newUnit?: string;
  newTaxType?: TaxType;
  newPricingType?: PricingType;
  newCostPrice?: number;
  newSellingPrice?: number;
  newWholesalePrice?: number;
  newMinSellingPrice?: number;
  newIsActive?: boolean;
}

export interface BulkUpdateResult {
  success: boolean;
  updated: number;
  failed: number;
  errors: Array<{ productId: string; productName: string; error: string }>;
  productsUpdated: number;
}

/**
 * Bulk update products at company level
 * Updates multiple products at once (no inventory updates)
 */
export const bulkUpdateProducts = async (
  companyId: string,
  updates: BulkUpdateItem[],
  reason?: string,
  userId?: string
): Promise<BulkUpdateResult> => {
  const result: BulkUpdateResult = {
    success: true,
    updated: 0,
    failed: 0,
    errors: [],
    productsUpdated: 0,
  };

  // Filter out items with no changes
  const itemsToUpdate = updates.filter((item) => {
    const hasProductChanges = 
      (item.newName !== undefined && item.newName !== item.productName) ||
      (item.newSku !== undefined && item.newSku !== item.sku) ||
      (item.newBarcode !== undefined && item.newBarcode !== item.barcode) ||
      (item.newDescription !== undefined && item.newDescription !== item.description) ||
      (item.newCategory !== undefined && item.newCategory !== item.category) ||
      (item.newBrand !== undefined && item.newBrand !== item.brand) ||
      (item.newUnit !== undefined && item.newUnit !== item.unit) ||
      (item.newTaxType !== undefined && item.newTaxType !== item.taxType) ||
      (item.newPricingType !== undefined && item.newPricingType !== item.pricingType) ||
      (item.newCostPrice !== undefined && item.newCostPrice !== item.costPrice) ||
      (item.newSellingPrice !== undefined && item.newSellingPrice !== item.sellingPrice) ||
      (item.newWholesalePrice !== undefined && item.newWholesalePrice !== item.wholesalePrice) ||
      (item.newMinSellingPrice !== undefined && item.newMinSellingPrice !== item.minSellingPrice) ||
      (item.newIsActive !== undefined && item.newIsActive !== item.isActive);
    
    return hasProductChanges;
  });

  if (itemsToUpdate.length === 0) {
    return result;
  }

  try {
    // Use transaction to ensure atomicity
    await runTransaction(db, async (tx) => {
      const batch = writeBatch(db);
      const productData: Array<{ ref: any; item: BulkUpdateItem; doc: any }> = [];

      // STEP 1: Read all product documents FIRST (all reads must happen before writes)
      for (const item of itemsToUpdate) {
        // Read product document
        const productRef = doc(db, 'products', item.productId);
        const productDoc = await tx.get(productRef);
        productData.push({ ref: productRef, item, doc: productDoc });
      }

      // STEP 2: Update products
      for (const { ref, item, doc: productDoc } of productData) {
        try {
          if (!productDoc.exists()) {
            throw new Error(`Product ${item.productId} not found`);
          }

          const productUpdates: any = {};
          
          // Build product updates
          if (item.newName !== undefined && item.newName !== item.productName) {
            productUpdates.name = capitalizeItemName(item.newName);
          }
          if (item.newSku !== undefined && item.newSku !== item.sku) {
            productUpdates.sku = item.newSku;
          }
          if (item.newBarcode !== undefined && item.newBarcode !== item.barcode) {
            productUpdates.barcode = item.newBarcode || null;
          }
          if (item.newDescription !== undefined && item.newDescription !== item.description) {
            productUpdates.description = item.newDescription ? capitalizeDescription(item.newDescription) : null;
          }
          if (item.newCategory !== undefined && item.newCategory !== item.category) {
            productUpdates.category = capitalizeCategory(item.newCategory);
          }
          if (item.newBrand !== undefined && item.newBrand !== item.brand) {
            productUpdates.brand = item.newBrand ? capitalizeBrand(item.newBrand) : null;
          }
          if (item.newUnit !== undefined && item.newUnit !== item.unit) {
            productUpdates.unit = item.newUnit;
          }
          if (item.newTaxType !== undefined && item.newTaxType !== item.taxType) {
            productUpdates.taxType = item.newTaxType;
          }
          if (item.newPricingType !== undefined && item.newPricingType !== item.pricingType) {
            productUpdates.pricingType = item.newPricingType;
          }
          if (item.newCostPrice !== undefined && item.newCostPrice !== item.costPrice) {
            productUpdates.costPrice = item.newCostPrice;
          }
          if (item.newSellingPrice !== undefined && item.newSellingPrice !== item.sellingPrice) {
            productUpdates.sellingPrice = item.newSellingPrice;
          }
          if (item.newWholesalePrice !== undefined && item.newWholesalePrice !== item.wholesalePrice) {
            productUpdates.wholesalePrice = item.newWholesalePrice !== null ? item.newWholesalePrice : null;
          }
          if (item.newMinSellingPrice !== undefined && item.newMinSellingPrice !== item.minSellingPrice) {
            productUpdates.minSellingPrice = item.newMinSellingPrice !== null ? item.newMinSellingPrice : null;
          }
          if (item.newIsActive !== undefined && item.newIsActive !== item.isActive) {
            productUpdates.isActive = item.newIsActive;
          }

          if (Object.keys(productUpdates).length > 0) {
            productUpdates.updatedAt = Timestamp.now();
            batch.update(ref, productUpdates);
            result.productsUpdated++;
          }
        } catch (error: any) {
          result.failed++;
          result.errors.push({
            productId: item.productId,
            productName: item.productName,
            error: `Product update failed: ${error.message || 'Unknown error'}`,
          });
        }
      }

      // Commit all changes
      await batch.commit();
      result.updated = result.productsUpdated;
    });

    result.success = result.failed === 0;
  } catch (error: any) {
    console.error('Error in bulk update transaction:', error);
    result.success = false;
    result.failed = itemsToUpdate.length;
    result.errors = itemsToUpdate.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      error: error.message || 'Transaction failed',
    }));

    // Note: Offline sync for bulk updates would need to be handled separately
    // as the offline sync manager doesn't support bulk operations
  }

  return result;
};

/**
 * Bulk update inventory quantities (legacy function - deprecated, use bulkUpdateProducts instead)
 */
export const bulkUpdateInventory = async (
  companyId: string,
  branchId: string,
  updates: BulkUpdateItem[],
  reason?: string,
  userId?: string
): Promise<BulkUpdateResult> => {
  // Legacy function - redirect to product-only updates
  return bulkUpdateProducts(companyId, updates, reason, userId);
};

/**
 * Get products for bulk update at company level
 * Returns products with their current values (no inventory quantities)
 */
export const getProductsForBulkUpdate = async (
  companyId: string,
  searchQuery?: string
): Promise<BulkUpdateItem[]> => {
  try {
    // Get all products for the company
    const productsRef = collection(db, 'products');
    let productsQuery = query(
      productsRef,
      where('companyId', '==', companyId),
      where('isActive', '==', true)
    );

    const productsSnapshot = await getDocs(productsQuery);
    let products = productsSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as any[];

    // Filter by search query if provided
    if (searchQuery) {
      const queryLower = searchQuery.toLowerCase();
      products = products.filter(
        (p: any) =>
          p.name?.toLowerCase().includes(queryLower) ||
          p.sku?.toLowerCase().includes(queryLower) ||
          p.barcode?.toLowerCase().includes(queryLower)
      );
    }

    // Map products to BulkUpdateItem format (no inventory quantities)
    const items: BulkUpdateItem[] = products.map((product: any) => ({
      productId: product.id,
      productName: product.name || 'Unknown',
      sku: product.sku || '',
      barcode: product.barcode,
      description: product.description,
      category: product.category || '',
      brand: product.brand,
      unit: product.unit || '',
      taxType: product.taxType || 'vat_16',
      pricingType: product.pricingType || 'tax_inclusive',
      costPrice: product.costPrice || 0,
      sellingPrice: product.sellingPrice || 0,
      wholesalePrice: product.wholesalePrice,
      minSellingPrice: product.minSellingPrice,
      isActive: product.isActive !== false,
    }));

    return items;
  } catch (error) {
    console.error('Error getting products for bulk update:', error);
    throw error;
  }
};

/**
 * Legacy function for backward compatibility
 */
export const getInventoryForBulkUpdate = async (
  companyId: string,
  branchId?: string,
  searchQuery?: string
): Promise<BulkUpdateItem[]> => {
  // Ignore branchId, get products at company level
  return getProductsForBulkUpdate(companyId, searchQuery);
};

