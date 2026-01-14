/**
 * UMSComms SMS Service
 * Handles SMS notifications via UMSComms API
 */

import { encrypt, decrypt } from '@/lib/utils/crypto-utils';
import logger from '@/lib/utils/logger';

export interface SMSConfig {
  apiKey: string; // UMSComms API Key
  appId: string; // UMSComms App ID
  senderId?: string; // Sender ID (default: UMS_SMS or UMS_TX)
  apiUrl?: string; // Optional custom API URL
}

export interface SendSMSOptions {
  to: string | string[]; // Phone number(s) in international format (254712345678)
  message: string; // Message content (max 160 chars per SMS)
  from?: string; // Sender ID override
}

export interface SMSResponse {
  success: boolean;
  messageId?: string;
  transactionId?: string;
  errorCode?: string;
  errorMessage?: string;
  cost?: number;
  recipients?: Array<{
    phone: string;
    status: string;
    messageId?: string;
    cost?: number;
  }>;
}

// Default UMSComms API URL
const getDefaultAPIUrl = (): string => {
  return process.env.NEXT_PUBLIC_UMSCOMMS_API_URL || 'https://comms.umeskiasoftwares.com';
};

/**
 * Format phone number to UMSComms format (254712345678)
 */
const formatPhoneNumber = (phone: string): string => {
  let phoneNumber = phone.trim();
  
  // Remove any spaces, dashes, or other characters
  phoneNumber = phoneNumber.replace(/[\s\-\(\)]/g, '');
  
  // Remove + if present
  if (phoneNumber.startsWith('+')) {
    phoneNumber = phoneNumber.substring(1);
  }
  
  // Handle Kenyan numbers
  if (phoneNumber.startsWith('0')) {
    return '254' + phoneNumber.substring(1);
  } else if (phoneNumber.startsWith('254')) {
    return phoneNumber;
  } else if (phoneNumber.length === 9) {
    // Assume Kenyan number without country code
    return '254' + phoneNumber;
  }
  
  // Default: assume it's already in correct format
  return phoneNumber;
};

/**
 * Send SMS via UMSComms API
 * Uses server-side API route to avoid CORS issues
 */
export const sendSMS = async (
  config: SMSConfig,
  options: SendSMSOptions
): Promise<SMSResponse> => {
  try {
    // Call our server-side API route instead of calling UMSComms directly
    // This avoids CORS issues
    const apiUrl = '/api/sms/send';
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        config: {
          ...config,
          apiUrl: config.apiUrl || getDefaultAPIUrl(),
        },
        options,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({
        errorCode: `HTTP_${response.status}`,
        errorMessage: `HTTP ${response.status}: ${response.statusText}`,
      }));
      
      return {
        success: false,
        errorCode: errorData.errorCode || `HTTP_${response.status}`,
        errorMessage: errorData.errorMessage || `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const result = await response.json();
    return result;
  } catch (error: any) {
    logger.error('Error sending SMS:', error);
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      errorMessage: error.message || 'Failed to send SMS. Please check your internet connection.',
    };
  }
};

/**
 * Test SMS connection
 * Uses server-side API route to avoid CORS issues
 */
export const testSMSConnection = async (config: SMSConfig): Promise<{
  success: boolean;
  message: string;
}> => {
  try {
    // Call our server-side test API route
    const response = await fetch('/api/sms/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ 
        config: {
          ...config,
          apiUrl: config.apiUrl || getDefaultAPIUrl(),
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({
        message: `HTTP ${response.status}: ${response.statusText}`,
      }));
      
      return {
        success: false,
        message: errorData.message || `HTTP ${response.status}: ${response.statusText}`,
      };
    }

    const result = await response.json();
    return result;
  } catch (error: any) {
    return {
      success: false,
      message: error.message || 'Failed to test SMS connection',
    };
  }
};

/**
 * Encrypt SMS credentials using secure encryption
 */
export const encryptSMSCredential = (plainText: string): string => {
  if (!plainText || plainText.trim() === '') {
    return '';
  }

  try {
    return encrypt(plainText);
  } catch (error: any) {
    logger.error('Error encrypting SMS credential:', error);
    throw new Error('Failed to encrypt SMS credential');
  }
};

/**
 * Decrypt SMS credentials
 */
export const decryptSMSCredential = (encrypted: string): string => {
  if (!encrypted || encrypted.trim() === '') {
    return '';
  }

  try {
    return decrypt(encrypted);
  } catch (error: any) {
    // If decryption fails, try legacy base64 decode for backward compatibility
    try {
      if (typeof window === 'undefined') {
        return Buffer.from(encrypted, 'base64').toString('utf-8');
      }
      return atob(encrypted);
    } catch {
      logger.warn('Failed to decrypt SMS credential:', error.message);
      return ''; // Return empty string on failure
    }
  }
};
