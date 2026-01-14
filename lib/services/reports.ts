import { Timestamp, collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { getSalesInvoices } from './sales';
import { getPurchaseBills } from './purchase-bills';
import { getPayIns } from './pay-ins';
import { getPayOuts } from './pay-outs';
import { getCompanyProducts } from './products';
import { getBranchInventory } from './inventory';
import { getExpenses } from './expenses';
import { getCompanyBranches } from './branches';
import { SalesReport, PaymentMethod, SaleTransaction, PurchaseBill, Inventory } from '@/types';

/**
 * Generate sales report with comprehensive filters
 */
export const generateSalesReport = async (
  companyId: string,
  branchId?: string,
  startDate?: Date,
  endDate?: Date,
  customerId?: string,
  paymentMethod?: PaymentMethod
): Promise<SalesReport> => {
  try {
    // Fetch transactions directly from Firestore to get all fields
    const transactionsRef = collection(db, 'transactions');
    let q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(1000)
    );

    if (branchId) {
      q = query(
        transactionsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(1000)
      );
    }

    const snapshot = await getDocs(q);
    let transactions = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SaleTransaction[];

    // Filter by customer
    if (customerId) {
      transactions = transactions.filter((t) => t.customerId === customerId);
    }

    // Filter by payment method
    if (paymentMethod) {
      transactions = transactions.filter((t) => t.paymentMethod === paymentMethod);
    }

    // Filter by date range
    if (startDate || endDate) {
      transactions = transactions.filter((t) => {
        const transDate = t.createdAt.toDate();
        if (startDate && transDate < startDate) return false;
        if (endDate && transDate > endDate) return false;
        return true;
      });
    }

    const totalSales = transactions.reduce((sum, t) => sum + t.total, 0);
    const totalTransactions = transactions.length;
    const averageTransactionValue = totalTransactions > 0 ? totalSales / totalTransactions : 0;
    const taxAmount = transactions.reduce((sum, t) => sum + (t.taxAmount || 0), 0);

    // Group by payment method
    const byPaymentMethod: Record<PaymentMethod, number> = {
      [PaymentMethod.CASH]: 0,
      [PaymentMethod.MPESA]: 0,
      [PaymentMethod.LIPANA]: 0,
      [PaymentMethod.CARD]: 0,
      [PaymentMethod.BANK_TRANSFER]: 0,
      [PaymentMethod.MIXED]: 0,
    };

    transactions.forEach((t) => {
      if (t.paymentMethod && byPaymentMethod[t.paymentMethod] !== undefined) {
        byPaymentMethod[t.paymentMethod] += t.total;
      }
    });

    // Group by product (aggregate from transaction items)
    // Note: This is a simplified version - in production you'd want to get actual transaction items
    const byProduct: Array<{
      productId: string;
      productName: string;
      quantity: number;
      revenue: number;
    }> = [];

    // Group by category (simplified)
    const byCategory: Array<{
      category: string;
      revenue: number;
      quantity: number;
    }> = [];

    // Group by cashier (if available)
    const byCashier: Array<{
      cashierId: string;
      cashierName: string;
      transactions: number;
      revenue: number;
    }> = [];

    return {
      period: {
        start: startDate ? Timestamp.fromDate(startDate) : Timestamp.now(),
        end: endDate ? Timestamp.fromDate(endDate) : Timestamp.now(),
      },
      totalSales,
      totalTransactions,
      averageTransactionValue,
      taxAmount,
      byPaymentMethod,
      byProduct,
      byCategory,
      byCashier,
    };
  } catch (error) {
    console.error('Error generating sales report:', error);
    throw error;
  }
};

/**
 * Generate purchase report
 */
export const generatePurchaseReport = async (
  companyId: string,
  branchId?: string,
  startDate?: Date,
  endDate?: Date,
  supplierId?: string
) => {
  try {
    // Fetch purchase bills directly from Firestore to get all fields
    const billsRef = collection(db, 'purchaseBills');
    let q = query(
      billsRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(1000)
    );

    if (branchId) {
      q = query(
        billsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(1000)
      );
    }

    const snapshot = await getDocs(q);
    let bills = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as PurchaseBill[];

    // Filter by supplier
    if (supplierId) {
      bills = bills.filter((b) => b.supplierId === supplierId);
    }

    // Filter by date range
    const filteredBills = bills.filter((bill) => {
      const billDate = bill.billDate.toDate();
      if (startDate && billDate < startDate) return false;
      if (endDate && billDate > endDate) return false;
      return true;
    });

    const totalPurchases = filteredBills.reduce((sum, bill) => sum + bill.total, 0);
    const totalBills = filteredBills.length;
    const taxAmount = filteredBills.reduce((sum, bill) => sum + (bill.taxAmount || 0), 0);

    // Group by supplier
    const bySupplier: Record<string, number> = {};
    filteredBills.forEach((bill) => {
      const supplierKey = bill.supplierId || 'Unknown';
      bySupplier[supplierKey] = (bySupplier[supplierKey] || 0) + bill.total;
    });

    // Group by payment method
    const byPaymentMethod: Record<string, number> = {};
    filteredBills.forEach((bill) => {
      const method = bill.paymentMethod || 'Unknown';
      byPaymentMethod[method] = (byPaymentMethod[method] || 0) + bill.total;
    });

    return {
      period: {
        start: startDate ? Timestamp.fromDate(startDate) : Timestamp.now(),
        end: endDate ? Timestamp.fromDate(endDate) : Timestamp.now(),
      },
      totalPurchases,
      totalBills,
      taxAmount,
      bySupplier,
      byPaymentMethod,
      bills: filteredBills,
    };
  } catch (error) {
    console.error('Error generating purchase report:', error);
    throw error;
  }
};

/**
 * Generate stock report
 */
export const generateStockReport = async (
  companyId: string,
  branchId?: string,
  category?: string,
  lowStockOnly: boolean = false
) => {
  try {
    const inventoryItems = branchId 
      ? await getBranchInventory(companyId, branchId)
      : [];
    const products = await getCompanyProducts(companyId, false, 1000);

    let filteredInventory = inventoryItems;

    // Filter by category if provided
    if (category) {
      filteredInventory = filteredInventory.filter((inv: Inventory) => {
        const product = products.find((p) => p.id === inv.productId);
        return product?.category === category;
      });
    }

    // Filter low stock if requested
    if (lowStockOnly) {
      filteredInventory = filteredInventory.filter((inv: Inventory) => {
        return inv.quantity <= (inv.reorderLevel || 0);
      });
    }

    const items = filteredInventory.map((inv: Inventory) => {
      const product = products.find((p) => p.id === inv.productId);
      return {
        productId: inv.productId,
        productName: product?.name || 'Unknown',
        category: product?.category || '',
        quantity: inv.quantity,
        reorderLevel: inv.reorderLevel || 0,
        reorderQuantity: inv.reorderQuantity || 0,
        costPrice: product?.costPrice || 0,
        sellingPrice: product?.sellingPrice || 0,
        stockValue: inv.quantity * (product?.costPrice || 0),
        isLowStock: inv.quantity <= (inv.reorderLevel || 0),
      };
    });

    const totalItems = items.length;
    const totalStockValue = items.reduce((sum: number, item: { stockValue: number }) => sum + item.stockValue, 0);
    const lowStockCount = items.filter((item: { isLowStock: boolean }) => item.isLowStock).length;

    // Group by category
    const byCategory: Record<string, { count: number; value: number }> = {};
    items.forEach((item) => {
      const cat = item.category || 'Uncategorized';
      if (!byCategory[cat]) {
        byCategory[cat] = { count: 0, value: 0 };
      }
      byCategory[cat].count += 1;
      byCategory[cat].value += item.stockValue;
    });

    return {
      branchId: branchId || 'all',
      totalItems,
      totalStockValue,
      lowStockCount,
      items,
      byCategory,
    };
  } catch (error) {
    console.error('Error generating stock report:', error);
    throw error;
  }
};

/**
 * Generate Profit & Loss report
 */
export const generateProfitLossReport = async (
  companyId: string,
  branchId?: string,
  startDate?: Date,
  endDate?: Date
) => {
  try {
    // Get sales
    const salesReport = await generateSalesReport(companyId, branchId, startDate, endDate);
    const totalRevenue = salesReport.totalSales;

    // Get transactions with locked profit to calculate actual profit
    const transactionsRef = collection(db, 'transactions');
    let transactionsQuery = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('profitLocked', '==', true),
      where('status', '==', 'completed'),
      orderBy('createdAt', 'desc'),
      limit(1000)
    );

    if (branchId) {
      transactionsQuery = query(
        transactionsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        where('profitLocked', '==', true),
        where('status', '==', 'completed'),
        orderBy('createdAt', 'desc'),
        limit(1000)
      );
    }

    const transactionsSnapshot = await getDocs(transactionsQuery);
    let transactions = transactionsSnapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SaleTransaction[];

    // Filter by date range
    if (startDate || endDate) {
      transactions = transactions.filter((t) => {
        const transDate = t.createdAt.toDate();
        if (startDate && transDate < startDate) return false;
        if (endDate && transDate > endDate) return false;
        return true;
      });
    }

    // Calculate total profit from locked transactions (sum of totalProfit)
    const totalProfitFromTransactions = transactions.reduce((sum, t) => {
      return sum + (t.totalProfit || 0);
    }, 0);

    // Calculate COGS from transaction items (sum of costPrice * quantity)
    const totalCOGS = transactions.reduce((sum, t) => {
      return sum + t.items.reduce((itemSum, item) => {
        return itemSum + ((item.costPrice || 0) * item.quantity);
      }, 0);
    }, 0);

    // Get purchases (for reference, but COGS is now calculated from transactions)
    const purchaseReport = await generatePurchaseReport(companyId, branchId, startDate, endDate);
    const totalPurchases = purchaseReport.totalPurchases;

    // Get expenses
    const expenses = await getExpenses(companyId, branchId);
    const filteredExpenses = expenses.filter((exp) => {
      const expDate = exp.date.toDate();
      if (startDate && expDate < startDate) return false;
      if (endDate && expDate > endDate) return false;
      return true;
    });
    const totalExpenses = filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);

    // Use locked profit from transactions (more accurate)
    const grossProfit = totalProfitFromTransactions;

    // Calculate net profit
    const netProfit = grossProfit - totalExpenses;

    // Group expenses by category
    const expensesByCategory: Record<string, number> = {};
    filteredExpenses.forEach((exp) => {
      expensesByCategory[exp.category] = (expensesByCategory[exp.category] || 0) + exp.amount;
    });

    return {
      period: {
        start: startDate ? Timestamp.fromDate(startDate) : Timestamp.now(),
        end: endDate ? Timestamp.fromDate(endDate) : Timestamp.now(),
      },
      revenue: {
        total: totalRevenue,
        transactions: salesReport.totalTransactions,
        averageTransaction: salesReport.averageTransactionValue,
      },
      cogs: {
        total: totalCOGS, // COGS calculated from transaction items (locked)
        purchases: purchaseReport.totalBills, // Purchase bills for reference
        calculatedFromTransactions: true, // Indicates COGS is from locked transactions
      },
      grossProfit,
      expenses: {
        total: totalExpenses,
        byCategory: expensesByCategory,
        items: filteredExpenses,
      },
      netProfit,
      profitMargin: totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0,
    };
  } catch (error) {
    console.error('Error generating P&L report:', error);
    throw error;
  }
};

/**
 * Generate tax report
 */
export const generateTaxReport = async (
  companyId: string,
  branchId?: string,
  startDate?: Date,
  endDate?: Date
) => {
  try {
    const salesReport = await generateSalesReport(companyId, branchId, startDate, endDate);
    const purchaseReport = await generatePurchaseReport(companyId, branchId, startDate, endDate);

    const salesTax = salesReport.taxAmount;
    const purchaseTax = purchaseReport.taxAmount;
    const netTaxPayable = salesTax - purchaseTax;

    return {
      period: {
        start: startDate ? Timestamp.fromDate(startDate) : Timestamp.now(),
        end: endDate ? Timestamp.fromDate(endDate) : Timestamp.now(),
      },
      salesTax,
      purchaseTax,
      netTaxPayable,
      salesTransactions: salesReport.totalTransactions,
      purchaseBills: purchaseReport.totalBills,
    };
  } catch (error) {
    console.error('Error generating tax report:', error);
    throw error;
  }
};

/**
 * Generate billwise profit report - shows profit for each invoice/bill
 */
export const generateBillwiseProfitReport = async (
  companyId: string,
  branchId?: string,
  startDate?: Date,
  endDate?: Date
) => {
  try {
    // Fetch transactions
    const transactionsRef = collection(db, 'transactions');
    let q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('status', '==', 'completed'),
      orderBy('createdAt', 'desc'),
      limit(1000)
    );

    if (branchId) {
      q = query(
        transactionsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        where('status', '==', 'completed'),
        orderBy('createdAt', 'desc'),
        limit(1000)
      );
    }

    const snapshot = await getDocs(q);
    let transactions = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as SaleTransaction[];

    // Filter by date range
    if (startDate || endDate) {
      transactions = transactions.filter((t) => {
        const transDate = t.createdAt.toDate();
        if (startDate && transDate < startDate) return false;
        if (endDate && transDate > endDate) return false;
        return true;
      });
    }

    // Get all products to fetch cost prices
    const products = await getCompanyProducts(companyId, false, 10000);
    const productCostMap = new Map<string, number>();
    products.forEach((p) => {
      productCostMap.set(p.id, p.costPrice || 0);
    });

    // Calculate profit for each transaction
    const billwiseProfits = transactions.map((transaction) => {
      let totalCost = 0;
      let totalRevenue = transaction.total;
      
      // Calculate cost for each item
      transaction.items.forEach((item) => {
        const costPrice = productCostMap.get(item.productId) || 0;
        const itemCost = costPrice * item.quantity;
        totalCost += itemCost;
      });

      const profit = totalRevenue - totalCost;
      const profitMargin = totalRevenue > 0 ? (profit / totalRevenue) * 100 : 0;

      return {
        transactionId: transaction.id,
        transactionNumber: transaction.transactionNumber,
        date: transaction.createdAt,
        customerId: transaction.customerId,
        revenue: totalRevenue,
        cost: totalCost,
        profit,
        profitMargin,
        itemsCount: transaction.items.length,
        paymentMethod: transaction.paymentMethod,
      };
    });

    // Calculate totals
    const totalRevenue = billwiseProfits.reduce((sum, b) => sum + b.revenue, 0);
    const totalCost = billwiseProfits.reduce((sum, b) => sum + b.cost, 0);
    const totalProfit = billwiseProfits.reduce((sum, b) => sum + b.profit, 0);
    const averageProfitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    return {
      period: {
        start: startDate ? Timestamp.fromDate(startDate) : Timestamp.now(),
        end: endDate ? Timestamp.fromDate(endDate) : Timestamp.now(),
      },
      bills: billwiseProfits,
      summary: {
        totalBills: billwiseProfits.length,
        totalRevenue,
        totalCost,
        totalProfit,
        averageProfitMargin,
      },
    };
  } catch (error) {
    console.error('Error generating billwise profit report:', error);
    throw error;
  }
};

