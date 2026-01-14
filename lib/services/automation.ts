/**
 * Automation Service
 * Handles scheduled automated tasks like balance reminders, pre-delivery order requests, etc.
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  updateDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { getCompany } from './companies';
import { getCustomers, getCustomer } from './customers';
import { hasFeatureAccess } from './subscription';
import { sendSMS } from './sms';
import { trackSMSUsage } from './sms-usage';
import { getSMSConfigForSending } from './sms-config';
import { Customer, AutomationConfig } from '@/types';
import { formatCurrency } from '@/lib/utils/format';
import { format, addDays, isBefore, parse } from 'date-fns';

/**
 * Get automation configuration for a company
 */
export const getAutomationConfig = async (companyId: string): Promise<AutomationConfig | null> => {
  try {
    const company = await getCompany(companyId);
    if (!company || !company.settings.automation) {
      return null;
    }
    return company.settings.automation;
  } catch (error) {
    console.error('Error getting automation config:', error);
    return null;
  }
};

/**
 * Update automation configuration
 */
export const updateAutomationConfig = async (
  companyId: string,
  config: Partial<AutomationConfig>
): Promise<void> => {
  try {
    const { updateCompany } = await import('./companies');
    // Use Firestore updateDoc directly to update nested settings
    const { doc, updateDoc, Timestamp } = await import('firebase/firestore');
    const { db } = await import('@/lib/firebase/config');
    await updateDoc(doc(db, 'companies', companyId), {
      'settings.automation': config,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating automation config:', error);
    throw error;
  }
};

/**
 * Send balance reminder SMS to customers with outstanding balances
 */
export const sendBalanceReminders = async (
  companyId: string
): Promise<{ sent: number; failed: number; errors: string[] }> => {
  const errors: string[] = [];
  let sent = 0;
  let failed = 0;

  try {
    // Check SMS feature access
    const hasSMSAccess = await hasFeatureAccess(companyId, 'smsNotifications');
    if (!hasSMSAccess) {
      return { sent: 0, failed: 0, errors: ['SMS notifications not available in subscription plan'] };
    }

    // Get company and automation config
    const company = await getCompany(companyId);
    if (!company || !company.settings.sms || !company.settings.sms.enabled) {
      return { sent: 0, failed: 0, errors: ['SMS notifications not enabled'] };
    }

    const automationConfig = company.settings.automation;
    if (!automationConfig || !automationConfig.enabled || !automationConfig.balanceReminders.enabled) {
      return { sent: 0, failed: 0, errors: ['Balance reminders not enabled'] };
    }

    const balanceConfig = automationConfig.balanceReminders;

    // Get customers with outstanding balances
    const customers = await getCustomers(companyId);
    const customersWithBalance = customers.filter(c => 
      c.phone && 
      c.currentBalance && 
      c.currentBalance >= balanceConfig.minBalance &&
      c.isActive
    );

    if (customersWithBalance.length === 0) {
      return { sent: 0, failed: 0, errors: [] };
    }

    // Get SMS configuration (uses platform-level API credentials)
    const smsConfigResult = await getSMSConfigForSending(company.id);
    if (!smsConfigResult.canSend || !smsConfigResult.config) {
      return { sent: 0, failed: 0, errors: [smsConfigResult.error || 'SMS service not available'] };
    }

    // Send reminders in batches
    const batchSize = 10;
    for (let i = 0; i < customersWithBalance.length; i += batchSize) {
      const batch = customersWithBalance.slice(i, i + batchSize);

      await Promise.all(
        batch.map(async (customer) => {
          try {
            // Check if reminder was sent recently (if tracking is implemented)
            // For now, we'll send to all customers with balances

            // Build message
            const template = balanceConfig.messageTemplate || 
              `Dear ${customer.name},\n\n` +
              `You have an outstanding balance of ${formatCurrency(customer.currentBalance || 0)}.\n\n` +
              `Please settle your account at your earliest convenience.\n\n` +
              `Thank you for your business!`;

            const result = await sendSMS(smsConfigResult.config!, {
              to: customer.phone!,
              message: template,
            });

            if (result.success) {
              sent++;
              // Track SMS usage
              await trackSMSUsage(company.id, 1);
            } else {
              failed++;
              errors.push(`Failed to send to ${customer.name}: ${result.errorMessage}`);
            }
          } catch (error: any) {
            failed++;
            errors.push(`Error sending to ${customer.name}: ${error.message}`);
          }
        })
      );

      // Small delay between batches
      if (i + batchSize < customersWithBalance.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // Update last run time
    await updateAutomationConfig(companyId, {
      lastRunAt: Timestamp.now(),
    });

    return { sent, failed, errors };
  } catch (error: any) {
    errors.push(`Error in balance reminders: ${error.message}`);
    return { sent, failed, errors };
  }
};

/**
 * Send pre-delivery order requests to remote customers
 */
export const sendPreDeliveryOrderRequests = async (
  companyId: string
): Promise<{ sent: number; failed: number; errors: string[] }> => {
  const errors: string[] = [];
  let sent = 0;
  let failed = 0;

  try {
    // Check SMS feature access
    const hasSMSAccess = await hasFeatureAccess(companyId, 'smsNotifications');
    if (!hasSMSAccess) {
      return { sent: 0, failed: 0, errors: ['SMS notifications not available'] };
    }

    // Get company and automation config
    const company = await getCompany(companyId);
    if (!company || !company.settings.sms || !company.settings.sms.enabled) {
      return { sent: 0, failed: 0, errors: ['SMS notifications not enabled'] };
    }

    const automationConfig = company.settings.automation;
    if (!automationConfig || !automationConfig.enabled || !automationConfig.preDeliveryOrderRequests.enabled) {
      return { sent: 0, failed: 0, errors: ['Pre-delivery order requests not enabled'] };
    }

    const deliveryConfig = automationConfig.preDeliveryOrderRequests;
    const daysBefore = deliveryConfig.daysBeforeDelivery;

    // Calculate target delivery date (daysBefore days from now)
    const targetDeliveryDate = addDays(new Date(), daysBefore);
    const targetDateStr = format(targetDeliveryDate, 'yyyy-MM-dd');

    // Get remote customers (customers with delivery schedules or marked as remote)
    const customers = await getCustomers(companyId);
    let remoteCustomers = customers.filter(c => 
      c.phone && 
      c.isActive
    );

    // Filter to only remote customers if configured
    if (deliveryConfig.onlyRemoteCustomers) {
      // For now, we'll check if customer has a delivery address or is marked as remote
      // You can enhance this based on your customer data structure
      remoteCustomers = remoteCustomers.filter(c => 
        c.address || 
        (c as any).isRemote === true ||
        (c as any).deliveryAddress
      );
    }

    if (remoteCustomers.length === 0) {
      return { sent: 0, failed: 0, errors: [] };
    }

    // Get SMS configuration (uses platform-level API credentials)
    const smsConfigResult = await getSMSConfigForSending(company.id);
    if (!smsConfigResult.canSend || !smsConfigResult.config) {
      return { sent: 0, failed: 0, errors: [smsConfigResult.error || 'SMS service not available'] };
    }

    // Build message
    const template = deliveryConfig.messageTemplate ||
      `Dear Customer,\n\n` +
      `This is a friendly reminder to place your order for delivery on ${format(targetDeliveryDate, 'MMM dd, yyyy')}.\n\n` +
      `Please contact us to place your order.\n\n` +
      `Thank you!`;

    // Send to all remote customers
    const batchSize = 10;
    for (let i = 0; i < remoteCustomers.length; i += batchSize) {
      const batch = remoteCustomers.slice(i, i + batchSize);

      await Promise.all(
        batch.map(async (customer) => {
          try {
            // Personalize message with customer name
            const personalizedMessage = template.replace('Customer', customer.name);

            const result = await sendSMS(smsConfigResult.config!, {
              to: customer.phone!,
              message: personalizedMessage,
            });

            if (result.success) {
              sent++;
              // Track SMS usage
              await trackSMSUsage(company.id, 1);
            } else {
              failed++;
              errors.push(`Failed to send to ${customer.name}: ${result.errorMessage}`);
            }
          } catch (error: any) {
            failed++;
            errors.push(`Error sending to ${customer.name}: ${error.message}`);
          }
        })
      );

      // Small delay between batches
      if (i + batchSize < remoteCustomers.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return { sent, failed, errors };
  } catch (error: any) {
    errors.push(`Error in pre-delivery order requests: ${error.message}`);
    return { sent, failed, errors };
  }
};

/**
 * Run all enabled automations for a company
 */
export const runAutomations = async (
  companyId: string
): Promise<{
  balanceReminders: { sent: number; failed: number; errors: string[] };
  preDeliveryOrders: { sent: number; failed: number; errors: string[] };
}> => {
  const results = {
    balanceReminders: { sent: 0, failed: 0, errors: [] as string[] },
    preDeliveryOrders: { sent: 0, failed: 0, errors: [] as string[] },
  };

  try {
    const automationConfig = await getAutomationConfig(companyId);
    if (!automationConfig || !automationConfig.enabled) {
      return results;
    }

    // Run balance reminders if enabled
    if (automationConfig.balanceReminders.enabled) {
      const now = new Date();
      const sendTime = parse(automationConfig.balanceReminders.sendTime, 'HH:mm', now);
      const currentTime = parse(format(now, 'HH:mm'), 'HH:mm', now);

      // Check if it's time to send (within 1 hour window)
      const timeDiff = Math.abs(currentTime.getTime() - sendTime.getTime());
      if (timeDiff < 60 * 60 * 1000) { // 1 hour window
        results.balanceReminders = await sendBalanceReminders(companyId);
      }
    }

    // Run pre-delivery order requests if enabled
    if (automationConfig.preDeliveryOrderRequests.enabled) {
      const now = new Date();
      const sendTime = parse(automationConfig.preDeliveryOrderRequests.sendTime, 'HH:mm', now);
      const currentTime = parse(format(now, 'HH:mm'), 'HH:mm', now);

      // Check if it's time to send (within 1 hour window)
      const timeDiff = Math.abs(currentTime.getTime() - sendTime.getTime());
      if (timeDiff < 60 * 60 * 1000) { // 1 hour window
        results.preDeliveryOrders = await sendPreDeliveryOrderRequests(companyId);
      }
    }

    return results;
  } catch (error: any) {
    console.error('Error running automations:', error);
    return results;
  }
};

/**
 * Run automations for all companies (called by cron job)
 */
export const runAllCompanyAutomations = async (): Promise<{
  companiesProcessed: number;
  totalSent: number;
  totalFailed: number;
  errors: string[];
}> => {
  const errors: string[] = [];
  let companiesProcessed = 0;
  let totalSent = 0;
  let totalFailed = 0;

  try {
    // Get all companies
    const companiesRef = collection(db, 'companies');
    const snapshot = await getDocs(companiesRef);

    for (const companyDoc of snapshot.docs) {
      try {
        const companyId = companyDoc.id;
        const results = await runAutomations(companyId);

        companiesProcessed++;
        totalSent += results.balanceReminders.sent + results.preDeliveryOrders.sent;
        totalFailed += results.balanceReminders.failed + results.preDeliveryOrders.failed;

        if (results.balanceReminders.errors.length > 0) {
          errors.push(...results.balanceReminders.errors);
        }
        if (results.preDeliveryOrders.errors.length > 0) {
          errors.push(...results.preDeliveryOrders.errors);
        }
      } catch (error: any) {
        errors.push(`Error processing company ${companyDoc.id}: ${error.message}`);
      }
    }

    return { companiesProcessed, totalSent, totalFailed, errors };
  } catch (error: any) {
    errors.push(`Error running all automations: ${error.message}`);
    return { companiesProcessed, totalSent, totalFailed, errors };
  }
};

