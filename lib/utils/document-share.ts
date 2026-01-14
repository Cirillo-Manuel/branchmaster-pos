import { getDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { SaleTransaction, SalesOrder, PurchaseOrder, PurchaseBill } from '@/types';
import { getCustomer } from '@/lib/services/customers';
import { getSupplier } from '@/lib/services/suppliers';
import { getCompany } from '@/lib/services/companies';
import { getBranch } from '@/lib/services/branches';
import { formatInvoiceForSharing, formatOrderForSharing, formatPurchaseBillForSharing, shareViaWhatsApp, shareViaSMS } from './share';

/**
 * Share invoice via SMS or WhatsApp
 */
export const shareInvoice = async (
  invoiceId: string,
  method: 'sms' | 'whatsapp',
  companyId: string,
  userId?: string
): Promise<void> => {
  try {
    // Fetch invoice
    const invoiceDoc = await getDoc(doc(db, 'transactions', invoiceId));
    if (!invoiceDoc.exists()) {
      throw new Error('Invoice not found');
    }
    const invoice = { id: invoiceDoc.id, ...invoiceDoc.data() } as SaleTransaction;

    // Fetch customer if exists
    let customerPhone: string | undefined;
    let customerName = 'Walk-in Customer';
    if (invoice.customerId) {
      const customer = await getCustomer(invoice.customerId);
      if (customer) {
        customerName = customer.name;
        customerPhone = customer.phone;
      }
    }

    // Fetch company and branch
    const [company, branch] = await Promise.all([
      getCompany(companyId),
      invoice.branchId ? getBranch(invoice.branchId) : Promise.resolve(null),
    ]);

    // Format invoice data for sharing
    const invoiceData = {
      invoiceNo: invoice.transactionNumber,
      date: invoice.createdAt?.toDate?.() || new Date(),
      partyName: customerName,
      customerName: customerName !== 'Walk-in Customer' ? customerName : undefined,
      items: invoice.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        total: item.total,
      })),
      subtotal: invoice.subtotal,
      taxAmount: invoice.taxAmount,
      discountAmount: invoice.discountAmount || 0,
      total: invoice.total,
      invoiceTotal: invoice.total,
      balanceDue: invoice.status === 'completed' && invoice.invoiceType === 'credit' ? invoice.total : 0,
      paymentMethod: invoice.paymentMethod,
      createdAt: invoice.createdAt,
    };

    const formattedText = formatInvoiceForSharing(
      invoiceData,
      company?.name,
      branch?.name
    );

    // Share
    if (method === 'whatsapp') {
      if (customerPhone) {
        await shareViaWhatsApp(formattedText, customerPhone, companyId, userId);
      } else {
        // Copy to clipboard if no phone number
        if (navigator.clipboard) {
          navigator.clipboard.writeText(formattedText);
          alert('Invoice copied to clipboard. Please share manually.');
        } else {
          alert('Please copy the invoice manually.');
        }
      }
    } else {
      shareViaSMS(formattedText, customerPhone);
    }
  } catch (error: any) {
    console.error('Error sharing invoice:', error);
    alert(`Failed to share invoice: ${error.message}`);
  }
};

/**
 * Share sales order via SMS or WhatsApp
 */
export const shareSalesOrder = async (
  orderId: string,
  method: 'sms' | 'whatsapp',
  companyId: string,
  userId?: string
): Promise<void> => {
  try {
    // Fetch order
    const orderDoc = await getDoc(doc(db, 'salesOrders', orderId));
    if (!orderDoc.exists()) {
      throw new Error('Order not found');
    }
    const order = { id: orderDoc.id, ...orderDoc.data() } as SalesOrder;

    // Fetch customer if exists
    let customerPhone: string | undefined;
    let customerName: string | undefined;
    if (order.customerId) {
      const customer = await getCustomer(order.customerId);
      if (customer) {
        customerPhone = customer.phone;
        customerName = customer.name;
      }
    }

    // Fetch company and branch
    const [company, branch] = await Promise.all([
      getCompany(companyId),
      order.branchId ? getBranch(order.branchId) : Promise.resolve(null),
    ]);

    // Format order data for sharing
    const orderData = {
      orderNumber: order.orderNumber,
      date: order.createdAt?.toDate?.() || new Date(),
      customerName,
      items: order.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        total: item.total,
      })),
      subtotal: order.subtotal,
      taxAmount: order.taxAmount,
      discountAmount: order.discountAmount || 0,
      total: order.total,
      deliveryDate: order.deliveryDate,
      createdAt: order.createdAt,
    };

    const formattedText = formatOrderForSharing(
      orderData,
      company?.name,
      branch?.name,
      'sales'
    );

    // Share
    if (method === 'whatsapp') {
      if (customerPhone) {
        await shareViaWhatsApp(formattedText, customerPhone, companyId, userId);
      } else {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(formattedText);
          alert('Order copied to clipboard. Please share manually.');
        } else {
          alert('Please copy the order manually.');
        }
      }
    } else {
      shareViaSMS(formattedText, customerPhone);
    }
  } catch (error: any) {
    console.error('Error sharing order:', error);
    alert(`Failed to share order: ${error.message}`);
  }
};

/**
 * Share purchase order via SMS or WhatsApp
 */
export const sharePurchaseOrder = async (
  orderId: string,
  method: 'sms' | 'whatsapp',
  companyId: string,
  userId?: string
): Promise<void> => {
  try {
    // Fetch order
    const orderDoc = await getDoc(doc(db, 'purchaseOrders', orderId));
    if (!orderDoc.exists()) {
      throw new Error('Order not found');
    }
    const order = { id: orderDoc.id, ...orderDoc.data() } as PurchaseOrder;

    // Fetch supplier
    const supplier = await getSupplier(order.supplierId);
    const supplierPhone = supplier?.phone;

    // Fetch company and branch
    const [company, branch] = await Promise.all([
      getCompany(companyId),
      order.branchId ? getBranch(order.branchId) : Promise.resolve(null),
    ]);

    // Format order data for sharing
    const orderData = {
      orderNumber: order.orderNumber,
      date: order.createdAt?.toDate?.() || new Date(),
      supplierName: supplier?.name,
      items: order.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        total: item.total,
      })),
      subtotal: order.subtotal,
      taxAmount: order.taxAmount,
      total: order.total,
      expectedDate: order.expectedDate,
      createdAt: order.createdAt,
    };

    const formattedText = formatOrderForSharing(
      orderData,
      company?.name,
      branch?.name,
      'purchase'
    );

    // Share
    if (method === 'whatsapp') {
      if (supplierPhone) {
        await shareViaWhatsApp(formattedText, supplierPhone, companyId, userId);
      } else {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(formattedText);
          alert('Order copied to clipboard. Please share manually.');
        } else {
          alert('Please copy the order manually.');
        }
      }
    } else {
      shareViaSMS(formattedText, supplierPhone);
    }
  } catch (error: any) {
    console.error('Error sharing purchase order:', error);
    alert(`Failed to share order: ${error.message}`);
  }
};

/**
 * Share purchase bill via SMS or WhatsApp
 */
export const sharePurchaseBill = async (
  billId: string,
  method: 'sms' | 'whatsapp',
  companyId: string,
  userId?: string
): Promise<void> => {
  try {
    // Fetch bill
    const billDoc = await getDoc(doc(db, 'purchaseBills', billId));
    if (!billDoc.exists()) {
      throw new Error('Bill not found');
    }
    const bill = { id: billDoc.id, ...billDoc.data() } as PurchaseBill;

    // Fetch supplier
    const supplier = await getSupplier(bill.supplierId);
    const supplierPhone = supplier?.phone;

    // Fetch company and branch
    const [company, branch] = await Promise.all([
      getCompany(companyId),
      bill.branchId ? getBranch(bill.branchId) : Promise.resolve(null),
    ]);

    // Format bill data for sharing
    const billData = {
      billNumber: bill.billNumber,
      date: bill.billDate?.toDate?.() || new Date(),
      billDate: bill.billDate,
      supplierName: supplier?.name,
      items: bill.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        total: item.total,
      })),
      subtotal: bill.subtotal,
      taxAmount: bill.taxAmount,
      discountAmount: bill.discountAmount || 0,
      total: bill.total,
      dueDate: bill.dueDate,
      paymentMethod: bill.paymentMethod,
    };

    const formattedText = formatPurchaseBillForSharing(
      billData,
      company?.name,
      branch?.name
    );

    // Share
    if (method === 'whatsapp') {
      if (supplierPhone) {
        await shareViaWhatsApp(formattedText, supplierPhone, companyId, userId);
      } else {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(formattedText);
          alert('Bill copied to clipboard. Please share manually.');
        } else {
          alert('Please copy the bill manually.');
        }
      }
    } else {
      shareViaSMS(formattedText, supplierPhone);
    }
  } catch (error: any) {
    console.error('Error sharing purchase bill:', error);
    alert(`Failed to share bill: ${error.message}`);
  }
};

