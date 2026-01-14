import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { SalesQuotation, SaleTransaction, SalesOrder, Customer } from '@/types';
import { getCustomer } from './customers';
import { getBranch } from './branches';
import { createSaleTransaction } from './pos';
import { createSalesOrder } from './sales-orders';

export interface SalesQuotationListItem {
  id: string;
  quotationNumber: string;
  date: Date;
  customerName: string;
  branchName: string;
  total: number;
  validUntil?: Date;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired' | 'converted';
  convertedTo?: 'bill' | 'order';
}

// Get sales quotations with customer and branch names
export const getSalesQuotations = async (
  companyId: string,
  branchId?: string,
  limitCount: number = 100
): Promise<SalesQuotationListItem[]> => {
  try {
    const quotationsRef = collection(db, 'salesQuotations');
    let q = query(
      quotationsRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'desc'),
      limit(limitCount)
    );

    if (branchId) {
      q = query(
        quotationsRef,
        where('companyId', '==', companyId),
        where('branchId', '==', branchId),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
      );
    }

    const snapshot = await getDocs(q);
    const quotations: SalesQuotationListItem[] = [];

    // Cache for branches and customers
    const branchCache = new Map<string, string>();
    const customerCache = new Map<string, string>();

    for (const docSnapshot of snapshot.docs) {
      const quotation = { id: docSnapshot.id, ...docSnapshot.data() } as SalesQuotation;
      
      // Get branch name
      let branchName = 'Unknown Branch';
      if (quotation.branchId) {
        if (branchCache.has(quotation.branchId)) {
          branchName = branchCache.get(quotation.branchId)!;
        } else {
          const branch = await getBranch(quotation.branchId);
          if (branch) {
            branchName = branch.name;
            branchCache.set(quotation.branchId, branchName);
          }
        }
      }

      // Get customer name
      let customerName = 'Walk-in Customer';
      if (quotation.customerId) {
        if (customerCache.has(quotation.customerId)) {
          customerName = customerCache.get(quotation.customerId)!;
        } else {
          const customer = await getCustomer(quotation.customerId);
          if (customer) {
            customerName = customer.name;
            customerCache.set(quotation.customerId, customerName);
          }
        }
      }

      quotations.push({
        id: quotation.id,
        quotationNumber: quotation.quotationNumber,
        date: quotation.createdAt.toDate(),
        customerName,
        branchName,
        total: quotation.total,
        validUntil: quotation.validUntil?.toDate(),
        status: quotation.status,
        convertedTo: quotation.convertedTo,
      });
    }

    return quotations;
  } catch (error) {
    console.error('Error getting sales quotations:', error);
    return [];
  }
};

// Create sales quotation (does NOT affect inventory)
export const createSalesQuotation = async (
  quotationData: Omit<SalesQuotation, 'id' | 'quotationNumber' | 'createdAt' | 'updatedAt'>
): Promise<string> => {
  try {
    // Generate quotation number
    const quotationNumber = `QT-${Date.now()}`;

    const quotation: Omit<SalesQuotation, 'id'> = {
      ...quotationData,
      quotationNumber,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const quotationRef = doc(collection(db, 'salesQuotations'));
    await setDoc(quotationRef, quotation);
    return quotationRef.id;
  } catch (error) {
    console.error('Error creating sales quotation:', error);
    throw error;
  }
};

// Get sales quotation by ID
export const getSalesQuotation = async (quotationId: string): Promise<SalesQuotation | null> => {
  try {
    const quotationDoc = await getDoc(doc(db, 'salesQuotations', quotationId));
    if (quotationDoc.exists()) {
      return { id: quotationDoc.id, ...quotationDoc.data() } as SalesQuotation;
    }
    return null;
  } catch (error) {
    console.error('Error getting sales quotation:', error);
    return null;
  }
};

// Update sales quotation
export const updateSalesQuotation = async (
  quotationId: string,
  updates: Partial<SalesQuotation>
): Promise<void> => {
  try {
    const quotationRef = doc(db, 'salesQuotations', quotationId);
    await updateDoc(quotationRef, {
      ...updates,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating sales quotation:', error);
    throw error;
  }
};

// Convert quotation to bill (invoice/transaction) - WILL affect inventory
export const convertQuotationToBill = async (
  quotationId: string,
  paymentMethod: string,
  paymentDetails: any,
  cashierId: string
): Promise<string> => {
  try {
    const quotation = await getSalesQuotation(quotationId);
    if (!quotation) {
      throw new Error('Quotation not found');
    }

    if (quotation.status === 'converted') {
      throw new Error('Quotation has already been converted');
    }

    // Convert quotation items to transaction items
    const transactionItems = quotation.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
      taxAmount: item.taxAmount,
      discountAmount: item.discountAmount,
      total: item.total,
    }));

    // Create transaction (this will affect inventory)
    const transactionData: Omit<SaleTransaction, 'id' | 'transactionNumber' | 'createdAt' | 'updatedAt' | 'etimsSynced' | 'etimsSyncAttempts'> = {
      companyId: quotation.companyId,
      branchId: quotation.branchId,
      customerId: quotation.customerId,
      items: transactionItems,
      subtotal: quotation.subtotal,
      taxAmount: quotation.taxAmount,
      discountAmount: quotation.discountAmount,
      total: quotation.total,
      paymentMethod: paymentMethod as any,
      paymentDetails,
      status: 'completed' as any,
      invoiceType: 'sale',
      isFiscalized: false,
      profitLocked: false,
      cashierId,
      notes: `Converted from quotation ${quotation.quotationNumber}`,
    };

    const transactionId = await createSaleTransaction(transactionData);

    // Update quotation status
    await updateSalesQuotation(quotationId, {
      status: 'converted',
      convertedTo: 'bill',
      convertedDocumentId: transactionId,
    });

    return transactionId;
  } catch (error) {
    console.error('Error converting quotation to bill:', error);
    throw error;
  }
};

// Convert quotation to order - does NOT affect inventory
export const convertQuotationToOrder = async (
  quotationId: string,
  paymentStatus: 'pending' | 'partial' | 'paid' = 'pending',
  deliveryDate?: Date
): Promise<string> => {
  try {
    const quotation = await getSalesQuotation(quotationId);
    if (!quotation) {
      throw new Error('Quotation not found');
    }

    if (quotation.status === 'converted') {
      throw new Error('Quotation has already been converted');
    }

    // Convert quotation items to order items
    const orderItems = quotation.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
      taxAmount: item.taxAmount,
      discountAmount: item.discountAmount,
      total: item.total,
    }));

    // Generate order number
    const orderNumber = `SO-${Date.now()}`;

    // Create order (does NOT affect inventory)
    const orderData: Omit<SalesOrder, 'id' | 'createdAt' | 'updatedAt'> = {
      companyId: quotation.companyId,
      branchId: quotation.branchId,
      orderNumber,
      customerId: quotation.customerId,
      items: orderItems,
      subtotal: quotation.subtotal,
      taxAmount: quotation.taxAmount,
      discountAmount: quotation.discountAmount,
      total: quotation.total,
      paymentStatus,
      deliveryDate: deliveryDate ? Timestamp.fromDate(deliveryDate) : undefined,
      status: 'confirmed',
      notes: `Converted from quotation ${quotation.quotationNumber}`,
      createdBy: quotation.createdBy,
    };

    const orderId = await createSalesOrder(orderData);

    // Update quotation status
    await updateSalesQuotation(quotationId, {
      status: 'converted',
      convertedTo: 'order',
      convertedDocumentId: orderId,
    });

    return orderId;
  } catch (error) {
    console.error('Error converting quotation to order:', error);
    throw error;
  }
};

