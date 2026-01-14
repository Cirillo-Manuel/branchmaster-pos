import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { PlatformSMSConfiguration } from '@/types';

const PLATFORM_SMS_CONFIG_DOC_ID = 'platform_sms_config';

// Get platform SMS configuration
export const getPlatformSMSConfig = async (): Promise<PlatformSMSConfiguration | null> => {
  try {
    const configDoc = await getDoc(
      doc(db, 'platformConfig', PLATFORM_SMS_CONFIG_DOC_ID)
    );
    
    if (configDoc.exists()) {
      return configDoc.data() as PlatformSMSConfiguration;
    }
    return null;
  } catch (error) {
    console.error('Error getting platform SMS config:', error);
    return null;
  }
};

// Create or update platform SMS configuration (super admin only)
export const updatePlatformSMSConfig = async (
  config: Partial<PlatformSMSConfiguration>,
  updatedBy: string
): Promise<void> => {
  try {
    const existing = await getPlatformSMSConfig();
    const now = Timestamp.now();

    const platformConfig: PlatformSMSConfiguration = {
      enabled: config.enabled ?? existing?.enabled ?? false,
      apiKey: config.apiKey ?? existing?.apiKey ?? '',
      appId: config.appId ?? existing?.appId ?? '',
      senderId: config.senderId ?? existing?.senderId,
      apiUrl: config.apiUrl ?? existing?.apiUrl ?? 'https://comms.umeskiasoftwares.com',
      monthlyFee: config.monthlyFee ?? existing?.monthlyFee ?? 500,
      smsCreditsPerMonth: config.smsCreditsPerMonth ?? existing?.smsCreditsPerMonth,
      updatedAt: now,
      updatedBy,
    };

    await setDoc(
      doc(db, 'platformConfig', PLATFORM_SMS_CONFIG_DOC_ID),
      platformConfig
    );
  } catch (error) {
    console.error('Error updating platform SMS config:', error);
    throw error;
  }
};

// Check if SMS service is enabled at platform level
export const isSMSEnabled = async (): Promise<boolean> => {
  const config = await getPlatformSMSConfig();
  return config?.enabled ?? false;
};

