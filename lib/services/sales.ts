import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
  Timestamp,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { SaleTransaction, TransactionStatus } from '@/types';
import { getCustomer } from './customers';
import { getBranch } from './branches';

export interface SalesInvoiceListItem {
  id: string;
  date: Date;
  invoiceNo: string;
  branchName: string;
  partyName: string;
  status: TransactionStatus;
  invoiceTotal: number;
  balanceDue: number;
  paymentMethod?: string;
  mpesaStatus?: 'pending' | 'completed' | 'failed';
  mpesaReceiptNumber?: string;
}

// Get sales invoices with customer and branch names
export const getSalesInvoices = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<SalesInvoiceListItem[]> => {
  try {
    const transactionsRef = collection(db, 'transactions');
    let q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        transactionsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    const invoices: SalesInvoiceListItem[] = [];

    // Cache for branches and customers to avoid repeated fetches
    const branchCache = new Map<string, string>();
    const customerCache = new Map<string, string>();

    for (const docSnapshot of snapshot.docs) {
      const transaction = { id: docSnapshot.id, ...docSnapshot.data() } as SaleTransaction;
      
      // Get branch name
      let branchName = 'Unknown Branch';
      if (transaction.branchId) {
        if (branchCache.has(transaction.branchId)) {
          branchName = branchCache.get(transaction.branchId)!;
        } else {
          const branch = await getBranch(transaction.branchId);
          if (branch) {
            branchName = branch.name;
            branchCache.set(transaction.branchId, branchName);
          }
        }
      }

      // Get customer name
      let partyName = 'Walk-in Customer';
      if (transaction.customerId) {
        if (customerCache.has(transaction.customerId)) {
          partyName = customerCache.get(transaction.customerId)!;
        } else {
          const customer = await getCustomer(transaction.customerId);
          if (customer) {
            partyName = customer.name;
            customerCache.set(transaction.customerId, partyName);
          }
        }
      }

      // Calculate balance due
      // For credit sales, balance due is the full amount (unless partially paid)
      // For cash sales, balance due is 0 if fully paid
      let balanceDue = 0;
      if (transaction.status === TransactionStatus.COMPLETED) {
        // Calculate total paid from payment details
        const totalPaid = 
          (transaction.paymentDetails?.cashAmount || 0) +
          (transaction.paymentDetails?.mpesaAmount || 0) +
          (transaction.paymentDetails?.cardAmount || 0) +
          (transaction.paymentDetails?.bankTransferAmount || 0);
        
        // If invoice type is credit, the full amount is due unless partially paid
        // For other invoice types, balance is remaining unpaid amount
        balanceDue = transaction.total - totalPaid;
        
        // Ensure balance due is not negative
        if (balanceDue < 0) balanceDue = 0;
      }

      invoices.push({
        id: transaction.id,
        date: transaction.createdAt.toDate(),
        invoiceNo: transaction.transactionNumber || transaction.receiptNumber || transaction.id,
        branchName,
        partyName,
        status: transaction.status,
        invoiceTotal: transaction.total,
        balanceDue,
        paymentMethod: transaction.paymentMethod,
        mpesaStatus: transaction.paymentDetails?.mpesaStatus,
        mpesaReceiptNumber: transaction.paymentDetails?.mpesaReceiptNumber,
      });
    }

    return invoices;
  } catch (error) {
    console.error('Error getting sales invoices:', error);
    return [];
  }
};

