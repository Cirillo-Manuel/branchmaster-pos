import { getBranchInventory } from './inventory';
import { getProduct } from './products';
import { Product, Inventory } from '@/types';

export interface InventoryItemWithProduct {
  product: Product;
  inventory: Inventory;
}

/**
 * Get inventory items with product details for sharing
 */
export const getInventoryItemsForShare = async (
  companyId: string,
  branchId: string,
  productIds?: string[]
): Promise<InventoryItemWithProduct[]> => {
  try {
    const inventoryList = await getBranchInventory(companyId, branchId);
    
    // Filter by product IDs if provided
    const filteredInventory = productIds
      ? inventoryList.filter(inv => productIds.includes(inv.productId))
      : inventoryList;

    // Get product details for each inventory item
    const items: InventoryItemWithProduct[] = [];
    
    for (const inventory of filteredInventory) {
      // Include all items regardless of stock level (user can filter/select which to share)
      const product = await getProduct(inventory.productId);
      if (product && product.isActive) {
        items.push({
          product,
          inventory,
        });
      }
    }

    return items;
  } catch (error) {
    console.error('Error getting inventory items for share:', error);
    return [];
  }
};

