/**
 * WhatsApp Configuration Service
 * Gets WhatsApp configuration for sending - uses platform-level config and user device ID
 */

import { getCompany } from './companies';
import { getPlatformConfig } from './platform';
import { decryptSMSCredential } from './sms';
import { WhatsAppConfig } from './whatsapp';
import { getUser } from './users';

/**
 * Get WhatsApp configuration for sending
 * Uses platform-level API credentials, company-level enable/disable, and user's device ID
 */
export const getWhatsAppConfigForSending = async (
  companyId: string,
  userId: string
): Promise<{ canSend: boolean; config: WhatsAppConfig | null; error?: string }> => {
  try {
    // Get company settings
    const company = await getCompany(companyId);
    if (!company) {
      return {
        canSend: false,
        config: null,
        error: 'Company not found',
      };
    }

    // Get platform configuration (where API credentials are stored)
    const platformConfig = await getPlatformConfig();
    if (!platformConfig || !platformConfig.smsProvider?.umscomms?.enabled) {
      return {
        canSend: false,
        config: null,
        error: 'WhatsApp service not configured at platform level. Please configure UMSComms credentials.',
      };
    }

    const umscommsConfig = platformConfig.smsProvider.umscomms;
    
    // Get API credentials from platform config
    const apiKey = umscommsConfig.defaultApiKey;
    const appId = umscommsConfig.defaultAppId;
    
    if (!apiKey || !appId) {
      return {
        canSend: false,
        config: null,
        error: 'WhatsApp API credentials not configured. Please configure credentials in the platform settings.',
      };
    }

    // Get user profile to get device ID
    const userProfile = await getUser(userId);
    if (!userProfile) {
      return {
        canSend: false,
        config: null,
        error: 'User profile not found',
      };
    }

    // Get device ID from user profile (whatsappDeviceId field)
    // Users need to configure their WhatsApp device ID in their profile settings
    const deviceId = userProfile.whatsappDeviceId || process.env.NEXT_PUBLIC_UMSCOMMS_DEVICE_ID;
    
    if (!deviceId) {
      return {
        canSend: false,
        config: null,
        error: 'WhatsApp device ID not configured. Please configure your WhatsApp device ID in your profile settings. The device ID is obtained from your UMSComms connected Android device.',
      };
    }

    // Return WhatsApp config
    return {
      canSend: true,
      config: {
        apiKey: decryptSMSCredential(apiKey),
        appId: appId,
        deviceId: deviceId,
        apiUrl: umscommsConfig.defaultApiUrl || 'https://comms.umeskiasoftwares.com',
      },
    };
  } catch (error: any) {
    console.error('Error getting WhatsApp config:', error);
    return {
      canSend: false,
      config: null,
      error: error.message || 'Failed to get WhatsApp configuration',
    };
  }
};

