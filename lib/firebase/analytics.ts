'use client';

import { useEffect } from 'react';
import { getAnalyticsInstance } from './config';
import { Analytics, logEvent } from 'firebase/analytics';

let analytics: Analytics | null = null;

// Initialize analytics on client side
export const initAnalytics = async () => {
  if (typeof window === 'undefined') return;
  
  if (!analytics) {
    analytics = await getAnalyticsInstance();
  }
  return analytics;
};

// Log custom events
export const logAnalyticsEvent = async (
  eventName: string,
  eventParams?: Record<string, any>
) => {
  if (typeof window === 'undefined') return;
  
  if (!analytics) {
    analytics = await getAnalyticsInstance();
  }
  
  if (analytics) {
    logEvent(analytics, eventName, eventParams);
  }
};

// React hook for analytics initialization
export const useAnalytics = () => {
  useEffect(() => {
    initAnalytics();
  }, []);
};

// Common event helpers
export const analyticsEvents = {
  login: () => logAnalyticsEvent('login'),
  logout: () => logAnalyticsEvent('logout'),
  saleCompleted: (amount: number) => 
    logAnalyticsEvent('sale_completed', { value: amount, currency: 'KES' }),
  transferCreated: (branchId: string) => 
    logAnalyticsEvent('transfer_created', { branch_id: branchId }),
  productAdded: (productId: string) => 
    logAnalyticsEvent('product_added', { product_id: productId }),
};

