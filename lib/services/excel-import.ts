import * as XLSX from 'xlsx';
import { Product, TaxType, PricingType } from '@/types';
import { createProduct, getCompanyProducts } from './products';
import { createCustomer, getCustomers } from './customers';
import { createSupplier, getSuppliers } from './suppliers';
import { validateKRAPIN, normalizeKRAPIN } from '@/lib/utils/kra-pin';
import { query, where, collection, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

export type DuplicateHandling = 'skip' | 'update' | 'error';

export interface ImportResult {
  success: number;
  failed: number;
  duplicates: number;
  errors: Array<{ row: number; message: string }>;
  duplicateRows: Array<{ row: number; identifier: string; message: string }>;
}

export interface ProductImportRow {
  name: string;
  sku: string;
  barcode?: string;
  description?: string;
  category: string;
  brand?: string;
  unit: string;
  taxType: string;
  pricingType: string;
  costPrice: number;
  sellingPrice: number;
  wholesalePrice?: number;
  minSellingPrice?: number;
  trackBatch?: boolean;
  trackSerial?: boolean;
  reorderLevel?: number;
  reorderQuantity?: number;
}

export interface CustomerImportRow {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  taxId?: string;
  creditLimit?: number;
  tags?: string;
  notes?: string;
}

export interface SupplierImportRow {
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  address?: string;
  taxId?: string;
  paymentTerms?: number;
  creditLimit?: number;
  notes?: string;
}

/**
 * Parse Excel file and return worksheet data
 */
export const parseExcelFile = async (file: File): Promise<XLSX.WorkSheet | null> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        resolve(worksheet);
      } catch (error) {
        reject(error);
      }
    };
    
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
};

/**
 * Convert worksheet to JSON array
 */
export const worksheetToJSON = <T>(worksheet: XLSX.WorkSheet): T[] => {
  return XLSX.utils.sheet_to_json<T>(worksheet, {
    defval: '', // Default value for empty cells
    raw: false, // Convert all values to strings
  });
};

/**
 * Check if a product with the given SKU already exists
 */
const getProductBySku = async (companyId: string, sku: string): Promise<Product | null> => {
  try {
    const productsRef = collection(db, 'products');
    const q = query(
      productsRef,
      where('companyId', '==', companyId),
      where('sku', '==', sku.toUpperCase())
    );
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as Product;
    }
    return null;
  } catch (error) {
    console.error('Error checking product by SKU:', error);
    return null;
  }
};

/**
 * Check if a customer with the given phone already exists
 */
const getCustomerByPhone = async (companyId: string, phone: string, branchId?: string): Promise<import('@/types').Customer | null> => {
  try {
    const customersRef = collection(db, 'customers');
    let q = query(
      customersRef,
      where('companyId', '==', companyId),
      where('phone', '==', phone.trim())
    );
    
    if (branchId) {
      q = query(
        customersRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        where('phone', '==', phone.trim())
      );
    }
    
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as import('@/types').Customer;
    }
    return null;
  } catch (error) {
    console.error('Error checking customer by phone:', error);
    return null;
  }
};

/**
 * Check if a supplier with the given phone already exists
 */
const getSupplierByPhone = async (companyId: string, phone: string): Promise<import('@/types').Supplier | null> => {
  try {
    const suppliersRef = collection(db, 'suppliers');
    const q = query(
      suppliersRef,
      where('companyId', '==', companyId),
      where('phone', '==', phone.trim())
    );
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as import('@/types').Supplier;
    }
    return null;
  } catch (error) {
    console.error('Error checking supplier by phone:', error);
    return null;
  }
};

/**
 * Validate and import products from Excel
 */
export const importProducts = async (
  file: File,
  companyId: string,
  duplicateHandling: DuplicateHandling = 'skip'
): Promise<ImportResult> => {
  const result: ImportResult = {
    success: 0,
    failed: 0,
    errors: [],
    duplicates: 0,
    duplicateRows: [],
  };

  try {
    const worksheet = await parseExcelFile(file);
    if (!worksheet) {
      throw new Error('Failed to parse Excel file');
    }

    const rows = worksheetToJSON<ProductImportRow>(worksheet);

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 2; // +2 because Excel rows start at 1 and we have a header

      try {
        // Validate required fields
        if (!row.name || !row.sku || !row.category) {
          result.failed++;
          result.errors.push({
            row: rowNumber,
            message: 'Missing required fields: Name, SKU, and Category are required',
          });
          continue;
        }

        if (!row.costPrice || !row.sellingPrice) {
          result.failed++;
          result.errors.push({
            row: rowNumber,
            message: 'Missing required fields: Cost Price and Selling Price are required',
          });
          continue;
        }

        // Parse tax type
        let taxType: TaxType = TaxType.VAT_16;
        const taxTypeStr = (row.taxType || '').toString().toLowerCase().trim();
        if (taxTypeStr.includes('vat') || taxTypeStr.includes('16')) {
          taxType = TaxType.VAT_16;
        } else if (taxTypeStr.includes('exempt') || taxTypeStr.includes('zero')) {
          taxType = TaxType.EXEMPT;
        } else if (taxTypeStr.includes('zero')) {
          taxType = TaxType.ZERO_RATED;
        }

        // Parse pricing type
        let pricingType: PricingType = PricingType.TAX_INCLUSIVE;
        const pricingTypeStr = (row.pricingType || '').toString().toLowerCase().trim();
        if (pricingTypeStr.includes('exclusive')) {
          pricingType = PricingType.TAX_EXCLUSIVE;
        }

        // Parse unit
        const unit = (row.unit || 'pcs').toString().trim().toLowerCase();

        // Parse numeric values
        const costPrice = parseFloat(row.costPrice.toString());
        const sellingPrice = parseFloat(row.sellingPrice.toString());
        const wholesalePrice = row.wholesalePrice ? parseFloat(row.wholesalePrice.toString()) : undefined;
        const minSellingPrice = row.minSellingPrice ? parseFloat(row.minSellingPrice.toString()) : undefined;
        const reorderLevel = row.reorderLevel ? parseFloat(row.reorderLevel.toString()) : undefined;
        const reorderQuantity = row.reorderQuantity ? parseFloat(row.reorderQuantity.toString()) : undefined;

        if (isNaN(costPrice) || isNaN(sellingPrice)) {
          result.failed++;
          result.errors.push({
            row: rowNumber,
            message: 'Invalid numeric values for Cost Price or Selling Price',
          });
          continue;
        }

        // Parse boolean values
        const trackBatch = row.trackBatch?.toString().toLowerCase() === 'true' || row.trackBatch?.toString().toLowerCase() === 'yes';
        const trackSerial = row.trackSerial?.toString().toLowerCase() === 'true' || row.trackSerial?.toString().toLowerCase() === 'yes';

        // Check for duplicate by SKU
        const normalizedSku = row.sku.toString().trim().toUpperCase();
        const existingProduct = await getProductBySku(companyId, normalizedSku);

        if (existingProduct) {
          if (duplicateHandling === 'error') {
            result.failed++;
            result.errors.push({
              row: rowNumber,
              message: `Duplicate SKU: ${normalizedSku} already exists`,
            });
            continue;
          } else if (duplicateHandling === 'skip') {
            result.duplicates++;
            result.duplicateRows.push({
              row: rowNumber,
              identifier: normalizedSku,
              message: `Skipped duplicate product with SKU: ${normalizedSku}`,
            });
            continue;
          } else if (duplicateHandling === 'update') {
            // Update existing product - import updateProduct function if needed
            // For now, skip and report as duplicate
            result.duplicates++;
            result.duplicateRows.push({
              row: rowNumber,
              identifier: normalizedSku,
              message: `Product with SKU ${normalizedSku} already exists (update not implemented, skipped)`,
            });
            continue;
          }
        }

        // Create product
        const productData: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> = {
          companyId,
          name: row.name.toString().trim(),
          sku: normalizedSku,
          barcode: row.barcode?.toString().trim() || undefined,
          description: row.description?.toString().trim() || undefined,
          category: row.category.toString().trim(),
          brand: row.brand?.toString().trim() || undefined,
          unit,
          taxType,
          pricingType,
          costPrice,
          sellingPrice,
          wholesalePrice,
          minSellingPrice,
          trackBatch,
          trackSerial,
          isActive: true,
        };

        await createProduct(productData);
        result.success++;
      } catch (error: any) {
        result.failed++;
        result.errors.push({
          row: rowNumber,
          message: error.message || 'Failed to import product',
        });
      }
    }
  } catch (error: any) {
    throw new Error(`Import failed: ${error.message}`);
  }

  return result;
};

/**
 * Validate and import customers from Excel
 */
export const importCustomers = async (
  file: File,
  companyId: string,
  branchId?: string,
  duplicateHandling: DuplicateHandling = 'skip'
): Promise<ImportResult> => {
  const result: ImportResult = {
    success: 0,
    failed: 0,
    duplicates: 0,
    errors: [],
    duplicateRows: [],
  };

  try {
    const worksheet = await parseExcelFile(file);
    if (!worksheet) {
      throw new Error('Failed to parse Excel file');
    }

    const rows = worksheetToJSON<CustomerImportRow>(worksheet);

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 2; // +2 because Excel rows start at 1 and we have a header

      try {
        // Validate required fields
        if (!row.name || !row.phone) {
          result.failed++;
          result.errors.push({
            row: rowNumber,
            message: 'Missing required fields: Name and Phone are required',
          });
          continue;
        }

        // Validate KRA PIN if provided
        if (row.taxId && row.taxId.toString().trim()) {
          const normalizedTaxId = normalizeKRAPIN(row.taxId.toString().trim());
          if (normalizedTaxId.length > 0 && !validateKRAPIN(row.taxId.toString().trim())) {
            result.failed++;
            result.errors.push({
              row: rowNumber,
              message: 'Invalid KRA PIN format',
            });
            continue;
          }
        }

        // Check for duplicate by phone
        const normalizedPhone = row.phone.toString().trim();
        const existingCustomer = await getCustomerByPhone(companyId, normalizedPhone, branchId);

        if (existingCustomer) {
          if (duplicateHandling === 'error') {
            result.failed++;
            result.errors.push({
              row: rowNumber,
              message: `Duplicate phone number: ${normalizedPhone} already exists`,
            });
            continue;
          } else if (duplicateHandling === 'skip') {
            result.duplicates++;
            result.duplicateRows.push({
              row: rowNumber,
              identifier: normalizedPhone,
              message: `Skipped duplicate customer with phone: ${normalizedPhone}`,
            });
            continue;
          } else if (duplicateHandling === 'update') {
            // Update existing customer - import updateCustomer function if needed
            // For now, skip and report as duplicate
            result.duplicates++;
            result.duplicateRows.push({
              row: rowNumber,
              identifier: normalizedPhone,
              message: `Customer with phone ${normalizedPhone} already exists (update not implemented, skipped)`,
            });
            continue;
          }
        }

        // Parse tags (comma-separated)
        const tags = row.tags
          ? row.tags
              .toString()
              .split(',')
              .map((tag) => tag.trim())
              .filter((tag) => tag.length > 0)
          : undefined;

        // Parse credit limit
        const creditLimit = row.creditLimit ? parseFloat(row.creditLimit.toString()) : undefined;

        // Create customer
        const customerData: Omit<import('@/types').Customer, 'id' | 'createdAt' | 'updatedAt' | 'currentBalance' | 'loyaltyPoints'> = {
          companyId,
          branchId,
          name: row.name.toString().trim(),
          phone: normalizedPhone,
          email: row.email?.toString().trim() || undefined,
          address: row.address?.toString().trim() || undefined,
          taxId: row.taxId?.toString().trim() || undefined,
          creditLimit,
          tags,
          notes: row.notes?.toString().trim() || undefined,
          isActive: true,
        };

        await createCustomer(customerData);
        result.success++;
      } catch (error: any) {
        result.failed++;
        result.errors.push({
          row: rowNumber,
          message: error.message || 'Failed to import customer',
        });
      }
    }
  } catch (error: any) {
    throw new Error(`Import failed: ${error.message}`);
  }

  return result;
};

/**
 * Validate and import suppliers from Excel
 */
export const importSuppliers = async (
  file: File,
  companyId: string,
  duplicateHandling: DuplicateHandling = 'skip'
): Promise<ImportResult> => {
  const result: ImportResult = {
    success: 0,
    failed: 0,
    duplicates: 0,
    errors: [],
    duplicateRows: [],
  };

  try {
    const worksheet = await parseExcelFile(file);
    if (!worksheet) {
      throw new Error('Failed to parse Excel file');
    }

    const rows = worksheetToJSON<SupplierImportRow>(worksheet);

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 2; // +2 because Excel rows start at 1 and we have a header

      try {
        // Validate required fields
        if (!row.name || !row.phone) {
          result.failed++;
          result.errors.push({
            row: rowNumber,
            message: 'Missing required fields: Name and Phone are required',
          });
          continue;
        }

        // Validate KRA PIN if provided
        if (row.taxId && row.taxId.toString().trim()) {
          const normalizedTaxId = normalizeKRAPIN(row.taxId.toString().trim());
          if (normalizedTaxId.length > 0 && !validateKRAPIN(row.taxId.toString().trim())) {
            result.failed++;
            result.errors.push({
              row: rowNumber,
              message: 'Invalid KRA PIN format',
            });
            continue;
          }
        }

        // Check for duplicate by phone
        const normalizedPhone = row.phone.toString().trim();
        const existingSupplier = await getSupplierByPhone(companyId, normalizedPhone);

        if (existingSupplier) {
          if (duplicateHandling === 'error') {
            result.failed++;
            result.errors.push({
              row: rowNumber,
              message: `Duplicate phone number: ${normalizedPhone} already exists`,
            });
            continue;
          } else if (duplicateHandling === 'skip') {
            result.duplicates++;
            result.duplicateRows.push({
              row: rowNumber,
              identifier: normalizedPhone,
              message: `Skipped duplicate supplier with phone: ${normalizedPhone}`,
            });
            continue;
          } else if (duplicateHandling === 'update') {
            // Update existing supplier - import updateSupplier function if needed
            // For now, skip and report as duplicate
            result.duplicates++;
            result.duplicateRows.push({
              row: rowNumber,
              identifier: normalizedPhone,
              message: `Supplier with phone ${normalizedPhone} already exists (update not implemented, skipped)`,
            });
            continue;
          }
        }

        // Parse payment terms (default to 30 days)
        const paymentTerms = row.paymentTerms ? parseInt(row.paymentTerms.toString()) : 30;

        // Parse credit limit
        const creditLimit = row.creditLimit ? parseFloat(row.creditLimit.toString()) : undefined;

        // Create supplier
        const supplierData: Omit<import('@/types').Supplier, 'id' | 'createdAt' | 'updatedAt' | 'currentBalance'> = {
          companyId,
          name: row.name.toString().trim(),
          contactPerson: row.contactPerson?.toString().trim() || undefined,
          phone: normalizedPhone,
          email: row.email?.toString().trim() || undefined,
          address: row.address?.toString().trim() || undefined,
          taxId: row.taxId?.toString().trim() || undefined,
          paymentTerms,
          creditLimit,
          notes: row.notes?.toString().trim() || undefined,
          isActive: true,
        };

        await createSupplier(supplierData);
        result.success++;
      } catch (error: any) {
        result.failed++;
        result.errors.push({
          row: rowNumber,
          message: error.message || 'Failed to import supplier',
        });
      }
    }
  } catch (error: any) {
    throw new Error(`Import failed: ${error.message}`);
  }

  return result;
};

/**
 * Generate sample Excel file for products
 */
export const generateProductSampleFile = (): void => {
  const sampleData: ProductImportRow[] = [
    {
      name: 'Sample Product 1',
      sku: 'PROD-001',
      barcode: '1234567890123',
      description: 'This is a sample product description',
      category: 'Electronics',
      brand: 'Sample Brand',
      unit: 'pcs',
      taxType: 'VAT_16',
      pricingType: 'tax_inclusive',
      costPrice: 100,
      sellingPrice: 150,
      wholesalePrice: 130,
      minSellingPrice: 140,
      trackBatch: false,
      trackSerial: false,
      reorderLevel: 10,
      reorderQuantity: 50,
    },
    {
      name: 'Sample Product 2',
      sku: 'PROD-002',
      barcode: '1234567890124',
      description: 'Another sample product',
      category: 'Clothing',
      brand: 'Fashion Brand',
      unit: 'pcs',
      taxType: 'VAT_16',
      pricingType: 'tax_exclusive',
      costPrice: 200,
      sellingPrice: 300,
      wholesalePrice: 250,
      minSellingPrice: 280,
      trackBatch: true,
      trackSerial: false,
      reorderLevel: 5,
      reorderQuantity: 20,
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Products');

  // Download file
  XLSX.writeFile(workbook, 'products-import-sample.xlsx');
};

/**
 * Generate sample Excel file for customers
 */
export const generateCustomerSampleFile = (): void => {
  const sampleData: CustomerImportRow[] = [
    {
      name: 'John Doe',
      phone: '+254712345678',
      email: 'john.doe@example.com',
      address: '123 Main Street, Nairobi',
      taxId: 'P051234567A',
      creditLimit: 50000,
      tags: 'VIP,Regular',
      notes: 'Preferred customer',
    },
    {
      name: 'Jane Smith',
      phone: '+254723456789',
      email: 'jane.smith@example.com',
      address: '456 Park Avenue, Mombasa',
      taxId: 'A051234567B',
      creditLimit: 30000,
      tags: 'Regular',
      notes: '',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Customers');

  // Download file
  XLSX.writeFile(workbook, 'customers-import-sample.xlsx');
};

/**
 * Generate sample Excel file for suppliers
 */
export const generateSupplierSampleFile = (): void => {
  const sampleData: SupplierImportRow[] = [
    {
      name: 'ABC Suppliers Ltd',
      contactPerson: 'John Manager',
      phone: '+254712345678',
      email: 'contact@abcsuppliers.com',
      address: '789 Business Park, Nairobi',
      taxId: 'P051234567A',
      paymentTerms: 30,
      creditLimit: 100000,
      notes: 'Main supplier for electronics',
    },
    {
      name: 'XYZ Trading Company',
      contactPerson: 'Mary Director',
      phone: '+254723456789',
      email: 'info@xyztrading.com',
      address: '321 Trade Center, Kisumu',
      taxId: 'A051234567B',
      paymentTerms: 45,
      creditLimit: 75000,
      notes: 'Wholesale supplier',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Suppliers');

  // Download file
  XLSX.writeFile(workbook, 'suppliers-import-sample.xlsx');
};

