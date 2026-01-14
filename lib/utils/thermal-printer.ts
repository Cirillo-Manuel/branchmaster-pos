/**
 * Thermal printer utilities
 * Converts receipt data to ESC/POS commands for thermal printers
 * Web version uses browser print
 */

import { SaleTransaction } from '@/types';
import { formatCurrency } from './format';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';

// ESC/POS command constants
const ESC = '\x1B';
const GS = '\x1D';

export interface ThermalPrintOptions {
  printerName?: string;
  paperWidth?: number; // 58mm or 80mm
  copies?: number;
}

/**
 * Generate ESC/POS commands for a receipt
 */
export function generateEscPosCommands(
  transaction: SaleTransaction,
  branch?: { name?: string; address?: string; phone?: string; email?: string },
  options: ThermalPrintOptions = {}
): Uint8Array {
  const paperWidth = options.paperWidth || 80; // Default to 80mm
  const charsPerLine = paperWidth === 58 ? 32 : 48; // Approximate characters per line
  
  const commands: number[] = [];
  
  // Initialize printer
  commands.push(...encodeString(ESC + '@')); // Initialize
  
  // Set alignment center
  commands.push(...encodeString(ESC + 'a' + '\x01')); // Center align
  
  // Print header
  const header = branch?.name || 'RECEIPT';
  commands.push(...encodeString(header + '\n'));
  commands.push(...encodeString(ESC + 'a' + '\x00')); // Left align
  
  // Branch info
  if (branch?.address) {
    commands.push(...encodeString(branch.address + '\n'));
  }
  if (branch?.phone) {
    commands.push(...encodeString(`Tel: ${branch.phone}\n`));
  }
  if (branch?.email) {
    commands.push(...encodeString(branch.email + '\n'));
  }
  
  // Divider
  commands.push(...encodeString('-'.repeat(charsPerLine) + '\n'));
  
  // Transaction info
  commands.push(...encodeString(`Receipt #: ${transaction.transactionNumber}\n`));
  const dateValue = transaction.createdAt instanceof Date 
    ? transaction.createdAt 
    : transaction.createdAt && typeof transaction.createdAt === 'object' && 'toDate' in transaction.createdAt
    ? (transaction.createdAt as any).toDate()
    : new Date(transaction.createdAt as any);
  commands.push(...encodeString(`Date: ${format(dateValue, 'dd/MM/yyyy HH:mm')}\n`));
  
  if (transaction.cashierId) {
    commands.push(...encodeString(`Cashier: ${transaction.cashierId.substring(0, 8)}\n`));
  }
  
  // Divider
  commands.push(...encodeString('-'.repeat(charsPerLine) + '\n'));
  
  // Items
  for (const item of transaction.items) {
    // Item name (may wrap)
    const name = item.productName.substring(0, charsPerLine - 20);
    commands.push(...encodeString(name + '\n'));
    
    // Quantity, price, total
    const line = `${item.quantity}x ${formatCurrency(item.unitPrice)} = ${formatCurrency(item.total)}`;
    commands.push(...encodeString(line.padStart(charsPerLine) + '\n'));
    
    if (item.taxAmount > 0) {
      commands.push(...encodeString(`  Tax: ${formatCurrency(item.taxAmount)}\n`));
    }
  }
  
  // Divider
  commands.push(...encodeString('-'.repeat(charsPerLine) + '\n'));
  
  // Totals
  commands.push(...encodeString(`Subtotal: ${formatCurrency(transaction.subtotal).padStart(charsPerLine - 9)}\n`));
  
  if (transaction.taxAmount > 0) {
    commands.push(...encodeString(`Tax: ${formatCurrency(transaction.taxAmount).padStart(charsPerLine - 4)}\n`));
  }
  
  if (transaction.discountAmount > 0) {
    commands.push(...encodeString(`Discount: -${formatCurrency(transaction.discountAmount).padStart(charsPerLine - 10)}\n`));
  }
  
  // Total (bold)
  commands.push(...encodeString(ESC + 'E' + '\x01')); // Bold on
  commands.push(...encodeString(`TOTAL: ${formatCurrency(transaction.total).padStart(charsPerLine - 6)}\n`));
  commands.push(...encodeString(ESC + 'E' + '\x00')); // Bold off
  
  // Payment info
  if (transaction.paymentDetails) {
    commands.push(...encodeString('-'.repeat(charsPerLine) + '\n'));
    commands.push(...encodeString(`Payment: ${transaction.paymentMethod}\n`));
    
    if (transaction.paymentDetails.cashAmount) {
      commands.push(...encodeString(`Cash: ${formatCurrency(transaction.paymentDetails.cashAmount)}\n`));
    }
    
    if (transaction.paymentDetails.change && transaction.paymentDetails.change > 0) {
      commands.push(...encodeString(`Change: ${formatCurrency(transaction.paymentDetails.change)}\n`));
    }
    
    if (transaction.paymentDetails.mpesaTransactionCode) {
      commands.push(...encodeString(`M-Pesa: ${transaction.paymentDetails.mpesaTransactionCode}\n`));
    }
  }
  
  // eTIMS info
  if (transaction.isFiscalized) {
    commands.push(...encodeString('-'.repeat(charsPerLine) + '\n'));
    commands.push(...encodeString(ESC + 'a' + '\x01')); // Center
    commands.push(...encodeString('eTIMS FISCAL\n'));
    commands.push(...encodeString(ESC + 'a' + '\x00')); // Left
    
    if (transaction.cuInvoiceNumber) {
      commands.push(...encodeString(`CU Invoice: ${transaction.cuInvoiceNumber}\n`));
    }
    
    if (transaction.fiscalSignature) {
      commands.push(...encodeString(`Signature: ${transaction.fiscalSignature.substring(0, charsPerLine - 11)}\n`));
    }
  }
  
  // Footer
  commands.push(...encodeString('-'.repeat(charsPerLine) + '\n'));
  commands.push(...encodeString(ESC + 'a' + '\x01')); // Center
  commands.push(...encodeString('Thank you for your business!\n'));
  commands.push(...encodeString(ESC + 'a' + '\x00')); // Left
  
  // Cut paper
  commands.push(...encodeString('\n\n\n')); // Feed paper
  commands.push(...encodeString(GS + 'V' + '\x41' + '\x03')); // Partial cut
  
  return new Uint8Array(commands);
}

function encodeString(str: string): number[] {
  return Array.from(new TextEncoder().encode(str));
}

/**
 * Print receipt using browser print (web version)
 */
export async function printReceipt(
  transaction: SaleTransaction,
  branch?: { name?: string; address?: string; phone?: string; email?: string },
  options: ThermalPrintOptions = {}
): Promise<void> {
  // Web version: Use browser print
  if (typeof window !== 'undefined') {
    window.print();
  }
}

