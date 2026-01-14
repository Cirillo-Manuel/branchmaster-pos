// Custom subscription pricing configuration
// Base prices for Self Build Up subscriptions

export interface CustomSubscriptionPricing {
  // Base monthly price per user
  pricePerUser: number;
  // Base monthly price per branch
  pricePerBranch: number;
  // Feature prices (monthly)
  featurePrices: {
    advancedReports: number;
    apiAccess: number;
    etimsIntegration: number;
    multiLocation: number;
    smsNotifications: number;
  };
  // Duration discounts (percentage off)
  durationDiscounts: {
    monthly: number; // 0% - no discount
    quarterly: number; // 3 months
    semiAnnual: number; // 6 months
    annual: number; // 12 months
  };
  // Minimum values
  minimums: {
    users: number;
    branches: number;
    monthlyPrice: number;
  };
}

// Default pricing configuration (can be updated by platform owner)
export const DEFAULT_CUSTOM_PRICING: CustomSubscriptionPricing = {
  pricePerUser: 500, // KES per user per month
  pricePerBranch: 1000, // KES per branch per month
  featurePrices: {
    advancedReports: 1000, // KES per month
    apiAccess: 2000, // KES per month
    etimsIntegration: 500, // KES per month
    multiLocation: 1500, // KES per month
    smsNotifications: 800, // KES per month
  },
  durationDiscounts: {
    monthly: 0, // No discount
    quarterly: 5, // 5% off for 3 months
    semiAnnual: 10, // 10% off for 6 months
    annual: 20, // 20% off for 12 months
  },
  minimums: {
    users: 1,
    branches: 1,
    monthlyPrice: 2000, // Minimum KES 2000 per month
  },
};

export type SubscriptionDuration = 'monthly' | 'quarterly' | 'semiAnnual' | 'annual';

export interface CustomSubscriptionConfig {
  maxUsers: number;
  maxBranches: number;
  features: {
    advancedReports: boolean;
    apiAccess: boolean;
    etimsIntegration: boolean;
    multiLocation: boolean;
    smsNotifications: boolean;
  };
  duration: SubscriptionDuration;
}

// Calculate custom subscription price
export const calculateCustomSubscriptionPrice = (
  config: CustomSubscriptionConfig,
  pricing: CustomSubscriptionPricing = DEFAULT_CUSTOM_PRICING
): {
  monthlyPrice: number;
  totalPrice: number;
  durationMonths: number;
  discount: number;
  discountAmount: number;
  finalPrice: number;
} => {
  // Calculate base price
  const userCost = config.maxUsers * pricing.pricePerUser;
  const branchCost = config.maxBranches === -1 
    ? pricing.pricePerBranch * 10 // Charge for 10 branches if unlimited
    : config.maxBranches * pricing.pricePerBranch;
  
  // Calculate feature costs
  const featureCost = 
    (config.features.advancedReports ? pricing.featurePrices.advancedReports : 0) +
    (config.features.apiAccess ? pricing.featurePrices.apiAccess : 0) +
    (config.features.etimsIntegration ? pricing.featurePrices.etimsIntegration : 0) +
    (config.features.multiLocation ? pricing.featurePrices.multiLocation : 0) +
    (config.features.smsNotifications ? pricing.featurePrices.smsNotifications : 0);
  
  // Monthly price before discount
  let monthlyPrice = userCost + branchCost + featureCost;
  
  // Apply minimum price
  monthlyPrice = Math.max(monthlyPrice, pricing.minimums.monthlyPrice);
  
  // Calculate duration
  const durationMonths: Record<SubscriptionDuration, number> = {
    monthly: 1,
    quarterly: 3,
    semiAnnual: 6,
    annual: 12,
  };
  
  const months = durationMonths[config.duration];
  const discount = pricing.durationDiscounts[config.duration];
  
  // Calculate total price for the duration
  const totalPrice = monthlyPrice * months;
  const discountAmount = (totalPrice * discount) / 100;
  const finalPrice = totalPrice - discountAmount;
  
  return {
    monthlyPrice,
    totalPrice,
    durationMonths: months,
    discount,
    discountAmount,
    finalPrice,
  };
};

// Get duration label
export const getDurationLabel = (duration: SubscriptionDuration): string => {
  const labels: Record<SubscriptionDuration, string> = {
    monthly: 'Monthly',
    quarterly: 'Quarterly (3 months)',
    semiAnnual: 'Semi-Annual (6 months)',
    annual: 'Annual (12 months)',
  };
  return labels[duration];
};

// Get duration description with discount
export const getDurationDescription = (
  duration: SubscriptionDuration,
  pricing: CustomSubscriptionPricing = DEFAULT_CUSTOM_PRICING
): string => {
  const discount = pricing.durationDiscounts[duration];
  if (discount === 0) {
    return getDurationLabel(duration);
  }
  return `${getDurationLabel(duration)} - Save ${discount}%`;
};

