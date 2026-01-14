import { getCompanyBranches } from './branches';
import { getBranchInventory } from './inventory';
import { getCompanyProducts } from './products';
import { Inventory, Product, Branch } from '@/types';

export interface BranchStockItem {
  productId: string;
  productName: string;
  sku: string;
  category: string;
  branchStocks: {
    branchId: string;
    branchName: string;
    quantity: number;
  }[];
  totalQuantity: number;
}

/**
 * Get stock levels for all products across all branches
 */
export const getCompanyBranchStock = async (
  companyId: string
): Promise<BranchStockItem[]> => {
  try {
    // Get all branches and products
    const [branches, products] = await Promise.all([
      getCompanyBranches(companyId),
      getCompanyProducts(companyId, false, 1000),
    ]);

    // Get inventory for each branch
    const branchInventories = await Promise.all(
      branches.map(async (branch) => {
        const inventory = await getBranchInventory(companyId, branch.id);
        return { branch, inventory };
      })
    );

    // Create a map of productId -> BranchStockItem
    const stockMap = new Map<string, BranchStockItem>();

    // Initialize all products
    products.forEach((product) => {
      stockMap.set(product.id, {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        category: product.category,
        branchStocks: [],
        totalQuantity: 0,
      });
    });

    // Populate branch stocks
    branchInventories.forEach(({ branch, inventory }) => {
      inventory.forEach((inv) => {
        const item = stockMap.get(inv.productId);
        if (item) {
          item.branchStocks.push({
            branchId: branch.id,
            branchName: branch.name,
            quantity: inv.quantity,
          });
          item.totalQuantity += inv.quantity;
        }
      });
    });

    // Convert to array and sort by product name
    return Array.from(stockMap.values()).sort((a, b) =>
      a.productName.localeCompare(b.productName)
    );
  } catch (error) {
    console.error('Error getting company branch stock:', error);
    return [];
  }
};

/**
 * Get stock for a specific product across all branches
 */
export const getProductBranchStock = async (
  companyId: string,
  productId: string
): Promise<{
  product: Product | null;
  branchStocks: {
    branchId: string;
    branchName: string;
    quantity: number;
  }[];
}> => {
  try {
    const branches = await getCompanyBranches(companyId);
    const { getProduct } = await import('./products');
    const product = await getProduct(productId);

    const branchStocks = await Promise.all(
      branches.map(async (branch) => {
        const { getInventory } = await import('./inventory');
        const inventory = await getInventory(companyId, branch.id, productId);
        return {
          branchId: branch.id,
          branchName: branch.name,
          quantity: inventory?.quantity || 0,
        };
      })
    );

    return { product, branchStocks };
  } catch (error) {
    console.error('Error getting product branch stock:', error);
    return { product: null, branchStocks: [] };
  }
};

