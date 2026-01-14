/**
 * SMS Configuration Service
 * Gets SMS configuration for sending - uses platform-level config
 * Companies only control enable/disable and event preferences
 */

import { getCompany } from './companies';
import { getPlatformConfig } from './platform';
import { decryptSMSCredential } from './sms';
import { SMSConfig } from './sms';

/**
 * Get SMS configuration for sending
 * Uses platform-level API credentials from ballistics page, company-level enable/disable and preferences
 */
export const getSMSConfigForSending = async (
  companyId: string
): Promise<{ canSend: boolean; config: SMSConfig | null; error?: string }> => {
  try {
    // Get company settings
    const company = await getCompany(companyId);
    if (!company || !company.settings.sms || !company.settings.sms.enabled) {
      return {
        canSend: false,
        config: null,
        error: 'SMS notifications not enabled for this company',
      };
    }

    // Get platform configuration (where ballistics page saves credentials)
    const platformConfig = await getPlatformConfig();
    if (!platformConfig || !platformConfig.smsProvider?.umscomms?.enabled) {
      return {
        canSend: false,
        config: null,
        error: 'SMS service not configured at platform level',
      };
    }

    const umscommsConfig = platformConfig.smsProvider.umscomms;
    
    // Always use platform ballistics credentials (all companies use the same credentials)
    const apiKey = umscommsConfig.defaultApiKey;
    const appId = umscommsConfig.defaultAppId;
    
    if (!apiKey || !appId) {
      return {
        canSend: false,
        config: null,
        error: 'SMS API credentials not configured. Please configure credentials in the platform ballistics page.',
      };
    }

    // Return SMS config using platform ballistics credentials (all companies use these)
    return {
      canSend: true,
      config: {
        apiKey: decryptSMSCredential(apiKey),
        appId: appId,
        senderId: umscommsConfig.defaultSenderId || 'UMS_SMS',
        apiUrl: umscommsConfig.defaultApiUrl || 'https://comms.umeskiasoftwares.com',
      },
    };
  } catch (error: any) {
    console.error('Error getting SMS config:', error);
    return {
      canSend: false,
      config: null,
      error: error.message || 'Failed to get SMS configuration',
    };
  }
};

