import { Timestamp } from 'firebase/firestore';
import { getBranchTransactions } from './pos';
import { getProductStockMovements } from './inventory';
import { getSalesReturns, getSalesReturn } from './sales-returns';
import { getPurchaseBills, getPurchaseBill } from './purchase-bills';
import { getPurchaseReturns, getPurchaseReturn } from './purchase-returns';
import { getCompanyTransfers } from './transfers';
import { SaleTransaction, StockMovement, SalesReturn, PurchaseBill, PurchaseReturn, Transfer } from '@/types';

export interface ProductLedgerEntry {
  id: string;
  date: Timestamp;
  type: 'sale' | 'purchase' | 'return' | 'transfer_in' | 'transfer_out' | 'adjustment' | 'other';
  reference: string;
  quantity: number;
  unitPrice?: number;
  total?: number;
  balance: number; // Running balance after this transaction
  branchId?: string;
  branchName?: string;
  notes?: string;
}

/**
 * Get transaction ledger for a specific product
 * Combines sales, purchases, returns, transfers, and stock movements
 */
export const getProductLedger = async (
  companyId: string,
  productId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<ProductLedgerEntry[]> => {
  try {
    const entries: ProductLedgerEntry[] = [];
    
    // Get current inventory to start balance calculation
    let selectedInventory: { quantity: number } | null = null;
    if (branchId) {
      const { getInventory } = await import('./inventory');
      const inventory = await getInventory(companyId, branchId, productId);
      if (inventory) {
        selectedInventory = inventory;
      }
    }

    // Get stock movements (includes adjustments, transfers, etc.)
    if (branchId) {
      const movements = await getProductStockMovements(companyId, branchId, productId, limitCount);
      
      for (const movement of movements) {
        entries.push({
          id: movement.id,
          date: movement.timestamp,
          type: getMovementType(movement.type),
          reference: movement.reference,
          quantity: movement.quantity,
          unitPrice: movement.unitCost,
          total: movement.totalCost,
          balance: 0, // Will be calculated later
          branchId: movement.branchId,
          notes: movement.notes,
        });
      }
    }

    // Get sales transactions
    if (branchId) {
      const transactions = await getBranchTransactions(companyId, branchId, undefined, undefined, limitCount);
      
      for (const transaction of transactions) {
        const item = transaction.items.find(i => i.productId === productId);
        if (item) {
          entries.push({
            id: `${transaction.id}_sale`,
            date: transaction.createdAt,
            type: 'sale',
            reference: transaction.transactionNumber,
            quantity: item.quantity,
            unitPrice: item.unitPrice || 0,
            total: item.total,
            balance: 0, // Will be calculated later
            branchId: transaction.branchId,
            notes: transaction.notes,
          });
        }
      }
    }

    // Get sales returns
    const salesReturnsList = await getSalesReturns(companyId, branchId, limitCount);
    for (const returnListItem of salesReturnsList) {
      const return_ = await getSalesReturn(returnListItem.id);
      if (return_) {
        const item = return_.items.find(i => i.productId === productId);
        if (item) {
          entries.push({
            id: `${return_.id}_return`,
            date: return_.createdAt,
            type: 'return',
            reference: return_.returnNumber,
            quantity: item.quantity,
            unitPrice: item.unitPrice || 0,
            total: item.total,
            balance: 0, // Will be calculated later
            branchId: return_.branchId,
            notes: return_.reason,
          });
        }
      }
    }

    // Get purchase bills
    const purchaseBillsList = await getPurchaseBills(companyId, branchId, limitCount);
    for (const billListItem of purchaseBillsList) {
      const bill = await getPurchaseBill(billListItem.id);
      if (bill) {
        const item = bill.items.find(i => i.productId === productId);
        if (item) {
          entries.push({
            id: `${bill.id}_purchase`,
            date: bill.billDate,
            type: 'purchase',
            reference: bill.billNumber,
            quantity: item.quantity,
            unitPrice: item.unitCost || 0,
            total: item.total,
            balance: 0, // Will be calculated later
            branchId: bill.branchId,
          });
        }
      }
    }

    // Get purchase returns
    const purchaseReturnsList = await getPurchaseReturns(companyId, branchId, limitCount);
    for (const returnListItem of purchaseReturnsList) {
      const return_ = await getPurchaseReturn(returnListItem.id);
      if (return_) {
        const item = return_.items.find(i => i.productId === productId);
        if (item) {
          entries.push({
            id: `${return_.id}_purchase_return`,
            date: return_.createdAt,
            type: 'return',
            reference: return_.returnNumber,
            quantity: item.quantity,
            unitPrice: item.unitCost || 0,
            total: item.total,
            balance: 0, // Will be calculated later
            branchId: return_.branchId,
            notes: return_.reason,
          });
        }
      }
    }

    // Get transfers
    const transfers = await getCompanyTransfers(companyId, branchId, undefined, limitCount);
    for (const transfer of transfers) {
      const item = transfer.items.find(i => i.productId === productId);
      if (item && transfer.status === 'completed') {
        if (transfer.toBranchId === branchId) {
          // Transfer in
          entries.push({
            id: `${transfer.id}_transfer_in`,
            date: transfer.completedAt || transfer.createdAt,
            type: 'transfer_in',
            reference: transfer.transferNumber,
            quantity: item.quantity,
            balance: 0, // Will be calculated later
            branchId: transfer.toBranchId,
            notes: `From ${transfer.fromBranchId}`,
          });
        } else if (transfer.fromBranchId === branchId) {
          // Transfer out
          entries.push({
            id: `${transfer.id}_transfer_out`,
            date: transfer.completedAt || transfer.createdAt,
            type: 'transfer_out',
            reference: transfer.transferNumber,
            quantity: item.quantity,
            balance: 0, // Will be calculated later
            branchId: transfer.fromBranchId,
            notes: `To ${transfer.toBranchId}`,
          });
        }
      }
    }

    // Sort by date (oldest first) to calculate running balance forward
    entries.sort((a, b) => {
      const dateA = a.date.toMillis();
      const dateB = b.date.toMillis();
      return dateA - dateB;
    });

    // Calculate running balance forward from the beginning
    // Start with current inventory and work backwards to find starting balance
    let currentBalance = selectedInventory?.quantity || 0;
    
    // First pass: work backwards to find starting balance
    for (let i = entries.length - 1; i >= 0; i--) {
      const entry = entries[i];
      if (entry.type === 'sale' || entry.type === 'transfer_out') {
        currentBalance += entry.quantity; // Add back what was sold/transferred
      } else if (entry.type === 'purchase' || entry.type === 'transfer_in') {
        currentBalance -= entry.quantity; // Subtract what was purchased/transferred in
      } else if (entry.type === 'return') {
        // Sales returns add stock, purchase returns remove stock
        // We'll need to check the actual return type, but for now assume it adds stock
        currentBalance -= entry.quantity;
      } else if (entry.type === 'adjustment') {
        // Adjustments can increase or decrease - this is a simplification
        currentBalance -= entry.quantity;
      }
    }
    
    // Second pass: calculate balance forward from starting balance
    let balance = currentBalance;
    for (const entry of entries) {
      if (entry.type === 'sale' || entry.type === 'transfer_out') {
        balance -= entry.quantity;
      } else if (entry.type === 'purchase' || entry.type === 'transfer_in') {
        balance += entry.quantity;
      } else if (entry.type === 'return') {
        balance += entry.quantity; // Returns add stock back
      } else if (entry.type === 'adjustment') {
        balance += entry.quantity; // Adjustments can go either way
      }
      entry.balance = balance;
    }

    // Sort by date (newest first) for display
    entries.sort((a, b) => {
      const dateA = a.date.toMillis();
      const dateB = b.date.toMillis();
      return dateB - dateA;
    });

    // Sort by date (newest first) for display
    entries.sort((a, b) => {
      const dateA = a.date.toMillis();
      const dateB = b.date.toMillis();
      return dateB - dateA;
    });

    return entries.slice(0, limitCount);
  } catch (error) {
    console.error('Error getting product ledger:', error);
    return [];
  }
};

function getMovementType(movementType: string): ProductLedgerEntry['type'] {
  switch (movementType) {
    case 'sale':
      return 'sale';
    case 'purchase':
      return 'purchase';
    case 'return':
      return 'return';
    case 'transfer_in':
      return 'transfer_in';
    case 'transfer_out':
      return 'transfer_out';
    case 'adjustment_increase':
    case 'adjustment_decrease':
      return 'adjustment';
    default:
      return 'other';
  }
}

