/**
 * KCB Buni API Integration Service
 * Handles STK Push payments and payment callbacks
 */

import { encrypt, decrypt } from '@/lib/utils/crypto-utils';
import logger from '@/lib/utils/logger';

export interface BuniBranchConfig {
  branchId: string;
  consumerKey: string; // Encrypted
  consumerSecret: string; // Encrypted
  shortCode: string; // Business short code
  passKey: string; // Encrypted
  environment: 'sandbox' | 'production';
  callbackUrl?: string;
  accountReference?: string;
  transactionDesc?: string;
  isActive: boolean;
}

export interface BuniConfiguration {
  // Company-wide default configuration
  consumerKey: string; // Encrypted
  consumerSecret: string; // Encrypted
  shortCode: string; // Business short code
  passKey: string; // Encrypted
  environment: 'sandbox' | 'production';
  callbackUrl?: string;
  accountReference?: string;
  transactionDesc?: string;
  isActive: boolean;
  // Legacy: branchId for single branch-specific config (deprecated, use branchConfigs instead)
  branchId?: string;
  // New: Array of branch-specific configurations
  branchConfigs?: BuniBranchConfig[];
}

export interface BuniSTKPushRequest {
  phoneNumber: string; // Format: 254712345678
  amount: number;
  accountReference: string;
  transactionDesc: string;
  callbackUrl?: string;
}

export interface BuniSTKPushResponse {
  success: boolean;
  checkoutRequestID?: string;
  customerMessage?: string;
  merchantRequestID?: string;
  responseCode?: string;
  responseDescription?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface BuniPaymentCallback {
  Body: {
    stkCallback: {
      MerchantRequestID: string;
      CheckoutRequestID: string;
      ResultCode: number;
      ResultDesc: string;
      CallbackMetadata?: {
        Item: Array<{
          Name: string;
          Value: string | number;
        }>;
      };
    };
  };
}

export interface BuniPaymentStatus {
  checkoutRequestID: string;
  merchantRequestID: string;
  resultCode: number;
  resultDesc: string;
  receiptNumber?: string;
  transactionDate?: string;
  phoneNumber?: string;
  amount?: number;
}

/**
 * Get Buni API base URL based on environment
 */
const getBuniBaseUrl = (environment: 'sandbox' | 'production'): string => {
  return environment === 'production'
    ? 'https://api.buni.kcbgroup.com'
    : 'https://sandbox.buni.kcbgroup.com';
};

/**
 * Generate Buni API access token
 * Follows OAuth authentication pattern
 */
export const generateBuniAccessToken = async (
  config: BuniConfiguration
): Promise<{ success: boolean; accessToken?: string; error?: string }> => {
  try {
    const baseUrl = getBuniBaseUrl(config.environment);
    const authUrl = `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`;

    // Decrypt credentials
    let consumerKey: string;
    let consumerSecret: string;
    
    try {
      consumerKey = decryptBuniCredential(config.consumerKey);
      consumerSecret = decryptBuniCredential(config.consumerSecret);
    } catch (error: any) {
      return {
        success: false,
        error: `Failed to decrypt credentials: ${error.message}. Please check your credentials and try saving them again.`,
      };
    }

    // Validate credentials are not empty
    if (!consumerKey || consumerKey.trim() === '') {
      return {
        success: false,
        error: 'Consumer Key is missing or empty. Please enter your Consumer Key in the Buni configuration.',
      };
    }

    if (!consumerSecret || consumerSecret.trim() === '') {
      return {
        success: false,
        error: 'Consumer Secret is missing or empty. Please enter your Consumer Secret in the Buni configuration.',
      };
    }
    
    // Validate credentials don't look like they're still encrypted/masked
    if (consumerKey === '••••••••' || consumerSecret === '••••••••') {
      return {
        success: false,
        error: 'Credentials appear to be masked. Please re-enter your Consumer Key and Consumer Secret in the Buni configuration.',
      };
    }

    // Create Basic Auth header
    let credentials: string;
    if (typeof window === 'undefined') {
      // Server-side
      const Buffer = require('buffer').Buffer;
      credentials = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    } else {
      // Client-side
      credentials = btoa(`${consumerKey}:${consumerSecret}`);
    }

    const response = await fetch(authUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${credentials}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      
      if (response.status === 401) {
        errorMessage = 'Invalid Consumer Key or Consumer Secret. Please check your credentials.';
      } else if (response.status === 403) {
        errorMessage = 'Access forbidden. Check if your app is activated in KCB Buni Developer Portal.';
      }
      
      return {
        success: false,
        error: errorMessage,
      };
    }

    const data = await response.json();
    
    if (data.access_token) {
      return {
        success: true,
        accessToken: data.access_token,
      };
    } else {
      return {
        success: false,
        error: data.error_description || data.error || 'Failed to generate access token',
      };
    }
  } catch (error: any) {
    logger.error('Error generating Buni access token:', error);
    return {
      success: false,
      error: error.message || 'Failed to generate access token',
    };
  }
};

/**
 * Initiate STK Push payment
 */
export const initiateBuniSTKPush = async (
  config: BuniConfiguration,
  request: BuniSTKPushRequest
): Promise<BuniSTKPushResponse> => {
  try {
    // Get access token
    const tokenResult = await generateBuniAccessToken(config);
    if (!tokenResult.success || !tokenResult.accessToken) {
      logger.error('Buni STK Push - Token generation failed:', tokenResult.error);
      return {
        success: false,
        errorCode: 'AUTH_ERROR',
        errorMessage: tokenResult.error || 'Failed to authenticate with Buni API',
      };
    }

    // Validate access token exists and is not empty
    if (!tokenResult.accessToken || tokenResult.accessToken.trim() === '') {
      logger.error('Buni STK Push - Access token is empty');
      return {
        success: false,
        errorCode: 'AUTH_ERROR',
        errorMessage: 'Access token is empty. Please check your credentials and try again.',
      };
    }

    logger.debug('Buni STK Push - Access token generated successfully');

    const baseUrl = getBuniBaseUrl(config.environment);
    const stkPushUrl = `${baseUrl}/mpesa/stkpush/v1/processrequest`;

    // Format phone number (ensure it starts with 254)
    let phoneNumber = request.phoneNumber.replace(/\s+/g, '');
    if (phoneNumber.startsWith('0')) {
      phoneNumber = '254' + phoneNumber.substring(1);
    } else if (!phoneNumber.startsWith('254')) {
      phoneNumber = '254' + phoneNumber;
    }

    // Generate timestamp
    const timestamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0];
    const timestampFormatted = timestamp.replace('T', '');

    // Decrypt passkey
    const passKey = decryptBuniCredential(config.passKey);

    // Generate password (Base64 encoded)
    const password = typeof window === 'undefined'
      ? require('buffer').Buffer.from(`${config.shortCode}${passKey}${timestampFormatted}`).toString('base64')
      : btoa(`${config.shortCode}${passKey}${timestampFormatted}`);

    // Prepare STK Push request
    const stkPushRequest = {
      BusinessShortCode: config.shortCode,
      Password: password,
      Timestamp: timestampFormatted,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.round(request.amount), // Round to whole number
      PartyA: phoneNumber,
      PartyB: config.shortCode,
      PhoneNumber: phoneNumber,
      CallBackURL: request.callbackUrl || config.callbackUrl || (process.env.NEXT_PUBLIC_APP_URL ? `${process.env.NEXT_PUBLIC_APP_URL}/api/buni/callback` : undefined),
      AccountReference: request.accountReference || config.accountReference || 'POS',
      TransactionDesc: request.transactionDesc || config.transactionDesc || 'POS Payment',
    };

    logger.debug('Buni STK Push - Making request to:', stkPushUrl);
    logger.debug('Buni STK Push - Request body:', JSON.stringify(stkPushRequest, null, 2));

    const response = await fetch(stkPushUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${tokenResult.accessToken}`,
      },
      body: JSON.stringify(stkPushRequest),
    });

    logger.debug('Buni STK Push - Response status:', response.status, response.statusText);

    // Get response text first to handle both JSON and non-JSON responses
    const responseText = await response.text();
    logger.debug('Buni STK Push - Response body:', responseText.substring(0, 500));
    
    let data: any;
    
    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch (parseError) {
      // If response is not JSON, return error
      logger.error('Buni STK Push - Failed to parse response as JSON:', parseError);
      return {
        success: false,
        errorCode: 'INVALID_RESPONSE',
        errorMessage: `Invalid response from KCB Buni API: ${responseText.substring(0, 200)}`,
        responseCode: response.status.toString(),
        responseDescription: response.statusText,
      };
    }

    // Handle HTTP errors (401, 403, etc.)
    if (!response.ok) {
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      
      if (response.status === 401) {
        errorMessage = 'Invalid Access Token. This usually means:\n1. The access token has expired\n2. Invalid Consumer Key or Consumer Secret\n3. Your app is not activated in KCB Buni Developer Portal\n\nPlease check your credentials and try again.';
      } else if (response.status === 403) {
        errorMessage = 'Access forbidden. Check if your app is activated and has the required permissions in KCB Buni Developer Portal.';
      } else if (response.status === 400) {
        errorMessage = data.errorMessage || data.error_description || data.ResponseDescription || 'Bad request. Please check your STK Push parameters.';
      }
      
      // Try to get more specific error from response
      if (data.errorMessage) {
        errorMessage = data.errorMessage;
      } else if (data.error_description) {
        errorMessage = data.error_description;
      } else if (data.ResponseDescription) {
        errorMessage = data.ResponseDescription;
      }
      
      return {
        success: false,
        errorCode: 'API_ERROR',
        errorMessage,
        responseCode: response.status.toString(),
        responseDescription: response.statusText,
      };
    }

    // Handle successful response
    if (data.ResponseCode === '0' || data.responseCode === '0') {
      return {
        success: true,
        checkoutRequestID: data.CheckoutRequestID || data.checkoutRequestID,
        merchantRequestID: data.MerchantRequestID || data.merchantRequestID,
        customerMessage: data.CustomerMessage || data.customerMessage,
        responseCode: data.ResponseCode || data.responseCode,
        responseDescription: data.ResponseDescription || data.responseDescription,
      };
    } else {
      // API returned an error
      return {
        success: false,
        errorCode: data.ResponseCode || data.responseCode || 'UNKNOWN_ERROR',
        errorMessage: data.ResponseDescription || data.responseDescription || data.errorMessage || 'Unknown error from KCB Buni API',
        responseCode: data.ResponseCode || data.responseCode,
        responseDescription: data.ResponseDescription || data.responseDescription,
      };
    }
  } catch (error: any) {
    logger.error('Error initiating Buni STK Push:', error);
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      errorMessage: error.message || 'Failed to initiate STK Push',
    };
  }
};

/**
 * Process payment callback from KCB Buni
 */
export const processBuniPaymentCallback = (callback: BuniPaymentCallback): BuniPaymentStatus | null => {
  try {
    const stkCallback = callback.Body.stkCallback;
    
    if (stkCallback.ResultCode === 0) {
      // Payment successful
      const metadata = stkCallback.CallbackMetadata?.Item || [];
      const metadataMap = new Map(metadata.map((item) => [item.Name, item.Value]));

      return {
        checkoutRequestID: stkCallback.CheckoutRequestID,
        merchantRequestID: stkCallback.MerchantRequestID,
        resultCode: stkCallback.ResultCode,
        resultDesc: stkCallback.ResultDesc,
        receiptNumber: metadataMap.get('MpesaReceiptNumber') as string,
        transactionDate: metadataMap.get('TransactionDate') as string,
        phoneNumber: metadataMap.get('PhoneNumber') as string,
        amount: metadataMap.get('Amount') as number,
      };
    } else {
      // Payment failed
      return {
        checkoutRequestID: stkCallback.CheckoutRequestID,
        merchantRequestID: stkCallback.MerchantRequestID,
        resultCode: stkCallback.ResultCode,
        resultDesc: stkCallback.ResultDesc,
      };
    }
  } catch (error) {
    logger.error('Error processing Buni payment callback:', error);
    return null;
  }
};

/**
 * Encrypt Buni credentials using AES-256-GCM
 */
export const encryptBuniCredential = (value: string): string => {
  if (!value || value.trim() === '') {
    return '';
  }
  try {
    return encrypt(value);
  } catch (error: any) {
    logger.error('Error encrypting Buni credential:', error.message);
    throw new Error('Failed to encrypt Buni credential');
  }
};

/**
 * Decrypt Buni credentials
 */
export const decryptBuniCredential = (encrypted: string): string => {
  if (!encrypted || encrypted.trim() === '') {
    return '';
  }
  
  // Don't try to decrypt masked values
  if (encrypted === '••••••••') {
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
      logger.error('Failed to decrypt Buni credential:', error.message);
      throw new Error('Failed to decrypt Buni credential');
    }
  }
};

/**
 * Check if Buni credentials are complete (all 4 required fields)
 * Works for both BuniConfiguration and BuniBranchConfig
 */
export const isBuniCredentialsComplete = (config: BuniConfiguration | BuniBranchConfig | undefined | null): boolean => {
  if (!config) return false;
  
  // Check if all 4 required credentials are present and not empty
  const hasConsumerKey = !!(config.consumerKey && config.consumerKey.trim() !== '' && config.consumerKey !== '••••••••');
  const hasConsumerSecret = !!(config.consumerSecret && config.consumerSecret.trim() !== '' && config.consumerSecret !== '••••••••');
  const hasShortCode = !!(config.shortCode && config.shortCode.trim() !== '');
  const hasPassKey = !!(config.passKey && config.passKey.trim() !== '' && config.passKey !== '••••••••');
  
  return hasConsumerKey && hasConsumerSecret && hasShortCode && hasPassKey;
};

/**
 * Validate Buni configuration
 * Works for both BuniConfiguration and BuniBranchConfig
 */
export const validateBuniConfiguration = (config: BuniConfiguration | BuniBranchConfig): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];

  if (!config.consumerKey || config.consumerKey.trim() === '' || config.consumerKey === '••••••••') {
    errors.push('Consumer Key is required');
  }

  if (!config.consumerSecret || config.consumerSecret.trim() === '' || config.consumerSecret === '••••••••') {
    errors.push('Consumer Secret is required');
  }

  if (!config.shortCode || config.shortCode.trim() === '') {
    errors.push('Short Code is required');
  }

  if (!config.passKey || config.passKey.trim() === '' || config.passKey === '••••••••') {
    errors.push('Pass Key is required');
  }

  if (!config.callbackUrl || config.callbackUrl.trim() === '') {
    errors.push('Callback URL is required');
  } else {
    // Validate callback URL format
    try {
      const url = new URL(config.callbackUrl);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        errors.push('Callback URL must use HTTP or HTTPS protocol');
      }
      // Warn about localhost (but allow for ngrok/tunnels)
      if (url.hostname === 'localhost' && !url.hostname.includes('ngrok') && !url.hostname.includes('tunnel')) {
        errors.push('Callback URL cannot be localhost. Use a publicly accessible URL or ngrok for local testing');
      }
    } catch {
      errors.push('Callback URL must be a valid URL');
    }
  }

  if (!['sandbox', 'production'].includes(config.environment)) {
    errors.push('Environment must be sandbox or production');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

/**
 * Get BUNI configuration for a specific branch
 * Checks branchConfigs array first, then legacy branchId, then returns company-wide config
 */
export const getBuniConfigForBranch = (
  companyConfig: BuniConfiguration | undefined | null,
  branchId?: string
): BuniConfiguration | null => {
  if (!companyConfig) return null;

  // If branchId is provided, check for branch-specific config
  if (branchId) {
    // First, check new branchConfigs array
    if (companyConfig.branchConfigs && companyConfig.branchConfigs.length > 0) {
      const branchConfig = companyConfig.branchConfigs.find(bc => bc.branchId === branchId);
      if (branchConfig) {
        // Return branch config merged with company-wide defaults for missing fields
        return {
          ...companyConfig,
          ...branchConfig,
          // Ensure branchId is set for identification
        };
      }
    }

    // Fallback to legacy branchId field (for backward compatibility)
    if (companyConfig.branchId === branchId) {
      return companyConfig;
    }
  }

  // Return company-wide config (or null if not active)
  return companyConfig;
};

/**
 * Test Buni connection
 */
export const testBuniConnection = async (config: BuniConfiguration): Promise<{ success: boolean; message: string }> => {
  try {
    const validation = validateBuniConfiguration(config);
    if (!validation.valid) {
      return {
        success: false,
        message: `Configuration invalid: ${validation.errors.join(', ')}`,
      };
    }

    // Test by getting access token
    const tokenResult = await generateBuniAccessToken(config);
    
    if (tokenResult.success) {
      return {
        success: true,
        message: 'Buni API connection successful',
      };
    } else {
      return {
        success: false,
        message: `Connection failed: ${tokenResult.error}`,
      };
    }
  } catch (error: any) {
    return {
      success: false,
      message: `Error testing connection: ${error.message}`,
    };
  }
};


