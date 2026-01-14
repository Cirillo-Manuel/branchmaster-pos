import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { Customer } from '@/types';
import { getCustomers } from './customers';
import { getCompany } from './companies';
import { getBranch } from './branches';
import { formatCurrency } from '@/lib/utils/format';

export interface CustomerWithBalance extends Customer {
  outstandingInvoices?: Array<{
    invoiceNo: string;
    date: Date;
    amount: number;
    balanceDue: number;
  }>;
}

/**
 * Get customers with outstanding balances
 */
export const getCustomersWithBalances = async (
  companyId: string,
  branchId?: string,
  minBalance: number = 0
): Promise<CustomerWithBalance[]> => {
  try {
    // Get all customers
    const customers = await getCustomers(companyId, branchId, 1000);
    
    // Filter customers with positive balances (they owe money)
    const customersWithBalances = customers.filter(
      (customer) => customer.currentBalance > minBalance && customer.isActive
    );

    // Sort by balance descending (highest debt first)
    customersWithBalances.sort((a, b) => b.currentBalance - a.currentBalance);

    return customersWithBalances;
  } catch (error) {
    console.error('Error getting customers with balances:', error);
    return [];
  }
};

/**
 * Format reminder message for customer
 */
export const formatReminderMessage = (
  customer: Customer,
  companyName?: string,
  branchName?: string,
  customMessage?: string
): string => {
  if (customMessage) {
    // Replace placeholders in custom message
    return customMessage
      .replace(/{customerName}/g, customer.name)
      .replace(/{balance}/g, formatCurrency(customer.currentBalance))
      .replace(/{companyName}/g, companyName || '')
      .replace(/{branchName}/g, branchName || '');
  }

  // Default message
  let message = '';
  if (companyName) {
    message += `${companyName}\n`;
  }
  if (branchName) {
    message += `${branchName}\n`;
  }
  message += '\n';
  message += `Dear ${customer.name},\n\n`;
  message += `This is a friendly reminder that you have an outstanding balance of ${formatCurrency(customer.currentBalance)}.\n\n`;
  message += `Please make payment at your earliest convenience.\n\n`;
  if (companyName) {
    message += `Thank you,\n${companyName}`;
  }
  
  return message;
};

/**
 * Get customer's outstanding invoices
 */
export const getCustomerOutstandingInvoices = async (
  customerId: string,
  companyId: string
): Promise<Array<{
  invoiceNo: string;
  date: Date;
  amount: number;
  balanceDue: number;
}>> => {
  try {
    const transactionsRef = collection(db, 'transactions');
    const q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('customerId', '==', customerId),
      where('status', '==', 'completed'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const snapshot = await getDocs(q);
    const invoices: Array<{
      invoiceNo: string;
      date: Date;
      amount: number;
      balanceDue: number;
    }> = [];

    snapshot.docs.forEach((doc) => {
      const transaction = doc.data();
      const totalPaid =
        (transaction.paymentDetails?.cashAmount || 0) +
        (transaction.paymentDetails?.mpesaAmount || 0) +
        (transaction.paymentDetails?.cardAmount || 0) +
        (transaction.paymentDetails?.bankTransferAmount || 0);
      
      const balanceDue = transaction.total - totalPaid;
      
      // Only include invoices with outstanding balance
      if (balanceDue > 0 || transaction.paymentMethod === 'credit') {
        invoices.push({
          invoiceNo: transaction.transactionNumber || transaction.receiptNumber || doc.id,
          date: transaction.createdAt?.toDate?.() || new Date(transaction.createdAt),
          amount: transaction.total,
          balanceDue: balanceDue > 0 ? balanceDue : transaction.total,
        });
      }
    });

    return invoices;
  } catch (error) {
    console.error('Error getting customer outstanding invoices:', error);
    return [];
  }
};

