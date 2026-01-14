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
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Stocktake, StocktakeItem, Inventory, StockMovement, StockMovementType, StockAdjustmentLog, Product, TaxType, PricingType } from '@/types';
import { getBranchInventory } from './inventory';
import { getProduct, getCompanyProducts, createProduct } from './products';

/**
 * Generate stocktake number
 */
const generateStocktakeNumber = async (
  companyId: string,
  branchId: string
): Promise<string> => {
  const today = new Date();
  const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
  const counterRef = doc(db, 'counters', `stocktake_${companyId}_${branchId}_${dateStr}`);

  try {
    return await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);

      if (!counterDoc.exists()) {
        transaction.set(counterRef, { count: 1 });
        return `ST-${dateStr}-0001`;
      }

      const currentCount = counterDoc.data().count;
      transaction.update(counterRef, { count: increment(1) });

      return `ST-${dateStr}-${String(currentCount + 1).padStart(4, '0')}`;
    });
  } catch (error) {
    console.error('Error generating stocktake number:', error);
    return `ST-${Date.now()}`;
  }
};

/**
 * Create a new stocktake
 * Supports both full stocktake (all items) and partial stocktake (by categories or specific items)
 */
export const createStocktake = async (
  companyId: string,
  branchId: string,
  initiatedBy: string,
  options?: {
    type?: 'full' | 'partial';
    categories?: string[]; // For partial stocktake by categories
    productIds?: string[]; // For partial stocktake by specific products
    notes?: string;
  }
): Promise<string> => {
  try {
    const stocktakeNumber = await generateStocktakeNumber(companyId, branchId);
    const type = options?.type || 'full';
    const categories = options?.categories || [];
    const productIds = options?.productIds || [];

    // Get products based on stocktake type
    let products: Product[] = [];
    if (type === 'partial') {
      if (categories.length > 0) {
        // Get products by categories
        const allProducts = await getCompanyProducts(companyId, false, 10000);
        products = allProducts.filter((p) => categories.includes(p.category));
      } else if (productIds.length > 0) {
        // Get specific products
        products = await Promise.all(
          productIds.map(async (id) => {
            const product = await getProduct(id);
            if (!product) throw new Error(`Product ${id} not found`);
            return product;
          })
        );
      } else {
        throw new Error('Partial stocktake requires either categories or productIds');
      }
    } else {
      // Full stocktake - get all products
      products = await getCompanyProducts(companyId, false, 10000);
    }

    // Get current inventory for the branch
    const inventory = await getBranchInventory(companyId, branchId);
    const inventoryMap = new Map<string, number>();
    inventory.forEach((inv) => {
      inventoryMap.set(inv.productId, inv.quantity);
    });

    // Create stocktake document
    const stocktakeRef = doc(collection(db, 'stocktakes'));
    const stocktakeData: any = {
      companyId,
      branchId,
      stocktakeNumber,
      status: 'in_progress',
      initiatedBy,
      startDate: Timestamp.now(),
      itemCount: products.length,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
    
    // Only include categories if it's a partial stocktake with categories
    if (type === 'partial' && categories.length > 0) {
      stocktakeData.categories = categories;
    }
    
    // Only include notes if provided
    if (options?.notes) {
      stocktakeData.notes = options.notes;
    }
    
    await setDoc(stocktakeRef, stocktakeData);

    // Create stocktake items in subcollection
    const batch = writeBatch(db);
    const itemsCollection = collection(stocktakeRef, 'items');

    for (const product of products) {
      const expectedQuantity = inventoryMap.get(product.id) ?? 0;
      
      const itemRef = doc(itemsCollection);
      const item: Omit<StocktakeItem, 'id'> = {
        stocktakeId: stocktakeRef.id,
        productId: product.id,
        productName: product.name,
        expectedQuantity,
        countedQuantity: expectedQuantity, // Initialize with expected quantity
        variance: 0,
        notes: undefined,
      };
      batch.set(itemRef, item);
    }

    await batch.commit();

    return stocktakeRef.id;
  } catch (error) {
    console.error('Error creating stocktake:', error);
    throw error;
  }
};

/**
 * Get stocktake by ID
 */
export const getStocktake = async (stocktakeId: string): Promise<Stocktake | null> => {
  try {
    const stocktakeDoc = await getDoc(doc(db, 'stocktakes', stocktakeId));
    if (stocktakeDoc.exists()) {
      return { id: stocktakeDoc.id, ...stocktakeDoc.data() } as Stocktake;
    }
    return null;
  } catch (error) {
    console.error('Error getting stocktake:', error);
    return null;
  }
};

/**
 * Get all stocktakes for a company/branch
 */
export const getStocktakes = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<Stocktake[]> => {
  try {
    const stocktakesRef = collection(db, 'stocktakes');
    let q = query(
      stocktakesRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        stocktakesRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as Stocktake[];
  } catch (error) {
    console.error('Error getting stocktakes:', error);
    return [];
  }
};

/**
 * Get stocktake items from subcollection
 */
export const getStocktakeItems = async (
  stocktakeId: string
): Promise<StocktakeItem[]> => {
  try {
    const stocktakeRef = doc(db, 'stocktakes', stocktakeId);
    const itemsCollection = collection(stocktakeRef, 'items');
    const q = query(itemsCollection, orderBy('productId', 'asc'));

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as StocktakeItem[];
  } catch (error) {
    console.error('Error getting stocktake items:', error);
    return [];
  }
};

/**
 * Update stocktake item count
 * Items are stored in subcollection: stocktakes/{stocktakeId}/items/{itemId}
 */
export const updateStocktakeItem = async (
  stocktakeId: string,
  itemId: string,
  countedQuantity: number,
  notes?: string
): Promise<void> => {
  try {
    const stocktakeRef = doc(db, 'stocktakes', stocktakeId);
    const itemRef = doc(collection(stocktakeRef, 'items'), itemId);
    const itemDoc = await getDoc(itemRef);
    
    if (!itemDoc.exists()) {
      throw new Error('Stocktake item not found');
    }

    const item = itemDoc.data() as StocktakeItem;
    const variance = countedQuantity - item.expectedQuantity;

    await updateDoc(itemRef, {
      countedQuantity,
      variance,
      notes: notes || item.notes,
    });
  } catch (error) {
    console.error('Error updating stocktake item:', error);
    throw error;
  }
};

/**
 * Submit stocktake for approval (change status to pending_approval)
 */
export const submitStocktakeForApproval = async (stocktakeId: string): Promise<void> => {
  try {
    await updateDoc(doc(db, 'stocktakes', stocktakeId), {
      status: 'pending_approval',
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error submitting stocktake for approval:', error);
    throw error;
  }
};

/**
 * Approve stocktake and apply adjustments
 * Creates StockAdjustmentLog entries for audit trail
 */
export const approveStocktake = async (
  stocktakeId: string,
  approvedBy: string
): Promise<void> => {
  try {
    const stocktake = await getStocktake(stocktakeId);
    if (!stocktake) {
      throw new Error('Stocktake not found');
    }

    if (stocktake.status !== 'pending_approval') {
      throw new Error('Stocktake must be in pending_approval status to approve');
    }

    const items = await getStocktakeItems(stocktakeId);
    const itemsWithVariance = items.filter((item) => item.variance !== 0);

    // Use transaction to ensure atomicity
    await runTransaction(db, async (tx) => {
      const batch = writeBatch(db);

      // Update stocktake status
      const stocktakeRef = doc(db, 'stocktakes', stocktakeId);
      batch.update(stocktakeRef, {
        status: 'completed',
        approvedBy,
        completedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      // Apply inventory adjustments for items with variance
      for (const item of itemsWithVariance) {
        const inventoryId = `${stocktake.companyId}_${stocktake.branchId}_${item.productId}`;
        const inventoryRef = doc(db, 'inventory', inventoryId);
        const inventoryDoc = await tx.get(inventoryRef);

        const currentQty = inventoryDoc.exists() ? inventoryDoc.data().quantity : 0;
        const quantityChange = item.countedQuantity - currentQty;

        if (quantityChange !== 0) {
          // Update or create inventory record
          if (inventoryDoc.exists()) {
            batch.update(inventoryRef, {
              quantity: item.countedQuantity,
              lastUpdated: Timestamp.now(),
            });
          } else {
            batch.set(inventoryRef, {
              companyId: stocktake.companyId,
              branchId: stocktake.branchId,
              productId: item.productId,
              quantity: item.countedQuantity,
              reservedQuantity: 0,
              reorderLevel: 10,
              reorderQuantity: 20,
              lastUpdated: Timestamp.now(),
            });
          }

          // Create StockAdjustmentLog entry for audit trail (subcollection under branch)
          const branchRef = doc(db, 'branches', stocktake.branchId);
          const adjustmentLogRef = doc(collection(branchRef, 'stock-adjustments'));
          const adjustmentLog: Omit<StockAdjustmentLog, 'id'> = {
            companyId: stocktake.companyId,
            branchId: stocktake.branchId,
            productId: item.productId,
            quantityChange,
            reason: `Stocktake ${stocktake.stocktakeNumber}`,
            approvedBy,
            stocktakeId: stocktake.id,
            createdAt: Timestamp.now(),
          };
          batch.set(adjustmentLogRef, adjustmentLog);

          // Also create stock movement record for compatibility
          const movementRef = doc(collection(db, 'stockMovements'));
          const movement: Omit<StockMovement, 'id'> = {
            companyId: stocktake.companyId,
            branchId: stocktake.branchId,
            productId: item.productId,
            type: StockMovementType.ADJUSTMENT,
            quantity: Math.abs(quantityChange),
            notes: `Stocktake ${stocktake.stocktakeNumber}: ${quantityChange > 0 ? 'Increase' : 'Decrease'}`,
            reference: stocktake.stocktakeNumber,
            userId: approvedBy,
            timestamp: Timestamp.now(),
          };
          batch.set(movementRef, movement);
        }
      }

      await batch.commit();
    });
  } catch (error) {
    console.error('Error approving stocktake:', error);
    throw error;
  }
};

/**
 * Reject stocktake (change status back to in_progress)
 */
export const rejectStocktake = async (
  stocktakeId: string,
  rejectedBy: string
): Promise<void> => {
  try {
    await updateDoc(doc(db, 'stocktakes', stocktakeId), {
      status: 'rejected',
      approvedBy: rejectedBy,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error rejecting stocktake:', error);
    throw error;
  }
};

/**
 * Cancel stocktake (only allowed for in_progress status)
 */
export const cancelStocktake = async (stocktakeId: string): Promise<void> => {
  try {
    const stocktake = await getStocktake(stocktakeId);
    if (!stocktake) {
      throw new Error('Stocktake not found');
    }

    if (stocktake.status !== 'in_progress') {
      throw new Error('Only in-progress stocktakes can be cancelled');
    }

    // Note: In the new spec, we might want to keep cancelled stocktakes
    // For now, we'll just mark them as rejected or keep them in current state
    // This depends on business requirements
    await updateDoc(doc(db, 'stocktakes', stocktakeId), {
      status: 'rejected',
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error cancelling stocktake:', error);
    throw error;
  }
};

/**
 * Add a new pending item to stocktake (item not yet in system)
 */
export const addPendingItemToStocktake = async (
  stocktakeId: string,
  itemName: string,
  countedQuantity: number,
  addedBy: string,
  notes?: string
): Promise<string> => {
  try {
    const stocktake = await getStocktake(stocktakeId);
    if (!stocktake) {
      throw new Error('Stocktake not found');
    }

    if (stocktake.status !== 'in_progress') {
      throw new Error('Can only add items to in-progress stocktakes');
    }

    const stocktakeRef = doc(db, 'stocktakes', stocktakeId);
    const itemRef = doc(collection(stocktakeRef, 'items'));
    
    const item: Omit<StocktakeItem, 'id'> = {
      stocktakeId,
      productId: '', // Empty for pending items
      productName: itemName,
      expectedQuantity: 0, // No existing stock
      countedQuantity,
      variance: countedQuantity, // All counted quantity is variance (new item)
      notes,
      isPending: true,
      pendingProductData: {
        name: itemName,
      },
      pendingStatus: 'pending',
      addedBy,
    };

    await setDoc(itemRef, item);
    return itemRef.id;
  } catch (error) {
    console.error('Error adding pending item to stocktake:', error);
    throw error;
  }
};

/**
 * Update pending item data (admin can edit before approval)
 */
export const updatePendingItemData = async (
  stocktakeId: string,
  itemId: string,
  pendingData: StocktakeItem['pendingProductData'],
  countedQuantity?: number
): Promise<void> => {
  try {
    const stocktakeRef = doc(db, 'stocktakes', stocktakeId);
    const itemRef = doc(collection(stocktakeRef, 'items'), itemId);
    const itemDoc = await getDoc(itemRef);
    
    if (!itemDoc.exists()) {
      throw new Error('Stocktake item not found');
    }

    const item = itemDoc.data() as StocktakeItem;
    if (!item.isPending) {
      throw new Error('Item is not a pending item');
    }

    const updateData: any = {
      pendingProductData: {
        ...item.pendingProductData,
        ...pendingData,
      },
    };

    if (countedQuantity !== undefined) {
      updateData.countedQuantity = countedQuantity;
      updateData.variance = countedQuantity - item.expectedQuantity;
    }

    // Update product name if name changed
    if (pendingData?.name) {
      updateData.productName = pendingData.name;
    }

    await updateDoc(itemRef, updateData);
  } catch (error) {
    console.error('Error updating pending item data:', error);
    throw error;
  }
};

/**
 * Approve pending item - creates product and adds to inventory
 */
export const approvePendingItem = async (
  stocktakeId: string,
  itemId: string,
  approvedBy: string
): Promise<string> => {
  try {
    const stocktake = await getStocktake(stocktakeId);
    if (!stocktake) {
      throw new Error('Stocktake not found');
    }

    const stocktakeRef = doc(db, 'stocktakes', stocktakeId);
    const itemRef = doc(collection(stocktakeRef, 'items'), itemId);
    const itemDoc = await getDoc(itemRef);
    
    if (!itemDoc.exists()) {
      throw new Error('Stocktake item not found');
    }

    const item = itemDoc.data() as StocktakeItem;
    if (!item.isPending || item.pendingStatus !== 'pending') {
      throw new Error('Item is not a pending item or already processed');
    }

    if (!item.pendingProductData) {
      throw new Error('Pending item data is missing');
    }

    const pendingData = item.pendingProductData;

    // Validate required fields
    if (!pendingData.name || !pendingData.category || !pendingData.costPrice || !pendingData.sellingPrice) {
      throw new Error('Missing required fields: name, category, costPrice, or sellingPrice');
    }

    // Generate SKU if not provided
    const sku = pendingData.sku || `${pendingData.name.substring(0, 3).toUpperCase().replace(/\s/g, '')}-${Date.now().toString().slice(-6)}`;

    // Create product
    const productData: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> = {
      companyId: stocktake.companyId,
      name: pendingData.name,
      sku: sku.toUpperCase(),
      barcode: pendingData.barcode,
      description: pendingData.description,
      category: pendingData.category,
      brand: pendingData.brand,
      unit: pendingData.unit || 'pcs',
      taxType: pendingData.taxType || TaxType.VAT_16,
      pricingType: pendingData.pricingType || PricingType.TAX_INCLUSIVE,
      costPrice: pendingData.costPrice,
      sellingPrice: pendingData.sellingPrice,
      wholesalePrice: pendingData.wholesalePrice,
      minSellingPrice: pendingData.minSellingPrice,
      trackBatch: false,
      trackSerial: false,
      isActive: true,
    };

    // Create product with opening stock
    const productId = await createProduct(productData, [{
      branchId: stocktake.branchId,
      quantity: item.countedQuantity,
    }]);

    // Update stocktake item to link to created product
    await updateDoc(itemRef, {
      productId,
      isPending: false,
      pendingStatus: 'approved',
      approvedBy,
      expectedQuantity: 0, // Was 0, now we have the counted quantity
      variance: item.countedQuantity, // All counted quantity is the variance (new item)
    });

    return productId;
  } catch (error) {
    console.error('Error approving pending item:', error);
    throw error;
  }
};

/**
 * Reject pending item
 */
export const rejectPendingItem = async (
  stocktakeId: string,
  itemId: string,
  rejectedBy: string
): Promise<void> => {
  try {
    const stocktakeRef = doc(db, 'stocktakes', stocktakeId);
    const itemRef = doc(collection(stocktakeRef, 'items'), itemId);
    const itemDoc = await getDoc(itemRef);
    
    if (!itemDoc.exists()) {
      throw new Error('Stocktake item not found');
    }

    const item = itemDoc.data() as StocktakeItem;
    if (!item.isPending || item.pendingStatus !== 'pending') {
      throw new Error('Item is not a pending item or already processed');
    }

    await updateDoc(itemRef, {
      pendingStatus: 'rejected',
      approvedBy: rejectedBy,
    });
  } catch (error) {
    console.error('Error rejecting pending item:', error);
    throw error;
  }
};

