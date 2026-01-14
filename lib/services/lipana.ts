/**
 * Lipana M-Pesa Send Money API Integration Service
 * Handles STK Push payments and payment callbacks
 */

import { encrypt, decrypt } from '@/lib/utils/crypto-utils';
import logger from '@/lib/utils/logger';

export interface LipanaConfiguration {
  apiKey: string; // Encrypted - lip_sk_live_... or lip_sk_test_...
  environment: 'sandbox' | 'production';
  isActive: boolean;
  webhookSecret?: string; // Encrypted - for webhook signature verification
  webhookUrl?: string; // Webhook callback URL
}

export interface LipanaSTKPushRequest {
  phone: string; // Format: +254712345678 or 254712345678
  amount: number; // Minimum: 10 KES
}

export interface LipanaSTKPushResponse {
  success: boolean;
  message: string;
  data?: {
    transactionId: string;
    status: 'pending' | 'success' | 'failed';
    checkoutRequestID: string;
    message: string;
  };
  error?: string;
}

export interface LipanaPaymentCallback {
  event: 'payment.success' | 'payment.failed' | 'payment.pending';
  data: {
    transactionId: string;
    amount: number;
    currency: string;
    status: 'success' | 'failed' | 'pending';
    phone: string;
    checkoutRequestID?: string;
    timestamp: string;
  };
}

export interface LipanaPaymentStatus {
  transactionId: string;
  checkoutRequestID: string;
  status: 'pending' | 'success' | 'failed';
  amount?: number;
  phone?: string;
  receiptNumber?: string;
  transactionDate?: string;
  error?: string;
}

/**
 * Get Lipana API base URL based on environment
 */
const getLipanaBaseUrl = (): string => {
  return 'https://api.lipana.dev/v1';
};

/**
 * Encrypt Lipana credential (API key or webhook secret)
 */
export const encryptLipanaCredential = (credential: string): string => {
  if (!credential) return '';
  try {
    return encrypt(credential);
  } catch (error: any) {
    logger.error('Error encrypting Lipana credential:', error);
    throw new Error('Failed to encrypt Lipana credential');
  }
};

/**
 * Decrypt Lipana credential
 */
export const decryptLipanaCredential = (encrypted: string): string => {
  if (!encrypted) return '';
  try {
    return decrypt(encrypted);
  } catch (error: any) {
    // Try legacy base64 decode for backward compatibility
    try {
      if (typeof window === 'undefined') {
        return Buffer.from(encrypted, 'base64').toString('utf-8');
      }
      return atob(encrypted);
    } catch {
      // If decryption fails, return empty string
      logger.warn('Failed to decrypt credential:', error.message);
      return '';
    }
  }
};

/**
 * Initiate Lipana STK Push payment
 */
export const initiateLipanaSTKPush = async (
  config: LipanaConfiguration,
  request: LipanaSTKPushRequest
): Promise<LipanaSTKPushResponse> => {
  try {
    const apiKey = decryptLipanaCredential(config.apiKey);
    
    if (!apiKey) {
      return {
        success: false,
        message: 'Lipana API key is not configured',
        error: 'API key missing',
      };
    }

    // Validate minimum amount
    if (request.amount < 10) {
      return {
        success: false,
        message: 'Minimum transaction amount is Ksh 10',
        error: 'Amount too low',
      };
    }

    // Format phone number
    let phone = request.phone.replace(/\D/g, '');
    if (phone.startsWith('0')) {
      phone = '254' + phone.substring(1);
    } else if (!phone.startsWith('254')) {
      phone = '254' + phone;
    }
    phone = '+' + phone;

    const baseUrl = getLipanaBaseUrl();
    const response = await fetch(`${baseUrl}/transactions/push-stk`, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        phone,
        amount: request.amount,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        message: data.message || data.error || 'Failed to initiate STK push',
        error: data.error || 'Unknown error',
      };
    }

    if (data.success && data.data) {
      return {
        success: true,
        message: data.message || 'STK push initiated successfully',
        data: {
          transactionId: data.data.transactionId,
          status: data.data.status || 'pending',
          checkoutRequestID: data.data.checkoutRequestID,
          message: data.data.message || 'STK push sent to your phone',
        },
      };
    }

    return {
      success: false,
      message: data.message || 'Failed to initiate STK push',
      error: 'Invalid response format',
    };
  } catch (error: any) {
    logger.error('Error initiating Lipana STK push:', error);
    return {
      success: false,
      message: error.message || 'Failed to initiate STK push',
      error: error.message || 'Network error',
    };
  }
};

/**
 * Process Lipana payment callback
 */
export const processLipanaPaymentCallback = (
  body: any
): LipanaPaymentStatus | null => {
  try {
    const { event, data } = body;

    if (!event || !data || !data.transactionId) {
      return null;
    }

    const status = data.status === 'success' ? 'success' : 
                   data.status === 'failed' ? 'failed' : 'pending';

    return {
      transactionId: data.transactionId,
      checkoutRequestID: data.checkoutRequestID || '',
      status,
      amount: data.amount,
      phone: data.phone,
      receiptNumber: data.receiptNumber || data.transactionId,
      transactionDate: data.timestamp,
      error: status === 'failed' ? (data.error || 'Payment failed') : undefined,
    };
  } catch (error: any) {
    logger.error('Error processing Lipana callback:', error);
    return null;
  }
};

/**
 * Verify Lipana webhook signature
 */
export const verifyLipanaWebhookSignature = (
  payload: string,
  signature: string,
  webhookSecret: string
): boolean => {
  try {
    const crypto = require('crypto');
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(payload)
      .digest('hex');
    
    // Use constant-time comparison to prevent timing attacks
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  } catch (error: any) {
    logger.error('Error verifying webhook signature:', error);
    return false;
  }
};

/**
 * Check if Lipana credentials are complete
 */
export const isLipanaCredentialsComplete = (
  config: LipanaConfiguration | undefined | null
): boolean => {
  if (!config) return false;
  
  const hasApiKey = !!(config.apiKey && config.apiKey.trim() !== '' && config.apiKey !== '••••••••');
  
  return hasApiKey;
};

/**
 * Validate Lipana configuration
 */
export const validateLipanaConfiguration = (
  config: LipanaConfiguration
): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];

  if (!config.apiKey || config.apiKey.trim() === '' || config.apiKey === '••••••••') {
    errors.push('API Key is required');
  } else {
    const decrypted = decryptLipanaCredential(config.apiKey);
    if (!decrypted.startsWith('lip_sk_')) {
      errors.push('API Key must start with lip_sk_live_ or lip_sk_test_');
    }
  }

  if (!config.environment || (config.environment !== 'sandbox' && config.environment !== 'production')) {
    errors.push('Environment must be either "sandbox" or "production"');
  }

  if (config.webhookUrl && config.webhookUrl.trim() !== '') {
    try {
      const url = new URL(config.webhookUrl);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        errors.push('Webhook URL must use HTTP or HTTPS protocol');
      }
    } catch {
      errors.push('Webhook URL must be a valid URL');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

/**
 * Get Lipana configuration for a specific branch
 * For now, Lipana is company-wide only (can be extended to branch-specific later)
 */
export const getLipanaConfigForBranch = (
  companyConfig: LipanaConfiguration | undefined | null,
  branchId?: string
): LipanaConfiguration | null => {
  if (!companyConfig) return null;
  // For now, return company-wide config (can add branch-specific logic later)
  return companyConfig;
};

