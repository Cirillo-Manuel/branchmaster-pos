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
  startAt,
  endAt,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  SaleTransaction,
  Inventory,
  Transfer,
  Customer,
  TransactionStatus,
  PaymentMethod,
} from '@/types';
import { format, startOfDay, endOfDay, startOfMonth, endOfMonth, subDays } from 'date-fns';

// Get today's sales
export const getTodaySales = async (
  companyId: string,
  branchId?: string
): Promise<{ count: number; total: number }> => {
  try {
    const transactionsRef = collection(db, 'transactions');
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());

    let q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('status', '==', TransactionStatus.COMPLETED),
      where('createdAt', '>=', Timestamp.fromDate(todayStart)),
      where('createdAt', '<=', Timestamp.fromDate(todayEnd))
    );

    if (branchId) {
      q = query(q, where('branchId', '==', branchId));
    }

    const snapshot = await getDocs(q);
    let total = 0;
    snapshot.forEach((doc) => {
      const transaction = doc.data() as SaleTransaction;
      total += transaction.total;
    });

    return { count: snapshot.size, total };
  } catch (error) {
    console.error('Error getting today sales:', error);
    return { count: 0, total: 0 };
  }
};

// Get items out of stock
export const getOutOfStockItems = async (
  companyId: string,
  branchId?: string
): Promise<number> => {
  try {
    const inventoryRef = collection(db, 'inventory');
    let q = query(
      inventoryRef,
      where('companyId', '==', companyId),
      where('quantity', '<=', 0)
    );

    if (branchId) {
      q = query(q, where('branchId', '==', branchId));
    }

    const snapshot = await getDocs(q);
    return snapshot.size;
  } catch (error) {
    console.error('Error getting out of stock items:', error);
    return 0;
  }
};

// Get overdue customer balances
export const getOverdueBalance = async (
  companyId: string,
  branchId?: string
): Promise<number> => {
  try {
    const customersRef = collection(db, 'customers');
    let q = query(
      customersRef,
      where('companyId', '==', companyId),
      where('currentBalance', '>', 0),
      where('isActive', '==', true)
    );

    if (branchId) {
      q = query(q, where('branchId', '==', branchId));
    }

    const snapshot = await getDocs(q);
    let totalOverdue = 0;
    snapshot.forEach((doc) => {
      const customer = doc.data() as Customer;
      // For now, all positive balances are considered overdue
      // In production, you'd check payment terms and due dates
      totalOverdue += customer.currentBalance;
    });

    return totalOverdue;
  } catch (error) {
    console.error('Error getting overdue balance:', error);
    return 0;
  }
};

// Get pending incoming stock transfers
export const getIncomingTransfers = async (
  companyId: string,
  branchId: string
): Promise<number> => {
  try {
    const transfersRef = collection(db, 'transfers');
    const q = query(
      transfersRef,
      where('companyId', '==', companyId),
      where('toBranchId', '==', branchId),
      where('status', 'in', ['pending', 'in_transit'])
    );

    const snapshot = await getDocs(q);
    return snapshot.size;
  } catch (error) {
    console.error('Error getting incoming transfers:', error);
    return 0;
  }
};

// Get fast moving products (top sellers by quantity)
export const getFastMovingProducts = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 5
): Promise<Array<{ productId: string; productName: string; quantity: number; revenue: number }>> => {
  try {
    const transactionsRef = collection(db, 'transactions');
    const last30Days = subDays(new Date(), 30);

    let q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('status', '==', TransactionStatus.COMPLETED),
      where('createdAt', '>=', Timestamp.fromDate(last30Days)),
      orderBy('createdAt', 'desc')
    );

    if (branchId) {
      q = query(q, where('branchId', '==', branchId));
    }

    const snapshot = await getDocs(q);
    const productStats = new Map<string, { name: string; quantity: number; revenue: number }>();

    snapshot.forEach((doc) => {
      const transaction = doc.data() as SaleTransaction;
      transaction.items.forEach((item) => {
        const existing = productStats.get(item.productId);
        if (existing) {
          existing.quantity += item.quantity;
          existing.revenue += item.total;
        } else {
          productStats.set(item.productId, {
            name: item.productName,
            quantity: item.quantity,
            revenue: item.total,
          });
        }
      });
    });

    // Sort by quantity and return top products
    return Array.from(productStats.entries())
      .map(([productId, stats]) => ({
        productId,
        productName: stats.name,
        quantity: stats.quantity,
        revenue: stats.revenue,
      }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, limitCount);
  } catch (error) {
    console.error('Error getting fast moving products:', error);
    return [];
  }
};

// Get sales fluctuation data for the current month (daily breakdown)
export const getMonthlySalesFluctuation = async (
  companyId: string,
  branchId?: string
): Promise<Array<{ date: string; sales: number; transactions: number }>> => {
  try {
    const transactionsRef = collection(db, 'transactions');
    const monthStart = startOfMonth(new Date());
    const monthEnd = endOfMonth(new Date());

    let q = query(
      transactionsRef,
      where('companyId', '==', companyId),
      where('status', '==', TransactionStatus.COMPLETED),
      where('createdAt', '>=', Timestamp.fromDate(monthStart)),
      where('createdAt', '<=', Timestamp.fromDate(monthEnd)),
      orderBy('createdAt', 'asc')
    );

    if (branchId) {
      q = query(q, where('branchId', '==', branchId));
    }

    const snapshot = await getDocs(q);
    
    // Group by date
    const dailyStats = new Map<string, { sales: number; transactions: number }>();

    snapshot.forEach((doc) => {
      const transaction = doc.data() as SaleTransaction;
      const dateKey = format(transaction.createdAt.toDate(), 'yyyy-MM-dd');
      
      const existing = dailyStats.get(dateKey);
      if (existing) {
        existing.sales += transaction.total;
        existing.transactions += 1;
      } else {
        dailyStats.set(dateKey, {
          sales: transaction.total,
          transactions: 1,
        });
      }
    });

    // Fill in missing dates with zero values
    const result: Array<{ date: string; sales: number; transactions: number }> = [];
    const currentDate = new Date(monthStart);
    
    while (currentDate <= monthEnd) {
      const dateKey = format(currentDate, 'yyyy-MM-dd');
      const stats = dailyStats.get(dateKey) || { sales: 0, transactions: 0 };
      result.push({
        date: format(currentDate, 'MMM dd'),
        sales: stats.sales,
        transactions: stats.transactions,
      });
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return result;
  } catch (error) {
    console.error('Error getting monthly sales fluctuation:', error);
    return [];
  }
};

// Get branch inventory for transfer requests
export const getBranchInventoryForTransfer = async (
  companyId: string,
  branchId: string
): Promise<Array<{ productId: string; productName: string; quantity: number; sku?: string }>> => {
  try {
    const inventoryRef = collection(db, 'inventory');
    const q = query(
      inventoryRef,
      where('companyId', '==', companyId),
      where('branchId', '==', branchId)
    );

    const snapshot = await getDocs(q);
    const inventoryItems: Array<{ productId: string; productName: string; quantity: number; sku?: string }> = [];

    // Get product details for each inventory item
    for (const docSnapshot of snapshot.docs) {
      const inventory = docSnapshot.data() as Inventory;
      const productId = inventory.productId;
      
      // Skip if quantity is 0
      if (inventory.quantity <= 0) continue;
      
      // Fetch product details using direct document fetch
      try {
        const productDocRef = doc(db, 'products', productId);
        const productSnapshot = await getDoc(productDocRef);
        
        if (productSnapshot.exists()) {
          const product = productSnapshot.data();
          inventoryItems.push({
            productId,
            productName: product.name || 'Unknown Product',
            quantity: inventory.quantity,
            sku: product.sku,
          });
        }
      } catch (err) {
        console.error(`Error fetching product ${productId}:`, err);
        // Skip this item if product fetch fails
      }
    }

    return inventoryItems.sort((a, b) => a.productName.localeCompare(b.productName));
  } catch (error) {
    console.error('Error getting branch inventory for transfer:', error);
    return [];
  }
};

