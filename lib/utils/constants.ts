// Application constants

export const KENYA_VAT_RATE = 0.16; // 16%
export const ZERO_RATED_VAT = 0;
export const EXEMPT_VAT = 0;

export const CURRENCY = 'KES';
export const CURRENCY_SYMBOL = 'KSh';

export const DATE_FORMAT = 'dd/MM/yyyy';
export const DATETIME_FORMAT = 'dd/MM/yyyy HH:mm';

// Subscription plans
export const SUBSCRIPTION_PLANS = {
  FREE: {
    name: 'Free',
    price: 0,
    maxBranches: 1,
    maxUsers: 1,
    smsCredits: 0, // No SMS included
    features: {
      advancedReports: false,
      apiAccess: false,
      etimsIntegration: false,
      multiLocation: false,
      smsNotifications: false,
    },
  },
  BASIC: {
    name: 'Basic',
    price: 2499, // KSH per month
    maxBranches: 1,
    maxUsers: 3,
    smsCredits: 500, // 500 SMS per month included
    features: {
      advancedReports: false,
      apiAccess: false,
      etimsIntegration: true,
      multiLocation: false,
      smsNotifications: true,
    },
  },
  PROFESSIONAL: {
    name: 'Professional',
    price: 5999, // KSH per month
    maxBranches: 5,
    maxUsers: 10,
    smsCredits: 2000, // 2000 SMS per month included
    features: {
      advancedReports: true,
      apiAccess: false,
      etimsIntegration: true,
      multiLocation: true,
      smsNotifications: true,
    },
  },
  ENTERPRISE: {
    name: 'Enterprise',
    price: 12999, // KSH per month
    maxBranches: -1, // Unlimited
    maxUsers: -1, // Unlimited
    smsCredits: 10000, // 10000 SMS per month included
    features: {
      advancedReports: true,
      apiAccess: true,
      etimsIntegration: true,
      multiLocation: true,
      smsNotifications: true,
    },
  },
};

// Payment methods configuration
export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash', icon: '💵' },
  { value: 'mpesa', label: 'M-Pesa', icon: '📱' },
  { value: 'lipana', label: 'M-Pesa Send Money (Lipana)', icon: '📲' },
  { value: 'card', label: 'Card', icon: '💳' },
  { value: 'bank_transfer', label: 'Bank Transfer', icon: '🏦' },
];

// Tax types
export const TAX_TYPES = {
  VAT_16: { value: 'vat_16', label: 'VAT 16%', rate: 0.16 },
  ZERO_RATED: { value: 'zero_rated', label: 'Zero Rated', rate: 0 },
  EXEMPT: { value: 'exempt', label: 'Exempt', rate: 0 },
};

// Stock movement types
export const STOCK_MOVEMENT_TYPES = [
  'purchase',
  'sale',
  'transfer_in',
  'transfer_out',
  'adjustment',
  'return',
  'damage',
  'expiry',
] as const;

// Transaction statuses
export const TRANSACTION_STATUSES = [
  'pending',
  'completed',
  'voided',
  'refunded',
  'partially_refunded',
] as const;

// Receipt printer settings
export const RECEIPT_PRINTER_CONFIG = {
  width: 80, // characters per line
  fontSize: {
    small: 1,
    normal: 2,
    large: 3,
  },
  encoding: 'CP865', // ESC/POS encoding
};

// Pagination
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

// Cache TTL (in milliseconds)
export const CACHE_TTL = {
  PRODUCTS: 5 * 60 * 1000, // 5 minutes
  INVENTORY: 2 * 60 * 1000, // 2 minutes
  REPORTS: 15 * 60 * 1000, // 15 minutes
  DASHBOARD: 1 * 60 * 1000, // 1 minute
};

