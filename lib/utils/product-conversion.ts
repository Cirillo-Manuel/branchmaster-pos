import { Product, ProductUnit, Inventory } from '@/types';

/**
 * Product Conversion Utilities
 * Handles conversions between stock units and selling units
 */

/**
 * Get the default selling unit for a product
 */
export const getDefaultSellingUnit = (product: Product): ProductUnit | null => {
  if (!product.sellingUnits || product.sellingUnits.length === 0) {
    // Fallback to legacy single unit
    return {
      unit: product.unit,
      conversionFactor: 1,
      sellingPrice: product.sellingPrice,
      wholesalePrice: product.wholesalePrice,
      minSellingPrice: product.minSellingPrice,
      isDefault: true,
    };
  }
  
  // Find default unit or use first one
  return product.sellingUnits.find(u => u.isDefault) || product.sellingUnits[0] || null;
};

/**
 * Get a selling unit by unit name
 */
export const getSellingUnit = (product: Product, unit: string): ProductUnit | null => {
  if (!product.sellingUnits || product.sellingUnits.length === 0) {
    // Legacy: if unit matches product unit, return default
    if (unit === product.unit) {
      return {
        unit: product.unit,
        conversionFactor: 1,
        sellingPrice: product.sellingPrice,
        wholesalePrice: product.wholesalePrice,
        minSellingPrice: product.minSellingPrice,
        isDefault: true,
      };
    }
    return null;
  }
  
  return product.sellingUnits.find(u => u.unit === unit) || null;
};

/**
 * Get a selling unit by barcode
 */
export const getSellingUnitByBarcode = (product: Product, barcode: string): ProductUnit | null => {
  if (!product.sellingUnits) return null;
  
  // Check stock unit barcode
  if (product.stockUnitBarcode === barcode || product.barcode === barcode) {
    // Return stock unit representation
    return {
      unit: product.unit,
      conversionFactor: 1,
      sellingPrice: product.sellingPrice, // Fallback price
      isDefault: true,
    };
  }
  
  // Check selling unit barcodes
  return product.sellingUnits.find(u => u.barcode === barcode) || null;
};

/**
 * Convert quantity from selling unit to stock unit
 * @param quantity Quantity in selling unit
 * @param conversionFactor Conversion factor (how many selling units = 1 stock unit)
 * @returns Quantity in stock unit
 */
export const convertToStockUnit = (quantity: number, conversionFactor: number): number => {
  if (conversionFactor <= 0) return 0;
  return quantity / conversionFactor;
};

/**
 * Convert quantity from stock unit to selling unit
 * @param quantity Quantity in stock unit
 * @param conversionFactor Conversion factor (how many selling units = 1 stock unit)
 * @returns Quantity in selling unit
 */
export const convertToSellingUnit = (quantity: number, conversionFactor: number): number => {
  return quantity * conversionFactor;
};

/**
 * Get available quantity in a specific selling unit
 * @param inventory Inventory record (quantity in stock unit)
 * @param product Product with conversion info
 * @param sellingUnit Unit name to convert to
 * @returns Available quantity in the specified selling unit
 */
export const getAvailableQuantityInUnit = (
  inventory: Inventory | null,
  product: Product,
  sellingUnit: string
): number => {
  if (!inventory || inventory.quantity <= 0) return 0;
  
  const unit = getSellingUnit(product, sellingUnit);
  if (!unit) return 0;
  
  return convertToSellingUnit(inventory.quantity, unit.conversionFactor);
};

/**
 * Get available quantity in stock unit from selling unit quantity
 * @param sellingUnitQuantity Quantity in selling unit
 * @param product Product with conversion info
 * @param sellingUnitName Unit name
 * @returns Quantity in stock unit
 */
export const getStockUnitQuantity = (
  sellingUnitQuantity: number,
  product: Product,
  sellingUnitName: string
): number => {
  const unit = getSellingUnit(product, sellingUnitName);
  if (!unit) return sellingUnitQuantity; // Fallback: assume 1:1
  
  return convertToStockUnit(sellingUnitQuantity, unit.conversionFactor);
};

/**
 * Calculate cost per selling unit from cost per stock unit
 * @param costPerStockUnit Cost of one stock unit
 * @param conversionFactor Conversion factor
 * @returns Cost per selling unit
 */
export const calculateCostPerSellingUnit = (
  costPerStockUnit: number,
  conversionFactor: number
): number => {
  if (conversionFactor <= 0) return costPerStockUnit;
  return costPerStockUnit / conversionFactor;
};

/**
 * Calculate profit margin for a sale
 * @param sellingPricePerUnit Selling price per selling unit
 * @param costPerStockUnit Cost per stock unit
 * @param quantityInSellingUnit Quantity sold in selling unit
 * @param conversionFactor Conversion factor
 * @returns Profit amount
 */
export const calculateProfit = (
  sellingPricePerUnit: number,
  costPerStockUnit: number,
  quantityInSellingUnit: number,
  conversionFactor: number
): number => {
  const costPerSellingUnit = calculateCostPerSellingUnit(costPerStockUnit, conversionFactor);
  const profitPerUnit = sellingPricePerUnit - costPerSellingUnit;
  return profitPerUnit * quantityInSellingUnit;
};

/**
 * Format quantity display with both units
 * @param stockQuantity Quantity in stock unit
 * @param product Product with conversion info
 * @param defaultUnit Default selling unit to show
 * @returns Formatted string like "10 bags (500 kg)"
 */
export const formatQuantityWithUnits = (
  stockQuantity: number,
  product: Product,
  defaultUnit?: string
): string => {
  const defaultSellingUnit = defaultUnit 
    ? getSellingUnit(product, defaultUnit) 
    : getDefaultSellingUnit(product);
  
  if (!defaultSellingUnit) {
    return `${stockQuantity.toFixed(2)} ${product.unit}`;
  }
  
  const sellingQuantity = convertToSellingUnit(stockQuantity, defaultSellingUnit.conversionFactor);
  return `${stockQuantity.toFixed(2)} ${product.unit} (${sellingQuantity.toFixed(2)} ${defaultSellingUnit.unit})`;
};

/**
 * Validate if barcode is unique across all units
 * @param product Product to check
 * @param barcode Barcode to validate
 * @param excludeUnit Optional unit to exclude from check (for updates)
 * @returns true if barcode is unique or not used
 */
export const isBarcodeUnique = (
  product: Product,
  barcode: string,
  excludeUnit?: string
): boolean => {
  if (!barcode) return true;
  
  // Check stock unit barcode
  if (product.stockUnitBarcode === barcode || product.barcode === barcode) {
    return false;
  }
  
  // Check selling unit barcodes
  if (product.sellingUnits) {
    for (const unit of product.sellingUnits) {
      if (excludeUnit && unit.unit === excludeUnit) continue;
      if (unit.barcode === barcode) {
        return false;
      }
    }
  }
  
  return true;
};

/**
 * Get all available units for a product (stock unit + selling units)
 */
export const getAllProductUnits = (product: Product): Array<{ unit: string; isStockUnit: boolean; conversionFactor: number }> => {
  const units: Array<{ unit: string; isStockUnit: boolean; conversionFactor: number }> = [
    { unit: product.unit, isStockUnit: true, conversionFactor: 1 }
  ];
  
  if (product.sellingUnits) {
    for (const sellingUnit of product.sellingUnits) {
      units.push({
        unit: sellingUnit.unit,
        isStockUnit: false,
        conversionFactor: sellingUnit.conversionFactor
      });
    }
  }
  
  return units;
};

