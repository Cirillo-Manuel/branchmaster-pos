import { Timestamp, collection, query, where, getDocs, orderBy, limit as limitQuery } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { getSalesInvoices } from './sales';
import { getPurchaseBills } from './purchase-bills';
import { getPayIns, getPayIns as getPayInsService } from './pay-ins';
import { getPayOuts, getPayOuts as getPayOutsService } from './pay-outs';
import { getCustomers } from './customers';
import { getSuppliers } from './suppliers';
import { getSalesReturns } from './sales-returns';
import { getPurchaseReturns } from './purchase-returns';
import { CustomerLedger, SupplierLedger, AccountLedger } from '@/types';

/**
 * Get customer ledger (all transactions affecting customer balance)
 */
export const getCustomerLedger = async (
  customerId: string,
  companyId: string,
  startDate?: Date,
  endDate?: Date
): Promise<CustomerLedger[]> => {
  try {
    const entries: CustomerLedger[] = [];
    const customer = (await getCustomers(companyId, undefined, undefined)).find((c) => c.id === customerId);
    
    if (!customer) {
      return [];
    }

    const openingBalance = customer.currentBalance;
    let runningBalance = openingBalance;

    // Get all sales invoices - we'll need to filter by customerId from transaction data
    // Since SalesInvoiceListItem doesn't include customerId, we need to query transactions directly
    const transactionsRef = collection(db, 'transactions');
    let q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('customerId', '==', customerId),
      orderBy('createdAt', 'desc'),
      limitQuery(1000)
    );
    const snapshot = await getDocs(q);
    const transactions = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    }));
    
    // Convert to invoice-like format and filter by date
    const filteredInvoices = transactions
      .filter((t: any) => {
        const tDate = t.createdAt?.toDate ? t.createdAt.toDate() : new Date(t.createdAt);
        if (startDate && tDate < startDate) return false;
        if (endDate && tDate > endDate) return false;
        return true;
      })
      .map((t: any) => {
        const totalPaid = (t.paymentDetails?.cashAmount || 0) + (t.paymentDetails?.mpesaAmount || 0) + 
          (t.paymentDetails?.cardAmount || 0) + (t.paymentDetails?.bankTransferAmount || 0);
        return {
          id: t.id,
          date: t.createdAt?.toDate ? t.createdAt.toDate() : new Date(t.createdAt),
          invoiceNo: t.transactionNumber || t.id,
          branchName: '', // Will be populated if needed
          partyName: '', // Will be populated if needed
          status: t.status,
          invoiceTotal: t.total || 0,
          total: t.total || 0,
          balanceDue: (t.total || 0) - totalPaid,
          paymentMethod: t.paymentMethod,
          invoiceNumber: t.transactionNumber || t.id,
        };
      });

    // Add sales entries (debit - customer owes)
    filteredInvoices.forEach((invoice) => {
      if (invoice.paymentMethod === 'credit' || invoice.balanceDue > 0) {
        entries.push({
          id: `invoice_${invoice.id}`,
          date: invoice.date,
          type: 'debit',
          amount: invoice.total,
          balance: runningBalance + invoice.total,
          reference: invoice.invoiceNumber,
          description: `Sale - ${invoice.invoiceNumber}`,
          category: 'sale',
          customerId,
          transactionId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
        });
        runningBalance += invoice.total;
      }
    });

    // Get sales returns (credit - reduce what customer owes)
    // Query directly to filter by customerId
    const returnsRef = collection(db, 'salesReturns');
    const returnsQuery = query(
      returnsRef,
      where('companyId', '==', companyId),
      where('customerId', '==', customerId),
      orderBy('createdAt', 'desc'),
      limitQuery(1000)
    );
    const returnsSnapshot = await getDocs(returnsQuery);
    const returnsData = returnsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    }));
    
    const filteredReturns = returnsData
      .filter((ret: any) => {
        const retDate = ret.createdAt?.toDate ? ret.createdAt.toDate() : new Date(ret.createdAt);
        if (startDate && retDate < startDate) return false;
        if (endDate && retDate > endDate) return false;
        return true;
      })
      .map((ret: any) => ({
        id: ret.id,
        date: ret.createdAt?.toDate ? ret.createdAt.toDate() : new Date(ret.createdAt),
        returnNumber: ret.returnNumber || ret.id,
        total: ret.total || 0,
        status: ret.status || 'completed',
      }));

    filteredReturns.forEach((ret) => {
      entries.push({
        id: `return_${ret.id}`,
        date: ret.date,
        type: 'credit',
        amount: ret.total,
        balance: runningBalance - ret.total,
        reference: ret.returnNumber,
        description: `Sales Return - ${ret.returnNumber}`,
        category: 'return',
        customerId,
        transactionId: ret.id,
      });
      runningBalance -= ret.total;
    });

    // Get pay-ins related to this customer (credit payments)
    const payIns = await getPayInsService(companyId, undefined, undefined, startDate, endDate, 1000);
    const customerPayIns = payIns.filter(
      (pi) => pi.source === 'customer_payment' && pi.reference?.includes(customerId)
    );

    customerPayIns.forEach((payIn) => {
      entries.push({
        id: `payin_${payIn.id}`,
        date: payIn.date,
        type: 'credit',
        amount: payIn.amount,
        balance: runningBalance - payIn.amount,
        reference: payIn.payInNumber,
        description: payIn.description,
        category: 'payment',
        paymentMethod: payIn.paymentMethod,
        customerId,
        paymentId: payIn.id,
      });
      runningBalance -= payIn.amount;
    });

    // Sort by date ascending
    entries.sort((a, b) => a.date.toMillis() - b.date.toMillis());

    // Recalculate running balance from opening balance
    let currentBalance = openingBalance;
    entries.forEach((entry) => {
      currentBalance += entry.type === 'debit' ? entry.amount : -entry.amount;
      entry.balance = currentBalance;
    });

    return entries;
  } catch (error) {
    console.error('Error getting customer ledger:', error);
    return [];
  }
};

/**
 * Get supplier ledger (all transactions affecting supplier balance)
 */
export const getSupplierLedger = async (
  supplierId: string,
  companyId: string,
  startDate?: Date,
  endDate?: Date
): Promise<SupplierLedger[]> => {
  try {
    const entries: SupplierLedger[] = [];
    const suppliers = await getSuppliers(companyId);
    const supplier = suppliers.find((s) => s.id === supplierId);
    
    if (!supplier) {
      return [];
    }

    const openingBalance = supplier.currentBalance;
    let runningBalance = openingBalance;

    // Get all purchase bills for this supplier
    // Query directly to filter by supplierId
    const billsRef = collection(db, 'purchaseBills');
    const billsQuery = query(
      billsRef,
      where('companyId', '==', companyId),
      where('supplierId', '==', supplierId),
      orderBy('createdAt', 'desc'),
      limitQuery(1000)
    );
    const billsSnapshot = await getDocs(billsQuery);
    const bills = billsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    }));
    const filteredBills = bills.filter((bill: any) => {
      const billDate = bill.billDate?.toDate ? bill.billDate.toDate() : 
        (bill.createdAt?.toDate ? bill.createdAt.toDate() : new Date(bill.createdAt));
      if (startDate && billDate < startDate) return false;
      if (endDate && billDate > endDate) return false;
      return true;
    });

    // Add purchase entries (credit - we owe supplier)
    filteredBills.forEach((bill: any) => {
      const billDate = bill.billDate?.toDate ? bill.billDate.toDate() : 
        (bill.createdAt?.toDate ? bill.createdAt.toDate() : new Date(bill.createdAt));
      entries.push({
        id: `bill_${bill.id}`,
        date: billDate,
        type: 'credit',
        amount: bill.total || 0,
        balance: runningBalance + (bill.total || 0),
        reference: bill.billNumber || bill.id,
        description: `Purchase Bill - ${bill.billNumber || bill.id}`,
        category: 'purchase',
        supplierId,
        billId: bill.id,
      });
      runningBalance += (bill.total || 0);
    });

    // Get purchase returns (debit - reduce what we owe)
    // Query directly to filter by supplierId
    const returnsRef = collection(db, 'purchaseReturns');
    const returnsQuery = query(
      returnsRef,
      where('companyId', '==', companyId),
      where('supplierId', '==', supplierId),
      orderBy('createdAt', 'desc'),
      limitQuery(1000)
    );
    const returnsSnapshot = await getDocs(returnsQuery);
    const returnsData = returnsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    }));
    
    const filteredReturns = returnsData
      .filter((ret: any) => {
        const retDate = ret.createdAt?.toDate ? ret.createdAt.toDate() : new Date(ret.createdAt);
        if (startDate && retDate < startDate) return false;
        if (endDate && retDate > endDate) return false;
        return true;
      })
      .map((ret: any) => ({
        id: ret.id,
        date: ret.createdAt?.toDate ? ret.createdAt.toDate() : new Date(ret.createdAt),
        returnNumber: ret.returnNumber || ret.id,
        total: ret.total || 0,
        status: ret.status || 'completed',
      }));

    filteredReturns.forEach((ret: any) => {
      entries.push({
        id: `return_${ret.id}`,
        date: ret.date,
        type: 'debit',
        amount: ret.total,
        balance: runningBalance - ret.total,
        reference: ret.returnNumber,
        description: `Purchase Return - ${ret.returnNumber}`,
        category: 'return',
        supplierId,
      });
      runningBalance -= ret.total;
    });

    // Get pay-outs related to this supplier (debit payments)
    const payOuts = await getPayOutsService(companyId, undefined, undefined, 'supplier_payment', startDate, endDate, 1000);
    const supplierPayOuts = payOuts.filter((po) => po.categoryId === supplierId || po.payee?.includes(supplier.name));

    supplierPayOuts.forEach((payOut) => {
      entries.push({
        id: `payout_${payOut.id}`,
        date: payOut.date,
        type: 'debit',
        amount: payOut.amount,
        balance: runningBalance - payOut.amount,
        reference: payOut.payOutNumber,
        description: payOut.description,
        category: 'payment',
        paymentMethod: payOut.paymentMethod,
        supplierId,
        paymentId: payOut.id,
      });
      runningBalance -= payOut.amount;
    });

    // Sort by date ascending
    entries.sort((a, b) => a.date.toMillis() - b.date.toMillis());

    // Recalculate running balance from opening balance
    let currentBalance = openingBalance;
    entries.forEach((entry) => {
      currentBalance += entry.type === 'credit' ? entry.amount : -entry.amount;
      entry.balance = currentBalance;
    });

    return entries;
  } catch (error) {
    console.error('Error getting supplier ledger:', error);
    return [];
  }
};

/**
 * Get account ledger (all pay-ins and pay-outs for an account)
 */
export const getAccountLedger = async (
  accountId: string,
  companyId: string,
  branchId?: string,
  startDate?: Date,
  endDate?: Date
): Promise<AccountLedger[]> => {
  try {
    const entries: AccountLedger[] = [];

    // Get pay-ins
    const payIns = await getPayInsService(companyId, branchId, accountId, startDate, endDate, 1000);
    payIns.forEach((payIn) => {
      entries.push({
        id: `payin_${payIn.id}`,
        date: payIn.date,
        type: 'credit',
        amount: payIn.amount,
        balance: 0, // Will be calculated
        reference: payIn.payInNumber,
        description: payIn.description,
        category: payIn.source,
        paymentMethod: payIn.paymentMethod,
        accountId,
        payInId: payIn.id,
      });
    });

    // Get pay-outs
    const payOuts = await getPayOutsService(companyId, branchId, accountId, undefined, startDate, endDate, 1000);
    payOuts.forEach((payOut) => {
      entries.push({
        id: `payout_${payOut.id}`,
        date: payOut.date,
        type: 'debit',
        amount: payOut.amount,
        balance: 0, // Will be calculated
        reference: payOut.payOutNumber,
        description: payOut.description,
        category: payOut.category,
        paymentMethod: payOut.paymentMethod,
        accountId,
        payOutId: payOut.id,
      });
    });

    // Sort by date ascending
    entries.sort((a, b) => a.date.toMillis() - b.date.toMillis());

    // Calculate running balance
    let runningBalance = 0;
    entries.forEach((entry) => {
      runningBalance += entry.type === 'credit' ? entry.amount : -entry.amount;
      entry.balance = runningBalance;
    });

    return entries;
  } catch (error) {
    console.error('Error getting account ledger:', error);
    return [];
  }
};


