/**
 * UMSComms WhatsApp Service
 * Handles WhatsApp messaging via UMSComms API
 */

export interface WhatsAppConfig {
  apiKey: string; // UMSComms API Key
  appId: string; // UMSComms App ID
  deviceId: string; // Device ID of the logged-in user's WhatsApp device
  apiUrl?: string; // Optional custom API URL
}

export interface SendWhatsAppOptions {
  to: string; // Phone number in international format (254712345678)
  message: string; // Message content (max 4096 chars for WhatsApp)
}

export interface WhatsAppResponse {
  success: boolean;
  messageId?: string;
  transactionId?: string;
  errorCode?: string;
  errorMessage?: string;
  cost?: number;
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
 * Send WhatsApp message via UMSComms API
 * Uses server-side API route to avoid CORS issues
 */
export const sendWhatsApp = async (
  config: WhatsAppConfig,
  options: SendWhatsAppOptions
): Promise<WhatsAppResponse> => {
  try {
    // Call our server-side API route instead of calling UMSComms directly
    // This avoids CORS issues
    const apiUrl = '/api/whatsapp/send';
    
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
        options: {
          ...options,
          to: formatPhoneNumber(options.to),
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({
        errorCode: `HTTP_${response.status}`,
        errorMessage: `HTTP ${response.status}: ${response.statusText}`,
      }));
      
      return {
        success: false,
        errorCode: errorData.errorCode,
        errorMessage: errorData.errorMessage || 'Failed to send WhatsApp message',
      };
    }

    const data = await response.json();
    return data;
  } catch (error: any) {
    console.error('Error sending WhatsApp message:', error);
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      errorMessage: error.message || 'Failed to send WhatsApp message. Please check your internet connection.',
    };
  }
};

