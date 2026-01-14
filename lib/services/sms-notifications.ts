/**
 * SMS Notification Service
 * Handles sending SMS notifications for various events
 */

import { getCompany } from './companies';
import { getCustomer } from './customers';
import { getBranch } from './branches';
import { hasFeatureAccess } from './subscription';
import { sendSMS } from './sms';
import { SaleTransaction, SMSConfiguration } from '@/types';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { trackSMSUsage } from './sms-usage';
import { getSMSConfigForSending } from './sms-config';

/**
 * Send SMS notification for completed sale
 */
export const sendSaleCompletedSMS = async (
  companyId: string,
  transaction: SaleTransaction
): Promise<{ success: boolean; error?: string }> => {
  try {
    // Check if SMS feature is enabled in subscription
    const hasSMSAccess = await hasFeatureAccess(companyId, 'smsNotifications');
    if (!hasSMSAccess) {
      return { success: false, error: 'SMS notifications not available in subscription plan' };
    }

    // Get company settings
    const company = await getCompany(companyId);
    if (!company || !company.settings.sms || !company.settings.sms.enabled) {
      return { success: false, error: 'SMS notifications not enabled' };
    }

    const smsConfig = company.settings.sms;

    // Check if sale completed event is enabled
    if (!smsConfig.events.saleCompleted) {
      return { success: false, error: 'Sale completed SMS notifications are disabled' };
    }

    // Get SMS configuration (uses platform-level API credentials)
    const smsConfigResult = await getSMSConfigForSending(companyId);
    if (!smsConfigResult.canSend || !smsConfigResult.config) {
      return { success: false, error: smsConfigResult.error || 'SMS service not available' };
    }

    // Get customer phone number
    if (!transaction.customerId) {
      return { success: false, error: 'No customer associated with transaction' };
    }

    const customer = await getCustomer(transaction.customerId);
    if (!customer || !customer.phone) {
      return { success: false, error: 'Customer phone number not available' };
    }

    // Get branch name
    let branchName = 'Branch';
    if (transaction.branchId) {
      const branch = await getBranch(transaction.branchId);
      if (branch) {
        branchName = branch.name;
      }
    }

    // Build message with eTIMS fiscal data if available
    let eTIMSInfo = '';
    if (transaction.isFiscalized) {
      eTIMSInfo = `\n\n*eTIMS Fiscal Info:*\n`;
      if (transaction.cuInvoiceNumber) {
        eTIMSInfo += `CU Invoice: ${transaction.cuInvoiceNumber}\n`;
      }
      if (transaction.fiscalSignature) {
        eTIMSInfo += `Fiscal Sig: ${transaction.fiscalSignature.substring(0, 20)}...\n`;
      }
      if (transaction.qrCode && !transaction.qrCode.startsWith('data:') && !transaction.qrCode.startsWith('http')) {
        eTIMSInfo += `QR: ${transaction.qrCode.substring(0, 30)}...\n`;
      }
    }

    const template = smsConfig.templates?.saleCompleted || 
      `Thank you for your purchase at ${branchName}!\n\n` +
      `Invoice: ${transaction.transactionNumber}\n` +
      `Amount: ${formatCurrency(transaction.total)}\n` +
      `Date: ${format(transaction.createdAt.toDate(), 'dd/MM/yyyy HH:mm')}` +
      eTIMSInfo +
      `\nThank you for your business!`;

    // Send SMS
    const result = await sendSMS(smsConfigResult.config, {
      to: customer.phone,
      message: template,
    });

    if (result.success) {
      // Track SMS usage
      await trackSMSUsage(companyId, 1);
      return { success: true };
    } else {
      return { success: false, error: result.errorMessage || 'Failed to send SMS' };
    }
  } catch (error: any) {
    console.error('Error sending sale completed SMS:', error);
    return { success: false, error: error.message || 'Failed to send SMS notification' };
  }
};

/**
 * Send SMS notification for payment received
 */
export const sendPaymentReceivedSMS = async (
  companyId: string,
  transaction: SaleTransaction,
  amountPaid: number
): Promise<{ success: boolean; error?: string }> => {
  try {
    const hasSMSAccess = await hasFeatureAccess(companyId, 'smsNotifications');
    if (!hasSMSAccess) {
      return { success: false, error: 'SMS notifications not available' };
    }

    const company = await getCompany(companyId);
    if (!company || !company.settings.sms || !company.settings.sms.enabled) {
      return { success: false, error: 'SMS notifications not enabled' };
    }

    const smsConfig = company.settings.sms;

    if (!smsConfig.events.paymentReceived) {
      return { success: false, error: 'Payment received SMS notifications are disabled' };
    }

    if (!transaction.customerId) {
      return { success: false, error: 'No customer associated with transaction' };
    }

    const customer = await getCustomer(transaction.customerId);
    if (!customer || !customer.phone) {
      return { success: false, error: 'Customer phone number not available' };
    }

    // Get SMS configuration (uses platform-level API credentials)
    const smsConfigResult = await getSMSConfigForSending(companyId);
    if (!smsConfigResult.canSend || !smsConfigResult.config) {
      return { success: false, error: smsConfigResult.error || 'SMS service not available' };
    }

    // Build message with eTIMS fiscal data if available
    let eTIMSInfo = '';
    if (transaction.isFiscalized) {
      eTIMSInfo = `\n\n*eTIMS Fiscal Info:*\n`;
      if (transaction.cuInvoiceNumber) {
        eTIMSInfo += `CU Invoice: ${transaction.cuInvoiceNumber}\n`;
      }
    }

    const template = smsConfig.templates?.paymentReceived ||
      `Payment received!\n\n` +
      `Invoice: ${transaction.transactionNumber}\n` +
      `Amount: ${formatCurrency(amountPaid)}` +
      eTIMSInfo +
      `\nThank you!`;

    const result = await sendSMS(smsConfigResult.config, {
      to: customer.phone,
      message: template,
    });

    if (result.success) {
      // Track SMS usage
      await trackSMSUsage(companyId, 1);
      return { success: true };
    } else {
      return { success: false, error: result.errorMessage || 'Failed to send SMS' };
    }
  } catch (error: any) {
    console.error('Error sending payment received SMS:', error);
    return { success: false, error: error.message || 'Failed to send SMS notification' };
  }
};

/**
 * Send SMS notification for invoice generated
 */
export const sendInvoiceGeneratedSMS = async (
  companyId: string,
  transaction: SaleTransaction
): Promise<{ success: boolean; error?: string }> => {
  try {
    const hasSMSAccess = await hasFeatureAccess(companyId, 'smsNotifications');
    if (!hasSMSAccess) {
      return { success: false, error: 'SMS notifications not available' };
    }

    const company = await getCompany(companyId);
    if (!company || !company.settings.sms || !company.settings.sms.enabled) {
      return { success: false, error: 'SMS notifications not enabled' };
    }

    const smsConfig = company.settings.sms;

    if (!smsConfig.events.invoiceGenerated) {
      return { success: false, error: 'Invoice generated SMS notifications are disabled' };
    }

    if (!transaction.customerId) {
      return { success: false, error: 'No customer associated with transaction' };
    }

    const customer = await getCustomer(transaction.customerId);
    if (!customer || !customer.phone) {
      return { success: false, error: 'Customer phone number not available' };
    }

    // Get SMS configuration (uses platform-level API credentials)
    const smsConfigResult = await getSMSConfigForSending(companyId);
    if (!smsConfigResult.canSend || !smsConfigResult.config) {
      return { success: false, error: smsConfigResult.error || 'SMS service not available' };
    }

    // Build message with eTIMS fiscal data if available
    let eTIMSInfo = '';
    if (transaction.isFiscalized) {
      eTIMSInfo = `\n\n*eTIMS Fiscal Info:*\n`;
      if (transaction.cuInvoiceNumber) {
        eTIMSInfo += `CU Invoice: ${transaction.cuInvoiceNumber}\n`;
      }
    }

    const template = smsConfig.templates?.invoiceGenerated ||
      `Invoice Generated\n\n` +
      `Invoice No: ${transaction.transactionNumber}\n` +
      `Amount: ${formatCurrency(transaction.total)}\n` +
      `Date: ${format(transaction.createdAt.toDate(), 'dd/MM/yyyy')}` +
      eTIMSInfo +
      `\n\nThank you!`;

    const result = await sendSMS(smsConfigResult.config, {
      to: customer.phone,
      message: template,
    });

    if (result.success) {
      // Track SMS usage
      await trackSMSUsage(companyId, 1);
      return { success: true };
    } else {
      return { success: false, error: result.errorMessage || 'Failed to send SMS' };
    }
  } catch (error: any) {
    console.error('Error sending invoice generated SMS:', error);
    return { success: false, error: error.message || 'Failed to send SMS notification' };
  }
};

