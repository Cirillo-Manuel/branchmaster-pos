/**
 * eTIMS API Integration Service
 * Handles communication with KRA eTIMS API for fiscalization
 */

import { Timestamp } from 'firebase/firestore';
import { SaleTransaction, SaleItem, ETIMSConfiguration, ETIMSInvoice, ETIMSInvoiceLine, ETIMSBuyerDetails, ETIMSInvoiceSummary, ETIMSMetadata } from '@/types';
import { TaxType } from '@/types';
import { encrypt, decrypt } from '@/lib/utils/crypto-utils';
import logger from '@/lib/utils/logger';

export interface ETIMSResponse {
  success: boolean;
  invoiceNumber?: string; // CU Invoice Number
  fiscalSignature?: string;
  qrCode?: string;
  errorCode?: string;
  errorMessage?: string;
  timestamp?: string;
}

export interface ETIMSSubmitRequest {
  invoice: ETIMSInvoice;
  configuration: ETIMSConfiguration;
}

/**
 * Encrypt sensitive eTIMS credentials using AES-256-GCM
 */
export const encryptETIMSCredentials = (value: string): string => {
  if (!value || value.trim() === '') {
    return '';
  }
  try {
    return encrypt(value);
  } catch (error: any) {
    logger.error('Error encrypting eTIMS credentials:', error.message);
    throw new Error('Failed to encrypt eTIMS credentials');
  }
};

/**
 * Decrypt eTIMS credentials
 */
export const decryptETIMSCredentials = (encrypted: string): string => {
  if (!encrypted || encrypted.trim() === '') {
    return '';
  }
  try {
    return decrypt(encrypted);
  } catch (error: any) {
    logger.error('Error decrypting eTIMS credentials:', error.message);
    // Return empty string on decryption failure (graceful degradation)
    return '';
  }
};

/**
 * Convert SaleTransaction to eTIMS Invoice format
 */
export const convertTransactionToETIMSInvoice = (
  transaction: SaleTransaction,
  companyName: string,
  branchName: string,
  sellerKraPin: string,
  originalInvoiceNumber?: string, // For credit notes - reference to original invoice
  customerName?: string, // Customer name for buyer details
  customerTaxId?: string // Customer KRA PIN for buyer details
): ETIMSInvoice => {
  // Convert transaction items to eTIMS invoice lines
  // Note: eTIMS only cares about sale amounts (unitPrice, tax, total)
  // Cost prices and profit are internal and not sent to eTIMS
  // OOS flags don't affect eTIMS submission - transactions with OOS items
  // can still be submitted to eTIMS normally
  // For credit notes (returns), originalInvoiceNumber references the original fiscalized invoice
  const invoiceLines: ETIMSInvoiceLine[] = transaction.items.map((item, index) => ({
    lineNumber: index + 1,
    itemCode: item.sku || item.productId.substring(0, 20), // Use SKU or product ID
    itemName: item.productName.substring(0, 100), // Max 100 chars
    itemType: 'GOODS', // or 'SERVICES'
    quantity: item.quantity,
    unitOfMeasure: 'PCS', // Default, should come from product
    unitPrice: item.unitPrice, // Sale price (not cost price)
    taxRate: item.taxRate,
    taxAmount: item.taxAmount,
    total: item.total, // Sale total (not profit)
    discount: item.discountAmount || 0,
    // Note: costPrice, profit, and oos flag are NOT sent to eTIMS
    // eTIMS only needs sale amounts for tax compliance
  }));

  const invoiceSummary: ETIMSInvoiceSummary = {
    grossAmount: transaction.subtotal,
    discountTotal: transaction.discountAmount,
    taxAmount: transaction.taxAmount,
    netAmount: transaction.total,
    paymentMode: mapPaymentMethodToETIMS(transaction.paymentMethod),
  };

  const buyerDetails: ETIMSBuyerDetails = {
    buyerName: customerName || undefined, // Customer name for eTIMS
    buyerTin: customerTaxId || undefined, // Customer KRA PIN for eTIMS
    // Note: buyerTin is the KRA PIN (taxId) from customer record
    // This is required for B2B transactions and helps with tax compliance
  };

  const metadata: ETIMSMetadata = {
    currency: 'KES',
    exchangeRate: 1,
    origin: 'DESKTOP', // or 'WEB', 'MOBILE'
    branchId: transaction.branchId,
  };

  return {
    invoiceId: transaction.id,
    invoiceNumber: transaction.transactionNumber,
    invoiceDate: transaction.createdAt,
    buyerDetails,
    invoiceLines,
    invoiceSummary,
    metadata,
    // For credit notes, reference the original invoice
    originalInvoiceNumber: originalInvoiceNumber || (transaction.invoiceType === 'credit_note' ? undefined : undefined),
    // Note: eTIMS requires credit notes to reference the original fiscalized invoice
    // This is handled by passing originalInvoiceNumber when converting credit note transactions
  };
};

/**
 * Map PaymentMethod to eTIMS payment mode string
 */
const mapPaymentMethodToETIMS = (method: string): string => {
  const mapping: Record<string, string> = {
    'cash': 'CASH',
    'mpesa': 'MPESA',
    'card': 'CARD',
    'bank_transfer': 'BANK_TRANSFER',
    'credit': 'CREDIT',
    'mixed': 'MIXED',
  };
  return mapping[method.toLowerCase()] || 'CASH';
};

/**
 * Submit invoice to eTIMS API
 */
export const submitInvoiceToETIMS = async (
  invoice: ETIMSInvoice,
  configuration: ETIMSConfiguration
): Promise<ETIMSResponse> => {
  try {
    const apiUrl = configuration.environment === 'production'
      ? 'https://etims.kra.go.ke/api' // Production URL (verify with KRA)
      : 'https://etims-sandbox.kra.go.ke/api'; // Sandbox URL (verify with KRA)

    // Decrypt credentials
    const apiKey = decryptETIMSCredentials(configuration.apiKey);
    const apiSecret = decryptETIMSCredentials(configuration.apiSecret);

    // Prepare request payload according to KRA eTIMS API specification
    const payload = {
      deviceId: configuration.deviceId,
      controlUnitId: configuration.controlUnitId,
      invoice: {
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate.toDate().toISOString(),
        buyerDetails: invoice.buyerDetails,
        invoiceLines: invoice.invoiceLines,
        invoiceSummary: invoice.invoiceSummary,
        metadata: invoice.metadata,
      },
    };

    // Make API call to eTIMS
    const response = await fetch(`${apiUrl}/invoices/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'X-API-Key': apiKey,
        'X-API-Secret': apiSecret,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
      return {
        success: false,
        errorCode: errorData.errorCode || 'UNKNOWN_ERROR',
        errorMessage: errorData.message || `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const data = await response.json();

    // Parse eTIMS response (structure may vary - verify with KRA documentation)
    return {
      success: true,
      invoiceNumber: data.invoiceNumber || data.cuInvoiceNumber,
      fiscalSignature: data.fiscalSignature || data.signature,
      qrCode: data.qrCode || data.qrCodeData,
      timestamp: data.timestamp || new Date().toISOString(),
    };
  } catch (error: any) {
    logger.error('Error submitting invoice to eTIMS:', error);
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      errorMessage: error.message || 'Failed to connect to eTIMS API',
    };
  }
};

/**
 * Retry eTIMS submission with exponential backoff
 */
export const retryETIMSSubmission = async (
  invoice: ETIMSInvoice,
  configuration: ETIMSConfiguration,
  maxAttempts: number = 3
): Promise<ETIMSResponse> => {
  let attempt = 0;
  let lastError: ETIMSResponse | null = null;

  while (attempt < maxAttempts) {
    attempt++;
    
    const response = await submitInvoiceToETIMS(invoice, configuration);
    
    if (response.success) {
      return response;
    }

    lastError = response;

    // Exponential backoff: 1s, 2s, 4s
    if (attempt < maxAttempts) {
      const delay = Math.pow(2, attempt - 1) * 1000;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  return lastError || {
    success: false,
    errorCode: 'MAX_RETRIES_EXCEEDED',
    errorMessage: 'Maximum retry attempts reached',
  };
};

/**
 * Validate eTIMS configuration
 */
export const validateETIMSConfiguration = (config: ETIMSConfiguration): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];

  if (!config.deviceId || config.deviceId.trim() === '') {
    errors.push('Device ID is required');
  }

  if (!config.controlUnitId || config.controlUnitId.trim() === '') {
    errors.push('Control Unit ID is required');
  }

  if (!config.apiKey || config.apiKey.trim() === '') {
    errors.push('API Key is required');
  }

  if (!config.apiSecret || config.apiSecret.trim() === '') {
    errors.push('API Secret is required');
  }

  if (!['sandbox', 'production'].includes(config.environment)) {
    errors.push('Environment must be sandbox or production');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

/**
 * Test eTIMS connection
 */
export const testETIMSConnection = async (configuration: ETIMSConfiguration): Promise<{ success: boolean; message: string }> => {
  try {
    const validation = validateETIMSConfiguration(configuration);
    if (!validation.valid) {
      return {
        success: false,
        message: `Configuration invalid: ${validation.errors.join(', ')}`,
      };
    }

    // Create a test invoice
    const testInvoice: ETIMSInvoice = {
      invoiceId: 'test-' + Date.now(),
      invoiceNumber: 'TEST-001',
      invoiceDate: Timestamp.now(),
      buyerDetails: {
        buyerName: 'Test Buyer',
      },
      invoiceLines: [{
        lineNumber: 1,
        itemCode: 'TEST-ITEM',
        itemName: 'Test Item',
        itemType: 'GOODS',
        quantity: 1,
        unitOfMeasure: 'PCS',
        unitPrice: 100,
        taxRate: 0.16,
        taxAmount: 16,
        total: 116,
      }],
      invoiceSummary: {
        grossAmount: 100,
        discountTotal: 0,
        taxAmount: 16,
        netAmount: 116,
        paymentMode: 'CASH',
      },
      metadata: {
        currency: 'KES',
        exchangeRate: 1,
        origin: 'DESKTOP',
        branchId: 'test-branch',
      },
    };

    const response = await submitInvoiceToETIMS(testInvoice, configuration);
    
    if (response.success) {
      return {
        success: true,
        message: 'eTIMS connection successful',
      };
    } else {
      return {
        success: false,
        message: `eTIMS connection failed: ${response.errorMessage}`,
      };
    }
  } catch (error: any) {
    return {
      success: false,
      message: `Error testing connection: ${error.message}`,
    };
  }
};

