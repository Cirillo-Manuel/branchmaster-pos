import { Product, Inventory, Customer } from '@/types';
import { formatCurrency } from './format';

export interface ShareableItem {
  product: Product;
  inventory: Inventory;
  quantity?: boolean;
  retailPrice?: boolean;
  wholesalePrice?: boolean;
}

/**
 * Generate text content for sharing
 */
export const generateTextContent = (
  items: ShareableItem[],
  companyName?: string,
  branchName?: string
): string => {
  let content = '';
  
  if (companyName) {
    content += `${companyName}\n`;
  }
  if (branchName) {
    content += `${branchName}\n`;
  }
  content += 'Stock Availability\n';
  content += '='.repeat(50) + '\n\n';

  items.forEach((item, index) => {
    content += `${index + 1}. ${item.product.name}\n`;
    content += `   SKU: ${item.product.sku}\n`;
    
    if (item.quantity) {
      content += `   Quantity in Stock: ${item.inventory.quantity} ${item.product.unit}\n`;
    }
    
    if (item.retailPrice) {
      content += `   Retail Price: ${formatCurrency(item.product.sellingPrice)}\n`;
    }
    
    if (item.wholesalePrice && item.product.wholesalePrice) {
      content += `   Wholesale Price: ${formatCurrency(item.product.wholesalePrice)}\n`;
    }
    
    if (item.product.description) {
      content += `   Description: ${item.product.description}\n`;
    }
    
    content += '\n';
  });

  content += 'Thank you for your interest!\n';
  if (companyName) {
    content += `\n${companyName}`;
  }

  return content;
};

/**
 * Generate HTML content for email sharing
 */
export const generateHTMLContent = (
  items: ShareableItem[],
  companyName?: string,
  branchName?: string
): string => {
  let html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .header { background-color: #4F46E5; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th { background-color: #F3F4F6; padding: 12px; text-align: left; border-bottom: 2px solid #E5E7EB; }
        td { padding: 12px; border-bottom: 1px solid #E5E7EB; }
        .footer { background-color: #F9FAFB; padding: 20px; text-align: center; color: #6B7280; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>${companyName || 'Stock Availability'}</h1>
        ${branchName ? `<p>${branchName}</p>` : ''}
      </div>
      <div class="content">
        <h2>Available Items</h2>
        <table>
          <thead>
            <tr>
              <th>Item Name</th>
              <th>SKU</th>
              ${items.some(i => i.quantity) ? '<th>Quantity</th>' : ''}
              ${items.some(i => i.retailPrice) ? '<th>Retail Price</th>' : ''}
              ${items.some(i => i.wholesalePrice) ? '<th>Wholesale Price</th>' : ''}
            </tr>
          </thead>
          <tbody>
  `;

  items.forEach((item) => {
    html += '<tr>';
    html += `<td>${item.product.name}</td>`;
    html += `<td>${item.product.sku}</td>`;
    if (item.quantity) {
      html += `<td>${item.inventory.quantity} ${item.product.unit}</td>`;
    }
    if (item.retailPrice) {
      html += `<td>${formatCurrency(item.product.sellingPrice)}</td>`;
    }
    if (item.wholesalePrice && item.product.wholesalePrice) {
      html += `<td>${formatCurrency(item.product.wholesalePrice)}</td>`;
    }
    html += '</tr>';
  });

  html += `
          </tbody>
        </table>
      </div>
      <div class="footer">
        <p>Thank you for your interest!</p>
        ${companyName ? `<p>${companyName}</p>` : ''}
      </div>
    </body>
    </html>
  `;

  return html;
};

/**
 * Generate PDF content (returns data URL for PDF)
 * Note: This is a simplified version. For production, use a library like jsPDF or pdfkit
 */
export const generatePDFContent = async (
  items: ShareableItem[],
  companyName?: string,
  branchName?: string
): Promise<string> => {
  // For now, we'll use a simple approach
  // In production, you'd use jsPDF or similar library
  const textContent = generateTextContent(items, companyName, branchName);
  
  // Create a blob and return as data URL
  // This is a placeholder - actual PDF generation would require a library
  const blob = new Blob([textContent], { type: 'text/plain' });
  return URL.createObjectURL(blob);
};

/**
 * Share via WhatsApp using UMSComms API
 * Sends message directly from logged-in user's WhatsApp number
 */
export const shareViaWhatsApp = async (
  text: string, 
  phoneNumber: string,
  companyId?: string,
  userId?: string
): Promise<void> => {
  try {
    // If companyId and userId are provided, use UMSComms API
    if (companyId && userId) {
      const { getWhatsAppConfigForSending } = await import('@/lib/services/whatsapp-config');
      const { sendWhatsApp } = await import('@/lib/services/whatsapp');
      
      // Get WhatsApp configuration
      const { canSend, config, error } = await getWhatsAppConfigForSending(companyId, userId);
      
      if (!canSend || !config) {
        // Fallback to WhatsApp Web if API not configured
        console.warn('WhatsApp API not configured, falling back to WhatsApp Web:', error);
        const formattedPhone = phoneNumber.replace(/[^\d]/g, '');
        const whatsappUrl = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(text)}`;
        window.open(whatsappUrl, '_blank');
        return;
      }

      // Send via UMSComms API
      const result = await sendWhatsApp(config, {
        to: phoneNumber,
        message: text,
      });

      if (result.success) {
        alert('WhatsApp message sent successfully!');
      } else {
        // Fallback to WhatsApp Web on error
        console.error('WhatsApp API error:', result.errorMessage);
        alert(`Failed to send via API: ${result.errorMessage}. Opening WhatsApp Web as fallback.`);
        const formattedPhone = phoneNumber.replace(/[^\d]/g, '');
        const whatsappUrl = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(text)}`;
        window.open(whatsappUrl, '_blank');
      }
    } else {
      // Fallback to WhatsApp Web if companyId/userId not provided
      const formattedPhone = phoneNumber.replace(/[^\d]/g, '');
      const whatsappUrl = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(text)}`;
      window.open(whatsappUrl, '_blank');
    }
  } catch (error: any) {
    console.error('Error sharing via WhatsApp:', error);
    // Fallback to WhatsApp Web on error
    const formattedPhone = phoneNumber.replace(/[^\d]/g, '');
    const whatsappUrl = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(text)}`;
    window.open(whatsappUrl, '_blank');
    alert('Failed to send via WhatsApp API. Opening WhatsApp Web as fallback.');
  }
};

/**
 * Share via SMS
 */
export const shareViaSMS = (text: string, phoneNumber?: string): void => {
  // Format phone number
  const formattedPhone = phoneNumber ? phoneNumber.replace(/[^\d]/g, '') : '';
  
  if (formattedPhone) {
    // Use SMS protocol - opens default SMS app on mobile, or tries on desktop
    const smsUrl = `sms:${formattedPhone}?body=${encodeURIComponent(text)}`;
    window.location.href = smsUrl;
  } else {
    // If no phone number, copy to clipboard for user to paste
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        alert('Message copied to clipboard. Please paste it into your SMS app.');
      }).catch(() => {
        alert('Please copy the message manually and send via SMS.');
      });
    } else {
      alert('Please copy the message manually and send via SMS.');
    }
  }
};

/**
 * Share via Email
 */
export const shareViaEmail = (
  subject: string,
  htmlBody: string,
  email: string
): void => {
  const mailtoUrl = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(htmlBody)}`;
  window.location.href = mailtoUrl;
};

/**
 * Download as text file
 */
export const downloadAsText = (content: string, filename: string = 'stock-list.txt'): void => {
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Format invoice for SMS/WhatsApp
 */
export const formatInvoiceForSharing = (
  invoice: any,
  companyName?: string,
  branchName?: string
): string => {
  const { formatCurrency } = require('./format');
  const { format } = require('date-fns');
  
  let text = '';
  if (companyName) {
    text += `*${companyName}*\n`;
  }
  if (branchName) {
    text += `${branchName}\n`;
  }
  text += '\n📄 *INVOICE*\n';
  text += '═'.repeat(30) + '\n\n';
  text += `Invoice No: ${invoice.invoiceNo || invoice.transactionNumber}\n`;
  text += `Date: ${format(invoice.date || invoice.createdAt?.toDate?.() || new Date(), 'dd/MM/yyyy')}\n`;
  text += `Customer: ${invoice.partyName || invoice.customerName || 'Walk-in Customer'}\n`;
  
  if (invoice.items && invoice.items.length > 0) {
    text += '\n*Items:*\n';
    invoice.items.forEach((item: any, index: number) => {
      text += `${index + 1}. ${item.productName} x${item.quantity}\n`;
      text += `   ${formatCurrency(item.total)}\n`;
    });
  }
  
  text += '\n';
  text += `Subtotal: ${formatCurrency(invoice.subtotal || invoice.invoiceTotal)}\n`;
  if (invoice.taxAmount > 0) {
    text += `Tax: ${formatCurrency(invoice.taxAmount)}\n`;
  }
  if (invoice.discountAmount > 0) {
    text += `Discount: ${formatCurrency(invoice.discountAmount)}\n`;
  }
  text += `*Total: ${formatCurrency(invoice.total || invoice.invoiceTotal)}*\n`;
  
  if (invoice.balanceDue && invoice.balanceDue > 0) {
    text += `Balance Due: ${formatCurrency(invoice.balanceDue)}\n`;
  }
  
  if (invoice.paymentMethod) {
    text += `Payment: ${invoice.paymentMethod}\n`;
  }
  
  if (companyName) {
    text += `\nThank you!\n${companyName}`;
  }
  
  return text;
};

/**
 * Format order for SMS/WhatsApp
 */
export const formatOrderForSharing = (
  order: any,
  companyName?: string,
  branchName?: string,
  type: 'sales' | 'purchase' = 'sales'
): string => {
  const { formatCurrency } = require('./format');
  const { format } = require('date-fns');
  
  let text = '';
  if (companyName) {
    text += `*${companyName}*\n`;
  }
  if (branchName) {
    text += `${branchName}\n`;
  }
  text += `\n📋 *${type === 'sales' ? 'ORDER' : 'PURCHASE ORDER'}*\n`;
  text += '═'.repeat(30) + '\n\n';
  text += `Order No: ${order.orderNumber}\n`;
  text += `Date: ${format(order.date || order.createdAt?.toDate?.() || new Date(), 'dd/MM/yyyy')}\n`;
  text += `${type === 'sales' ? 'Customer' : 'Supplier'}: ${order.customerName || order.supplierName || 'N/A'}\n`;
  
  if (order.items && order.items.length > 0) {
    text += '\n*Items:*\n';
    order.items.forEach((item: any, index: number) => {
      text += `${index + 1}. ${item.productName} x${item.quantity}\n`;
      text += `   ${formatCurrency(item.total)}\n`;
    });
  }
  
  text += '\n';
  text += `Subtotal: ${formatCurrency(order.subtotal || order.total)}\n`;
  if (order.taxAmount > 0) {
    text += `Tax: ${formatCurrency(order.taxAmount)}\n`;
  }
  if (order.discountAmount > 0) {
    text += `Discount: ${formatCurrency(order.discountAmount)}\n`;
  }
  text += `*Total: ${formatCurrency(order.total)}*\n`;
  
  if (order.expectedDate) {
    text += `Expected Date: ${format(order.expectedDate.toDate?.() || order.expectedDate, 'dd/MM/yyyy')}\n`;
  }
  if (order.deliveryDate) {
    text += `Delivery Date: ${format(order.deliveryDate.toDate?.() || order.deliveryDate, 'dd/MM/yyyy')}\n`;
  }
  
  if (companyName) {
    text += `\nThank you!\n${companyName}`;
  }
  
  return text;
};

/**
 * Format purchase bill for SMS/WhatsApp
 */
export const formatPurchaseBillForSharing = (
  bill: any,
  companyName?: string,
  branchName?: string
): string => {
  const { formatCurrency } = require('./format');
  const { format } = require('date-fns');
  
  let text = '';
  if (companyName) {
    text += `*${companyName}*\n`;
  }
  if (branchName) {
    text += `${branchName}\n`;
  }
  text += '\n🧾 *PURCHASE BILL*\n';
  text += '═'.repeat(30) + '\n\n';
  text += `Bill No: ${bill.billNumber}\n`;
  text += `Date: ${format(bill.date || bill.billDate?.toDate?.() || new Date(), 'dd/MM/yyyy')}\n`;
  text += `Supplier: ${bill.supplierName || 'N/A'}\n`;
  
  if (bill.items && bill.items.length > 0) {
    text += '\n*Items:*\n';
    bill.items.forEach((item: any, index: number) => {
      text += `${index + 1}. ${item.productName} x${item.quantity}\n`;
      text += `   ${formatCurrency(item.total)}\n`;
    });
  }
  
  text += '\n';
  text += `Subtotal: ${formatCurrency(bill.subtotal || bill.total)}\n`;
  if (bill.taxAmount > 0) {
    text += `Tax: ${formatCurrency(bill.taxAmount)}\n`;
  }
  if (bill.discountAmount > 0) {
    text += `Discount: ${formatCurrency(bill.discountAmount)}\n`;
  }
  text += `*Total: ${formatCurrency(bill.total)}*\n`;
  
  if (bill.dueDate) {
    text += `Due Date: ${format(bill.dueDate.toDate?.() || bill.dueDate, 'dd/MM/yyyy')}\n`;
  }
  
  if (bill.paymentMethod) {
    text += `Payment: ${bill.paymentMethod}\n`;
  }
  
  if (companyName) {
    text += `\nThank you!\n${companyName}`;
  }
  
  return text;
};

