import * as XLSX from 'xlsx';

export type FormatType = 'products' | 'customers' | 'suppliers';

// Expected column mappings for different import types
export const EXPECTED_COLUMNS = {
  products: [
    'name',
    'sku',
    'barcode',
    'description',
    'category',
    'brand',
    'unit',
    'taxType',
    'pricingType',
    'costPrice',
    'sellingPrice',
    'wholesalePrice',
    'minSellingPrice',
    'trackBatch',
    'trackSerial',
    'reorderLevel',
    'reorderQuantity',
  ],
  customers: [
    'name',
    'phone',
    'email',
    'address',
    'taxId',
    'creditLimit',
    'tags',
    'notes',
  ],
  suppliers: [
    'name',
    'contactPerson',
    'phone',
    'email',
    'address',
    'taxId',
    'paymentTerms',
    'creditLimit',
    'notes',
  ],
};

// Common column name variations that users might use
export const COLUMN_ALIASES = {
  products: {
    name: ['name', 'item name', 'product name', 'item', 'product', 'title', 'description'],
    sku: ['sku', 'product code', 'item code', 'code', 'product sku', 'item sku'],
    barcode: ['barcode', 'barcode number', 'ean', 'upc', 'product barcode'],
    description: ['description', 'details', 'notes', 'remarks', 'item description'],
    category: ['category', 'cat', 'group', 'type', 'product category'],
    brand: ['brand', 'manufacturer', 'maker', 'producer'],
    unit: ['unit', 'unit of measure', 'uom', 'measurement unit'],
    taxType: ['tax type', 'tax', 'vat type', 'vat', 'tax category'],
    pricingType: ['pricing type', 'price type', 'tax inclusive', 'tax exclusive'],
    costPrice: ['cost price', 'cost', 'purchase price', 'buying price', 'cp'],
    sellingPrice: ['selling price', 'price', 'retail price', 'sale price', 'sp'],
    wholesalePrice: ['wholesale price', 'wholesale', 'bulk price', 'wp'],
    minSellingPrice: ['min selling price', 'minimum price', 'min price', 'floor price'],
    trackBatch: ['track batch', 'batch tracking', 'track batch number'],
    trackSerial: ['track serial', 'serial tracking', 'track serial number'],
    reorderLevel: ['reorder level', 'min stock', 'minimum stock', 'low stock level'],
    reorderQuantity: ['reorder quantity', 'reorder qty', 'restock quantity'],
  },
  customers: {
    name: ['name', 'customer name', 'client name', 'contact name', 'full name'],
    phone: ['phone', 'phone number', 'mobile', 'mobile number', 'tel', 'telephone'],
    email: ['email', 'e-mail', 'email address', 'mail'],
    address: ['address', 'street address', 'location', 'street'],
    taxId: ['tax id', 'tax id number', 'kra pin', 'pin', 'tax pin', 'vat number'],
    creditLimit: ['credit limit', 'credit', 'limit', 'credit amount'],
    tags: ['tags', 'tag', 'categories', 'labels', 'groups'],
    notes: ['notes', 'note', 'remarks', 'comments', 'additional info'],
  },
  suppliers: {
    name: ['name', 'supplier name', 'vendor name', 'company name', 'business name'],
    contactPerson: ['contact person', 'contact', 'person', 'representative', 'contact name'],
    phone: ['phone', 'phone number', 'mobile', 'mobile number', 'tel', 'telephone'],
    email: ['email', 'e-mail', 'email address', 'mail'],
    address: ['address', 'street address', 'location', 'street'],
    taxId: ['tax id', 'tax id number', 'kra pin', 'pin', 'tax pin', 'vat number'],
    paymentTerms: ['payment terms', 'terms', 'payment days', 'credit terms', 'terms days'],
    creditLimit: ['credit limit', 'credit', 'limit', 'credit amount'],
    notes: ['notes', 'note', 'remarks', 'comments', 'additional info'],
  },
};

/**
 * Normalize column names by removing spaces, converting to lowercase, and handling variations
 */
function normalizeColumnName(name: string): string {
  return name
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[_-]/g, ' ');
}

/**
 * Find matching expected column name for a given column name
 */
function findMatchingColumn(
  columnName: string,
  expectedColumns: string[],
  aliases: Record<string, string[]>
): string | null {
  const normalized = normalizeColumnName(columnName);

  // Check for exact match first
  for (const expectedCol of expectedColumns) {
    if (normalized === normalizeColumnName(expectedCol)) {
      return expectedCol;
    }
  }

  // Check aliases
  for (const [expectedCol, aliasList] of Object.entries(aliases)) {
    if (expectedColumns.includes(expectedCol)) {
      for (const alias of aliasList) {
        if (normalized === normalizeColumnName(alias)) {
          return expectedCol;
        }
        // Also check if the column name contains the alias or vice versa
        if (
          normalized.includes(normalizeColumnName(alias)) ||
          normalizeColumnName(alias).includes(normalized)
        ) {
          return expectedCol;
        }
      }
    }
  }

  return null;
}

/**
 * Format cell value based on expected column type
 */
function formatCellValue(value: any, columnName: string, formatType: FormatType): any {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  const strValue = value.toString().trim();

  // Format numeric columns
  if (
    columnName === 'costPrice' ||
    columnName === 'sellingPrice' ||
    columnName === 'wholesalePrice' ||
    columnName === 'minSellingPrice' ||
    columnName === 'creditLimit' ||
    columnName === 'reorderLevel' ||
    columnName === 'reorderQuantity' ||
    columnName === 'paymentTerms'
  ) {
    // Remove currency symbols and commas, then parse
    const numericValue = parseFloat(strValue.replace(/[^\d.-]/g, ''));
    return isNaN(numericValue) ? '' : numericValue;
  }

  // Format boolean columns
  if (columnName === 'trackBatch' || columnName === 'trackSerial') {
    const lower = strValue.toLowerCase();
    if (lower === 'true' || lower === 'yes' || lower === '1' || lower === 'y') {
      return 'true';
    }
    if (lower === 'false' || lower === 'no' || lower === '0' || lower === 'n') {
      return 'false';
    }
    return '';
  }

  // Format tax type
  if (columnName === 'taxType') {
    const lower = strValue.toLowerCase();
    if (lower.includes('vat') || lower.includes('16')) {
      return 'VAT_16';
    }
    if (lower.includes('exempt')) {
      return 'EXEMPT';
    }
    if (lower.includes('zero')) {
      return 'ZERO_RATED';
    }
    return strValue.toUpperCase();
  }

  // Format pricing type
  if (columnName === 'pricingType') {
    const lower = strValue.toLowerCase();
    if (lower.includes('exclusive')) {
      return 'tax_exclusive';
    }
    if (lower.includes('inclusive')) {
      return 'tax_inclusive';
    }
    return strValue.toLowerCase();
  }

  // Format phone numbers (remove spaces, dashes, but keep + and digits)
  if (columnName === 'phone') {
    return strValue.replace(/[^\d+]/g, '').replace(/\s+/g, '');
  }

  // Format unit (normalize to lowercase)
  if (columnName === 'unit') {
    return strValue.toLowerCase();
  }

  // Format SKU (uppercase)
  if (columnName === 'sku') {
    return strValue.toUpperCase();
  }

  // Default: trim and return as string
  return strValue;
}

/**
 * Format Excel file and return formatted data array
 */
export async function formatExcelFileToData(
  file: File,
  formatType: FormatType,
  customMapping?: Record<string, string>
): Promise<Record<string, any>[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Convert to JSON
        const rows = XLSX.utils.sheet_to_json(worksheet, {
          defval: '',
          raw: false,
        });

        if (rows.length === 0) {
          reject(new Error('Excel file is empty'));
          return;
        }

        // Get expected columns and aliases
        const expectedColumns = EXPECTED_COLUMNS[formatType];
        const aliases = COLUMN_ALIASES[formatType];

        // Get original column names from first row
        const firstRow = rows[0] as Record<string, any>;
        const originalColumns = Object.keys(firstRow);

        // Create column mapping
        const columnMapping: Record<string, string> = {};
        const unmappedColumns: string[] = [];

        // Use custom mapping if provided, otherwise use auto-detection
        if (customMapping) {
          for (const originalCol of originalColumns) {
            if (customMapping[originalCol]) {
              columnMapping[originalCol] = customMapping[originalCol];
            } else {
              unmappedColumns.push(originalCol);
            }
          }
        } else {
          for (const originalCol of originalColumns) {
            const matchedCol = findMatchingColumn(originalCol, expectedColumns, aliases);
            if (matchedCol) {
              columnMapping[originalCol] = matchedCol;
            } else {
              unmappedColumns.push(originalCol);
            }
          }
        }

        // Transform data
        const formattedRows: Record<string, any>[] = [];

        for (const row of rows) {
          const formattedRow: Record<string, any> = {};
          
          // Track which expected columns have been set to handle duplicates
          const expectedColumnsSet = new Set<string>();

          // Map and format known columns
          for (const [originalCol, expectedCol] of Object.entries(columnMapping)) {
            const value = (row as Record<string, any>)[originalCol];
            // If multiple original columns map to the same expected column, use the first non-empty value
            if (!expectedColumnsSet.has(expectedCol) || !formattedRow[expectedCol] || formattedRow[expectedCol] === '') {
              formattedRow[expectedCol] = formatCellValue(value, expectedCol, formatType);
              expectedColumnsSet.add(expectedCol);
            }
          }

          // Add unmapped columns as-is (only if not using custom mapping)
          // When using custom mapping, only include mapped columns
          if (!customMapping && unmappedColumns.length > 0) {
            for (const unmappedCol of unmappedColumns) {
              const value = (row as Record<string, any>)[unmappedCol];
              if (value !== undefined && value !== null && value !== '') {
                formattedRow[`_${unmappedCol}`] = value;
              }
            }
          }

          formattedRows.push(formattedRow);
        }

        // Reorder columns to match expected order
        const orderedRows = formattedRows.map((row) => {
          const orderedRow: Record<string, any> = {};

          // Add columns in expected order
          for (const col of expectedColumns) {
            orderedRow[col] = row[col] !== undefined ? row[col] : '';
          }

          // Add unmapped columns at the end (prefixed with _)
          for (const key of Object.keys(row)) {
            if (key.startsWith('_') && !expectedColumns.includes(key)) {
              orderedRow[key] = row[key];
            }
          }

          return orderedRow;
        });

        resolve(orderedRows);
      } catch (error: any) {
        reject(new Error(`Failed to format Excel file: ${error.message}`));
      }
    };

    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Format Excel file columns to match import format
 */
export async function formatExcelFile(
  file: File,
  formatType: FormatType,
  customMapping?: Record<string, string>
): Promise<Blob> {
  // Use the data formatting function and convert to blob
  const orderedRows = await formatExcelFileToData(file, formatType, customMapping);
  
  // Create new worksheet
  const newWorksheet = XLSX.utils.json_to_sheet(orderedRows);

  // Set column widths based on data content
  const columnWidths: { wch: number }[] = [];
  const allColumns = Object.keys(orderedRows[0] || {});
  
  for (const col of allColumns) {
    let maxLength = col.length;
    // Check the first few rows to determine appropriate width
    for (let i = 0; i < Math.min(orderedRows.length, 100); i++) {
      const cellValue = orderedRows[i][col];
      if (cellValue !== undefined && cellValue !== null) {
        const cellLength = cellValue.toString().length;
        maxLength = Math.max(maxLength, cellLength);
      }
    }
    columnWidths.push({ wch: Math.min(Math.max(maxLength, 10), 50) });
  }
  newWorksheet['!cols'] = columnWidths;

  // Create new workbook
  const newWorkbook = XLSX.utils.book_new();
  const sheetName = formatType.charAt(0).toUpperCase() + formatType.slice(1);
  XLSX.utils.book_append_sheet(newWorkbook, newWorksheet, sheetName);

  // Convert to blob
  const excelBuffer = XLSX.write(newWorkbook, {
    type: 'array',
    bookType: 'xlsx',
  });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  return blob;
}

/**
 * Get column mapping preview without formatting the entire file
 */
export async function previewColumnMapping(
  file: File,
  formatType: FormatType
): Promise<{
  mappings: Array<{ original: string; mapped: string | null }>;
  unmapped: string[];
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const rows = XLSX.utils.sheet_to_json(worksheet, {
          defval: '',
          raw: false,
        });

        if (rows.length === 0) {
          reject(new Error('Excel file is empty'));
          return;
        }

        const firstRow = rows[0] as Record<string, any>;
        const originalColumns = Object.keys(firstRow);
        const expectedColumns = EXPECTED_COLUMNS[formatType];
        const aliases = COLUMN_ALIASES[formatType];

        const mappings: Array<{ original: string; mapped: string | null }> = [];
        const unmapped: string[] = [];

        for (const originalCol of originalColumns) {
          const matchedCol = findMatchingColumn(originalCol, expectedColumns, aliases);
          if (matchedCol) {
            mappings.push({ original: originalCol, mapped: matchedCol });
          } else {
            mappings.push({ original: originalCol, mapped: null });
            unmapped.push(originalCol);
          }
        }

        resolve({ mappings, unmapped });
      } catch (error: any) {
        reject(new Error(`Failed to preview column mapping: ${error.message}`));
      }
    };

    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

