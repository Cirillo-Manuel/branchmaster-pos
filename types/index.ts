// src/types/index.ts
import { Timestamp } from 'firebase/firestore';

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  COMPANY_ADMIN = 'company_admin',
  BRANCH_MANAGER = 'branch_manager',
  CASHIER = 'cashier',
  STOCK_CLERK = 'stock_clerk',
  ACCOUNTANT = 'accountant',
}

export enum SubscriptionPlan {
  FREE = 'free',
  BASIC = 'basic',
  PROFESSIONAL = 'professional',
  ENTERPRISE = 'enterprise',
  CUSTOM = 'custom', // Self Build Up - user selects features, users, duration
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  TRIALING = 'trialing',
  PAST_DUE = 'past_due',
  CANCELED = 'canceled',
  UNPAID = 'unpaid',
}

export enum PaymentMethod {
  CASH = 'cash',
  MPESA = 'mpesa',
  LIPANA = 'lipana', // M-Pesa Send Money via Lipana API
  CARD = 'card',
  BANK_TRANSFER = 'bank_transfer',
  MIXED = 'mixed',
}

export enum TaxType {
  VAT_16 = 'vat_16',
  ZERO_RATED = 'zero_rated',
  EXEMPT = 'exempt',
}

export enum PricingType {
  TAX_INCLUSIVE = 'tax_inclusive',
  TAX_EXCLUSIVE = 'tax_exclusive',
}

export enum StockMovementType {
  PURCHASE = 'purchase',
  SALE = 'sale',
  TRANSFER_IN = 'transfer_in',
  TRANSFER_OUT = 'transfer_out',
  ADJUSTMENT = 'adjustment',
  RETURN = 'return',
  DAMAGE = 'damage',
  EXPIRY = 'expiry',
}

export enum TransactionStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  VOIDED = 'voided',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
}

// ==================== INTERFACES ====================

export interface Company {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  taxId: string; // KRA PIN
  logoUrl?: string;
  subscription: Subscription;
  settings: CompanySettings;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  createdBy: string; // User ID
}

export interface Subscription {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  currentPeriodStart: Timestamp;
  currentPeriodEnd: Timestamp;
  cancelAtPeriodEnd: boolean;
  features: SubscriptionFeatures;
  billing: BillingInfo;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
}

export interface SubscriptionFeatures {
  maxBranches: number;
  maxUsers: number;
  advancedReports: boolean;
  apiAccess: boolean;
  etimsIntegration: boolean;
  multiLocation: boolean;
  smsNotifications: boolean; // SMS notifications via UMSComms
  smsCredits: number; // Monthly SMS credits included in plan
}

export interface BillingInfo {
  mrr: number; // Monthly Recurring Revenue in KSH
  currency: string; // 'KES'
  paymentMethod: 'mpesa' | 'lipana' | 'card' | 'bank_transfer' | 'cash';
  nextBillingDate: Timestamp;
  lastPaymentDate?: Timestamp;
  lastPaymentAmount?: number;
  // SMS Usage Tracking
  smsUsage?: {
    includedCredits: number; // SMS credits included in subscription plan
    purchasedCredits: number; // Additional SMS credits purchased
    totalCredits: number; // Total available credits (included + purchased)
    smsUsed?: number; // Total SMS sent (all time)
    smsUsedThisMonth?: number; // SMS sent this month (resets monthly)
    lastResetDate?: Timestamp; // Date when usage was last reset
  };
}

export interface BillingHistory {
  id: string;
  companyId: string;
  invoiceNumber: string;
  amount: number;
  currency: string;
  plan: SubscriptionPlan;
  periodStart: Timestamp;
  periodEnd: Timestamp;
  paymentMethod: 'mpesa' | 'lipana' | 'card' | 'bank_transfer' | 'cash';
  paymentStatus: 'pending' | 'completed' | 'failed' | 'refunded';
  paymentDate?: Timestamp;
  transactionId?: string; // M-Pesa transaction ID or card transaction ID
  createdAt: Timestamp;
  notes?: string;
}

export interface CompanySettings {
  currency: string;
  timezone: string;
  dateFormat: string;
  fiscalYearStart: string;
  defaultTaxRate: number;
  pricingType: PricingType;
  lowStockThreshold: number;
  enableLoyalty: boolean;
  enableCredit: boolean;
  creditLimit: number;
  mainBranchName?: string; // Main branch name (stored during signup, used to create branch after login)
  // POS Settings
  posQuickAddItems: boolean; // Allow adding items on the go in POS interface
  // eTIMS Company-level settings
  etimsEnabled: boolean; // Master switch for eTIMS
  etimsApiBaseUrl?: string; // eTIMS API base URL (if different from default)
  // M-Pesa Daraja API Configuration
  daraja?: DarajaConfiguration;
  // KCB Buni API Configuration
  buni?: BuniConfiguration;
  // Lipana M-Pesa Send Money API Configuration
  lipana?: LipanaConfiguration;
  // SMS Notifications Configuration (UMSComms)
  sms?: SMSConfiguration;
  // Automation Configuration
  automation?: AutomationConfig;
}

export interface AutomationConfig {
  enabled: boolean; // Master switch for all automations
  balanceReminders: {
    enabled: boolean;
    frequency: 'daily' | 'weekly' | 'monthly'; // How often to send reminders
    minBalance: number; // Minimum balance to trigger reminder (KES)
    maxDaysSinceLastReminder: number; // Don't send if reminder sent within X days
    messageTemplate?: string; // Custom message template
    sendTime: string; // Time of day to send (HH:mm format, e.g., "09:00")
  };
  preDeliveryOrderRequests: {
    enabled: boolean;
    daysBeforeDelivery: number; // How many days before delivery to send request
    sendTime: string; // Time of day to send (HH:mm format)
    messageTemplate?: string; // Custom message template
    onlyRemoteCustomers: boolean; // Only send to customers marked as remote
  };
  lowStockAlerts: {
    enabled: boolean;
    checkFrequency: 'daily' | 'weekly';
    sendTime: string;
  };
  lastRunAt?: Timestamp;
  nextRunAt?: Timestamp;
}

// Platform-level SMS Configuration (configured by platform owner)
export interface PlatformSMSConfiguration {
  enabled: boolean; // Master switch for SMS service
  apiKey: string; // UMSComms API Key (encrypted)
  appId: string; // UMSComms App ID
  senderId?: string; // Default Sender ID for sending SMS (default: UMS_SMS or UMS_TX)
  apiUrl?: string; // Optional custom API URL (default: https://comms.umeskiasoftwares.com)
  monthlyFee: number; // Monthly fee per company in KSH
  smsCreditsPerMonth?: number; // Number of SMS credits included per month
  updatedAt: Timestamp;
  updatedBy: string; // User ID of platform owner who configured
}

// Company-level SMS Configuration (configured by company admin)
export interface SMSConfiguration {
  enabled: boolean; // Master switch for SMS (requires subscription)
  subscribed: boolean; // Whether company has active SMS subscription
  // UMSComm API Credentials (optional - can use platform defaults if not provided)
  apiKey?: string; // UMSComms API Key (encrypted)
  appId?: string; // UMSComms App ID
  senderId?: string; // Sender ID for SMS (default: UMS_SMS)
  apiUrl?: string; // UMSComms API endpoint URL (default: https://comms.umeskiasoftwares.com)
  // Which events trigger SMS
  events: {
    saleCompleted: boolean; // Send SMS when sale is completed
    paymentReceived: boolean; // Send SMS when payment is received
    invoiceGenerated: boolean; // Send SMS when invoice is generated
    lowStockAlert: boolean; // Send SMS for low stock alerts
    orderPlaced: boolean; // Send SMS when order is placed
    deliveryCompleted: boolean; // Send SMS when delivery is completed
  };
  // Message templates
  templates?: {
    saleCompleted?: string; // Custom template for sale completion
    paymentReceived?: string; // Custom template for payment
    invoiceGenerated?: string; // Custom template for invoice
  };
  lastSyncAt?: Timestamp;
  syncStatus?: 'active' | 'error' | 'disabled';
  errorMessage?: string;
}

export interface AutomationConfig {
  enabled: boolean; // Master switch for all automations
  balanceReminders: {
    enabled: boolean;
    frequency: 'daily' | 'weekly' | 'monthly'; // How often to send reminders
    minBalance: number; // Minimum balance to trigger reminder (KES)
    maxDaysSinceLastReminder: number; // Don't send if reminder sent within X days
    messageTemplate?: string; // Custom message template
    sendTime: string; // Time of day to send (HH:mm format, e.g., "09:00")
  };
  preDeliveryOrderRequests: {
    enabled: boolean;
    daysBeforeDelivery: number; // How many days before delivery to send request
    sendTime: string; // Time of day to send (HH:mm format)
    messageTemplate?: string; // Custom message template
    onlyRemoteCustomers: boolean; // Only send to customers marked as remote
  };
  lowStockAlerts: {
    enabled: boolean;
    checkFrequency: 'daily' | 'weekly';
    sendTime: string;
  };
  lastRunAt?: Timestamp;
  nextRunAt?: Timestamp;
}

export interface PromotionalSMS {
  id: string;
  companyId: string;
  companyName: string; // Company name for display
  branchId?: string; // Branch ID if created from a specific branch
  branchName?: string; // Branch name for display
  title: string;
  message: string;
  type: 'product' | 'offer' | 'announcement' | 'holiday' | 'custom';
  status: 'draft' | 'scheduled' | 'sending' | 'completed' | 'cancelled';
  recipientType: 'all' | 'selected' | 'segment';
  recipientIds?: string[]; // Customer IDs if selected
  segment?: {
    minPurchases?: number;
    lastPurchaseDays?: number;
    tags?: string[];
  };
  scheduledAt?: Timestamp;
  sentAt?: Timestamp;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  createdAt: Timestamp;
  createdBy: string; // User ID
  updatedAt: Timestamp;
}

export interface DarajaConfiguration {
  consumerKey: string; // Encrypted
  consumerSecret: string; // Encrypted
  shortCode: string; // Business short code
  passKey: string; // Encrypted - STK push passkey
  environment: 'sandbox' | 'production';
  isActive: boolean;
  callbackUrl?: string; // STK Push payment callback URL
  accountReference?: string; // Account reference prefix
  transactionDesc?: string; // Transaction description
  // C2B (Customer to Business) Configuration
  c2bValidationUrl?: string; // C2B validation callback URL (optional)
  c2bConfirmationUrl?: string; // C2B confirmation callback URL (required for C2B)
  c2bRegistered?: boolean; // Whether C2B URLs are registered with Safaricom
  lastSyncAt?: Timestamp;
  syncStatus?: 'active' | 'error' | 'disabled';
  errorMessage?: string;
}

export interface BuniBranchConfig {
  branchId: string;
  consumerKey: string; // Encrypted
  consumerSecret: string; // Encrypted
  shortCode: string; // Business short code
  passKey: string; // Encrypted - STK push passkey
  environment: 'sandbox' | 'production';
  isActive: boolean;
  callbackUrl?: string; // STK Push payment callback URL
  accountReference?: string; // Account reference prefix
  transactionDesc?: string; // Transaction description
  lastSyncAt?: Timestamp;
  syncStatus?: 'active' | 'error' | 'disabled';
  errorMessage?: string;
}

export interface BuniConfiguration {
  // Company-wide default configuration
  consumerKey: string; // Encrypted
  consumerSecret: string; // Encrypted
  shortCode: string; // Business short code
  passKey: string; // Encrypted - STK push passkey
  environment: 'sandbox' | 'production';
  isActive: boolean;
  callbackUrl?: string; // STK Push payment callback URL
  accountReference?: string; // Account reference prefix
  transactionDesc?: string; // Transaction description
  // Legacy: branchId for single branch-specific config (deprecated, use branchConfigs instead)
  branchId?: string;
  // New: Array of branch-specific configurations
  branchConfigs?: BuniBranchConfig[];
  lastSyncAt?: Timestamp;
  syncStatus?: 'active' | 'error' | 'disabled';
  errorMessage?: string;
}

export interface LipanaConfiguration {
  // API Key (Secret key for server-side, encrypted)
  apiKey: string; // Encrypted - lip_sk_live_... or lip_sk_test_...
  environment: 'sandbox' | 'production';
  isActive: boolean;
  webhookSecret?: string; // Encrypted - for webhook signature verification
  webhookUrl?: string; // Webhook callback URL
  lastSyncAt?: Timestamp;
  syncStatus?: 'active' | 'error' | 'disabled';
  errorMessage?: string;
}

export interface Branch {
  id: string;
  companyId: string;
  name: string;
  code: string; // Unique code per company
  address: string;
  city: string;
  phone: string;
  email?: string;
  managerId?: string;
  isActive: boolean;
  settings: BranchSettings;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BranchSettings {
  taxId?: string; // Branch-specific tax ID
  enableReceiptPrinting: boolean;
  receiptPrinterName?: string;
  receiptTemplate?: string; // Custom receipt template
  receiptFooter?: string; // Footer text for receipts
  receiptHeader?: string; // Header text for receipts
  enableSMSNotifications: boolean;
  enableEmailReceipts: boolean;
  defaultPaymentMethod: PaymentMethod;
  // Paybill configuration
  paybillNumber?: string;
  paybillAccountNumber?: string;
  paybillAccountName?: string;
  enablePaybill: boolean;
  // New fields for branch configuration
  paybillDetails?: {
    paybillNumber: string;
    accountNumberPrefix?: string;
    accountName?: string;
  };
  // Stock management
  allowNegativeStock: boolean; // Allow sales when stock is negative or zero
  receiptPrintingDetails?: {
    headerText?: string;
    footerText?: string;
    printLogo: boolean;
    printMode?: 'standard' | 'thermal'; // Print mode: standard (A4) or thermal (80mm)
    pdfTemplate?: 'thermal' | 'standard' | 'modern' | 'minimal' | 'classic'; // PDF template selection
  };
  // eTIMS Configuration
  etims?: ETIMSConfiguration;
}

export interface ETIMSConfiguration {
  deviceId: string; // eTIMS Device ID
  controlUnitId: string; // VSCU ID / Control Unit ID
  apiKey: string; // Encrypted eTIMS API key
  apiSecret: string; // Encrypted eTIMS API secret
  environment: 'sandbox' | 'production'; // eTIMS environment
  isActive: boolean; // Whether eTIMS is enabled for this branch
  lastSyncAt?: Timestamp; // Last successful sync timestamp
  syncStatus?: 'active' | 'error' | 'disabled';
  errorMessage?: string; // Last error message if sync failed
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  phone?: string;
  whatsappDeviceId?: string; // UMSComms WhatsApp device ID for sending messages
  companyId: string;
  branchId?: string; // null for company admin
  role: UserRole;
  isActive: boolean;
  lastLogin?: Timestamp;
  permissions: Permission[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Permission {
  resource: string;
  actions: string[];
}

export interface ProductUnit {
  unit: string; // 'kg', 'packet', 'piece', etc.
  barcode?: string; // Unique barcode for this unit
  conversionFactor: number; // How many of this unit = 1 stock unit (e.g., 50 for 1 bag = 50 kg)
  sellingPrice: number; // Price per this unit
  wholesalePrice?: number; // Wholesale price per this unit
  minSellingPrice?: number; // Minimum selling price per this unit
  isDefault?: boolean; // Default selling unit
}

export interface Product {
  id: string;
  companyId: string;
  name: string;
  sku: string; // Unique per company
  barcode?: string; // Primary barcode (for stock unit)
  description?: string;
  category: string;
  brand?: string;
  unit: string; // Stock unit: 'bag', 'carton', 'box', etc. (what you purchase in bulk)
  // Legacy fields for backward compatibility
  baseUnit?: string; // Deprecated - use sellingUnits instead
  conversionFactor?: number; // Deprecated - use sellingUnits instead
  // New conversion system
  sellingUnits?: ProductUnit[]; // Multiple selling units with their own conversion factors
  stockUnitBarcode?: string; // Barcode for stock unit (e.g., full bag)
  taxType: TaxType;
  pricingType: PricingType;
  costPrice: number; // Cost per stock unit (e.g., cost per bag)
  sellingPrice: number; // Default selling price (for backward compatibility)
  wholesalePrice?: number; // Default wholesale price (for backward compatibility)
  minSellingPrice?: number; // Default minimum selling price (for backward compatibility)
  trackBatch: boolean;
  trackSerial: boolean;
  isActive: boolean;
  images?: string[];
  specifications?: Record<string, any>;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProductBranchOverride {
  id: string;
  companyId: string;
  branchId: string;
  productId: string;
  sellingPrice?: number;
  wholesalePrice?: number;
  isActive: boolean;
}

export interface SupplierProductPrice {
  id: string;
  companyId: string;
  supplierId: string;
  productId: string;
  costPrice: number;
  lastPurchasePrice?: number;
  lastPurchaseDate?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PriceReview {
  id: string;
  companyId: string;
  productId: string;
  supplierId: string;
  purchaseBillId: string;
  previousCostPrice: number;
  newCostPrice: number;
  currentSellingPrice: number;
  currentWholesalePrice?: number;
  suggestedSellingPrice?: number;
  suggestedWholesalePrice?: number;
  status: 'pending' | 'approved' | 'rejected' | 'maintained';
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Inventory {
  id: string;
  companyId: string;
  branchId: string;
  productId: string;
  quantity: number; // Quantity in stock unit
  quantityInSellingUnit?: number; // Calculated quantity in default selling unit (for display)
  reservedQuantity: number; // For pending orders (in stock unit)
  reorderLevel: number; // In stock unit
  reorderQuantity: number; // In stock unit
  lastCostPrice?: number; // Cost per stock unit
  lastUpdated: Timestamp;
}

export interface Batch {
  id: string;
  companyId: string;
  branchId: string;
  productId: string;
  batchNumber: string;
  quantity: number;
  costPrice: number;
  expiryDate?: Timestamp;
  manufactureDate?: Timestamp;
  supplierId?: string;
  purchaseDate: Timestamp;
  isExpired: boolean;
}

export interface SerialNumber {
  id: string;
  companyId: string;
  branchId: string;
  productId: string;
  serialNumber: string;
  costPrice: number;
  sellingPrice?: number;
  purchaseDate: Timestamp;
  saleDate?: Timestamp;
  saleTransactionId?: string;
  warrantyExpiry?: Timestamp;
  status: 'available' | 'sold' | 'returned' | 'damaged';
}

export interface StockMovement {
  id: string;
  companyId: string;
  branchId: string;
  productId: string;
  type: StockMovementType;
  quantity: number;
  unitCost?: number;
  totalCost?: number;
  batchId?: string;
  serialNumbers?: string[];
  reference: string; // Transaction ID, Transfer ID, etc.
  notes?: string;
  userId: string;
  timestamp: Timestamp;
}

export interface Stocktake {
  id: string;
  companyId: string;
  branchId: string;
  stocktakeNumber: string;
  status: 'in_progress' | 'pending_approval' | 'completed' | 'rejected';
  initiatedBy: string; // User ID who started the stocktake
  approvedBy?: string; // User ID who approved/rejected
  startDate: Timestamp; // When stocktake was initiated
  completedAt?: Timestamp; // When stocktake was completed
  itemCount: number; // Total number of unique items being counted
  categories?: string[]; // If partial stocktake, specific categories counted
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StocktakeItem {
  id: string;
  stocktakeId: string;
  productId: string; // Empty string for pending items
  productName: string; // Product name for quick reference
  expectedQuantity: number; // System's stock count at start of session (0 for pending items)
  countedQuantity: number; // Physical count entered by user
  variance: number; // Automatically calculated: countedQuantity - expectedQuantity
  notes?: string;
  // Pending item fields (only for items not yet in system)
  isPending?: boolean; // True if this item doesn't exist in system yet
  pendingProductData?: {
    name: string;
    sku?: string;
    barcode?: string;
    category?: string;
    unit?: string;
    costPrice?: number;
    sellingPrice?: number;
    wholesalePrice?: number;
    minSellingPrice?: number;
    description?: string;
    brand?: string;
    taxType?: TaxType;
    pricingType?: PricingType;
  };
  pendingStatus?: 'pending' | 'approved' | 'rejected'; // Status of pending item
  addedBy?: string; // User ID who added the pending item
  approvedBy?: string; // User ID who approved/rejected the pending item
}

export interface StockAdjustmentLog {
  id: string;
  companyId: string;
  branchId: string;
  productId: string;
  quantityChange: number; // Change in quantity (can be positive or negative)
  reason: string; // e.g., "Stocktake [ID]"
  approvedBy: string; // User ID who approved the adjustment
  stocktakeId?: string; // Reference to stocktake if applicable
  createdAt: Timestamp;
}

export interface Customer {
  id: string;
  companyId: string;
  branchId?: string; // null for company-wide customers
  name: string;
  phone: string;
  email?: string;
  address?: string;
  taxId?: string;
  creditLimit?: number;
  currentBalance: number;
  loyaltyPoints: number;
  tags?: string[];
  notes?: string;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SaleTransaction {
  id: string;
  companyId: string;
  branchId: string;
  transactionNumber: string; // Sequential per branch
  customerId?: string;
  items: SaleItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentDetails: PaymentDetails;
  status: TransactionStatus;
  invoiceType: 'sale' | 'credit' | 'refund' | 'credit_note'; // Invoice type for eTIMS
  // eTIMS Fiscal Data
  receiptNumber?: string; // eTIMS receipt number
  cuInvoiceNumber?: string; // Control Unit Invoice Number from eTIMS
  fiscalSignature?: string; // Fiscal signature from eTIMS
  qrCode?: string; // QR code data from eTIMS
  etimsSynced: boolean;
  etimsSyncAttempts: number;
  etimsSubmittedAt?: Timestamp; // When submitted to eTIMS
  etimsSubmittedBy?: string; // User ID who triggered submission
  fiscalizedAt?: Timestamp; // When fiscalized (received fiscal data)
  isFiscalized: boolean; // Whether transaction is locked (fiscalized)
  profitLocked: boolean; // Whether profit is locked (cannot be changed after locking)
  // Note: If any item has oos flag, profitLocked is false until purchase updates cost price
  totalProfit?: number; // Total profit for transaction (sum of item profits)
  // Will be recalculated when OOS items get cost price from purchase
  profitLockedAt?: Timestamp; // When profit was locked
  profitLockedBy?: string; // User ID who locked the profit
  hasOOSItems?: boolean; // True if transaction has items with oos flag (cost price pending)
  cashierId: string;
  notes?: string;
  // Refund tracking
  refundedAmount?: number;
  refundedBy?: string;
  refundedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SaleItem {
  productId: string;
  productName: string;
  sku?: string; // Item code/SKU for eTIMS compliance
  quantity: number; // Quantity in the selected selling unit
  unit?: string; // Selling unit used (e.g., 'kg', 'packet') - if not provided, uses product's default unit
  conversionFactor?: number; // Conversion factor used: quantity in stock unit = quantity / conversionFactor
  quantityInStockUnit?: number; // Calculated quantity in stock unit for inventory deduction
  unitPrice: number; // Price per selling unit
  costPrice?: number; // Cost price at time of sale - optional for cart items (per stock unit)
  // If oos is true, costPrice will be updated when purchase is entered
  oos?: boolean; // Out of Stock flag - true when sale was made with 0 or negative inventory
  // When oos is true, costPrice is temporary and will be updated when purchase is entered
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  profit?: number; // Profit per item: (unitPrice - costPrice) * quantity - discountAmount - optional for cart items
  // Profit will be recalculated when purchase is entered if oos flag is true
  batchId?: string;
  serialNumbers?: string[];
}

export interface PaymentDetails {
  cashAmount?: number;
  mpesaAmount?: number;
  mpesaTransactionCode?: string;
  mpesaCheckoutRequestID?: string; // STK Push checkout request ID
  mpesaMerchantRequestID?: string; // STK Push merchant request ID
  mpesaReceiptNumber?: string; // M-Pesa receipt number from callback
  mpesaTransactionDate?: string; // Transaction date from callback
  mpesaPhoneNumber?: string; // Customer phone number
  mpesaStatus?: 'pending' | 'completed' | 'failed'; // Payment status
  mpesaError?: string; // Error message if payment failed
  buniCheckoutRequestID?: string; // KCB Buni STK Push checkout request ID
  buniMerchantRequestID?: string; // KCB Buni STK Push merchant request ID
  buniReceiptNumber?: string; // Buni receipt number from callback
  buniTransactionDate?: string; // Transaction date from callback
  buniPhoneNumber?: string; // Customer phone number
  buniStatus?: 'pending' | 'completed' | 'failed'; // Payment status
  buniError?: string; // Error message if payment failed
  buniAmount?: number;
  lipanaTransactionId?: string; // Lipana transaction ID
  lipanaCheckoutRequestID?: string; // Lipana STK Push checkout request ID
  lipanaReceiptNumber?: string; // Lipana receipt number from callback
  lipanaTransactionDate?: string; // Transaction date from callback
  lipanaPhoneNumber?: string; // Customer phone number
  lipanaStatus?: 'pending' | 'completed' | 'failed'; // Payment status
  lipanaError?: string; // Error message if payment failed
  lipanaAmount?: number;
  cardAmount?: number;
  cardLast4?: string;
  bankTransferAmount?: number;
  bankReference?: string;
  change?: number;
}

export interface Supplier {
  id: string;
  companyId: string;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  address?: string;
  taxId?: string;
  paymentTerms: number; // Days
  creditLimit?: number;
  currentBalance: number;
  isActive: boolean;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Category {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PurchaseOrder {
  id: string;
  companyId: string;
  branchId: string;
  orderNumber: string;
  supplierId: string;
  items: PurchaseOrderItem[];
  subtotal: number;
  taxAmount: number;
  total: number;
  status: 'draft' | 'pending' | 'received' | 'cancelled';
  expectedDate?: Timestamp;
  receivedDate?: Timestamp;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

export interface PurchaseBill {
  id: string;
  companyId: string;
  branchId: string;
  billNumber: string;
  supplierId: string;
  items: PurchaseBillItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentDetails: PaymentDetails;
  status: 'pending' | 'paid' | 'partial';
  billDate: Timestamp;
  dueDate?: Timestamp;
  notes?: string;
  // eTIMS Tracking fields (for supplier's fiscalized bills)
  // Note: Purchase bills are typically fiscalized by the supplier
  // These fields track if the supplier's invoice was fiscalized
  supplierFiscalized?: boolean; // Whether supplier's invoice is fiscalized
  supplierCuInvoiceNumber?: string; // Supplier's CU invoice number (if provided)
  supplierFiscalSignature?: string; // Supplier's fiscal signature (if provided)
  supplierQrCode?: string; // Supplier's QR code (if provided)
  refundedAmount?: number; // Total amount returned (for partial returns tracking)
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PurchaseBillItem {
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  batchId?: string;
  serialNumbers?: string[];
}

export interface PurchaseReturn {
  id: string;
  companyId: string;
  branchId: string;
  returnNumber: string;
  originalBillId: string;
  originalBillNumber: string;
  supplierId: string;
  items: PurchaseReturnItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  reason: string;
  status: 'pending' | 'completed' | 'cancelled';
  // eTIMS Compliance fields (for credit notes to suppliers)
  // Note: Purchase bills may be fiscalized by suppliers, so returns need credit notes
  creditNoteTransactionId?: string; // Reference to credit note transaction created for eTIMS
  etimsSynced: boolean;
  etimsSyncAttempts: number;
  isFiscalized: boolean; // Whether credit note is fiscalized
  cuInvoiceNumber?: string; // Control Unit Invoice Number for credit note
  fiscalSignature?: string; // Fiscal signature for credit note
  qrCode?: string; // QR code for credit note
  etimsSubmittedAt?: Timestamp;
  etimsSubmittedBy?: string;
  fiscalizedAt?: Timestamp;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PurchaseReturnItem {
  productId: string;
  productName: string;
  originalItemIndex: number;
  quantity: number;
  originalQuantity: number;
  unitCost: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  batchId?: string;
  serialNumbers?: string[];
}

export interface SalesOrder {
  id: string;
  companyId: string;
  branchId: string;
  orderNumber: string;
  customerId?: string;
  items: SalesOrderItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  paymentStatus: 'pending' | 'partial' | 'paid';
  paidAmount?: number; // Amount paid (for partial/paid orders)
  deliveryDate?: Timestamp;
  status: 'draft' | 'confirmed' | 'delivered' | 'cancelled';
  notes?: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SalesOrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
}

export interface SalesQuotation {
  id: string;
  companyId: string;
  branchId: string;
  quotationNumber: string;
  customerId?: string;
  items: SalesQuotationItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  validUntil?: Timestamp;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired' | 'converted';
  convertedTo?: 'bill' | 'order';
  convertedDocumentId?: string;
  notes?: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SalesQuotationItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
}

export interface SalesReturn {
  id: string;
  companyId: string;
  branchId: string;
  returnNumber: string;
  originalTransactionId: string;
  originalTransactionNumber: string;
  customerId?: string;
  items: SalesReturnItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  refundMethod: PaymentMethod;
  refundDetails: PaymentDetails;
  reason: string;
  status: 'pending' | 'completed' | 'cancelled';
  // eTIMS Compliance fields (for credit notes)
  creditNoteTransactionId?: string; // Reference to credit note transaction created for eTIMS
  etimsSynced: boolean;
  etimsSyncAttempts: number;
  isFiscalized: boolean; // Whether credit note is fiscalized
  cuInvoiceNumber?: string; // Control Unit Invoice Number for credit note
  fiscalSignature?: string; // Fiscal signature for credit note
  qrCode?: string; // QR code for credit note
  etimsSubmittedAt?: Timestamp;
  etimsSubmittedBy?: string;
  fiscalizedAt?: Timestamp;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface SalesReturnItem {
  productId: string;
  productName: string;
  originalItemIndex: number; // Index in original transaction items
  quantity: number; // Quantity being returned
  originalQuantity: number; // Original quantity sold
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  batchId?: string;
  serialNumbers?: string[];
}

export type TransferStatus = 'pending' | 'in_transit' | 'completed' | 'cancelled' | 'rejected';
export type TransferReason = 'restocking' | 'sales_transfer' | 'emergency' | 'low_stock' | 'excess_stock' | 'damaged_goods' | 'expiry_management' | 'other';
export type TransferPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface Transfer {
  id: string;
  companyId: string;
  fromBranchId: string;
  toBranchId: string;
  transferNumber: string;
  items: TransferItem[];
  status: TransferStatus;
  priority: TransferPriority;
  reason: TransferReason;
  reasonNotes?: string;
  requestedBy: string;
  approvedBy?: string;
  receivedBy?: string;
  cancelledBy?: string;
  rejectedBy?: string;
  notes?: string;
  cancellationReason?: string;
  rejectionReason?: string;
  // Approval workflow
  requiresApproval: boolean;
  approvalLevel?: number; // Multi-level approval support
  approvedAt?: Timestamp;
  // Tracking
  estimatedDeliveryDate?: Timestamp;
  actualDeliveryDate?: Timestamp;
  shippedAt?: Timestamp;
  // Stock reservation
  stockReserved: boolean;
  stockReservedAt?: Timestamp;
  stockReservationExpiresAt?: Timestamp;
  // Attachments
  attachments?: TransferAttachment[];
  // Comments/Threads
  comments?: TransferComment[];
  // Cost tracking
  transferCost?: number;
  shippingMethod?: string;
  // Timestamps
  createdAt: Timestamp;
  updatedAt: Timestamp;
  completedAt?: Timestamp;
  cancelledAt?: Timestamp;
  rejectedAt?: Timestamp;
}

export interface TransferItem {
  productId: string;
  quantity: number;
  reservedQuantity?: number; // Quantity reserved for this transfer
  batchIds?: string[];
  serialNumbers?: string[];
  // Cost tracking
  unitCost?: number;
  totalCost?: number;
  // Condition tracking
  condition?: 'good' | 'damaged' | 'expired';
  conditionNotes?: string;
}

export interface TransferAttachment {
  id: string;
  type: 'photo' | 'document' | 'receipt';
  url: string;
  uploadedBy: string;
  uploadedAt: Timestamp;
  description?: string;
}

export interface TransferComment {
  id: string;
  userId: string;
  userName?: string;
  message: string;
  createdAt: Timestamp;
  isSystemMessage?: boolean; // For automated system comments
}

export interface Expense {
  id: string;
  companyId: string;
  branchId: string;
  category: string;
  description: string;
  amount: number;
  date: Timestamp;
  paymentMethod: PaymentMethod;
  receiptUrl?: string;
  createdBy: string;
  createdAt: Timestamp;
}

export interface Account {
  id: string;
  companyId: string;
  branchId?: string; // null for company-wide accounts
  name: string;
  type: 'cash' | 'bank' | 'mpesa' | 'card' | 'other';
  accountNumber?: string; // Bank account number, M-Pesa number, etc.
  bankName?: string; // For bank accounts
  currentBalance: number;
  currency: string;
  isActive: boolean;
  useInPOS: boolean; // Whether this account can be used for payments in POS
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PayIn {
  id: string;
  companyId: string;
  branchId: string;
  accountId: string;
  payInNumber: string;
  amount: number;
  date: Timestamp;
  paymentMethod: PaymentMethod;
  reference?: string; // Transaction number, invoice number, etc.
  source: 'sale' | 'customer_payment' | 'other_income' | 'transfer' | 'manual';
  sourceId?: string; // ID of source document (transaction ID, etc.)
  customerId?: string; // Customer ID if this is a customer payment
  description: string;
  receivedBy: string;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PayOut {
  id: string;
  companyId: string;
  branchId: string;
  accountId: string;
  payOutNumber: string;
  amount: number;
  date: Timestamp;
  paymentMethod: PaymentMethod;
  reference?: string; // Bill number, expense ID, etc.
  category: 'purchase' | 'supplier_payment' | 'expense' | 'transfer' | 'other';
  categoryId?: string; // ID of category document (bill ID, expense ID, etc.)
  supplierId?: string; // Supplier ID if this is a supplier payment
  payee?: string; // Supplier name, payee name
  description: string;
  paidBy: string;
  notes?: string;
  receiptUrl?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CashflowEntry {
  date: Timestamp;
  payIns: number;
  payOuts: number;
  netFlow: number;
  balance: number; // Running balance
}

export interface AuditLog {
  id: string;
  companyId: string;
  branchId?: string;
  userId: string;
  action: string;
  resource: string;
  resourceId: string;
  changes?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  timestamp: Timestamp;
}

// eTIMS Integration Types
export interface ETIMSInvoice {
  // For credit notes, this references the original fiscalized invoice's CU invoice number
  originalInvoiceNumber?: string;
  invoiceId: string; // Local transaction ID
  invoiceNumber: string; // Sequential number
  invoiceDate: Timestamp;
  buyerDetails: ETIMSBuyerDetails;
  invoiceLines: ETIMSInvoiceLine[];
  invoiceSummary: ETIMSInvoiceSummary;
  metadata: ETIMSMetadata;
}

export interface ETIMSBuyerDetails {
  buyerName?: string;
  buyerTin?: string;
  buyerPhone?: string;
  buyerEmail?: string;
  buyerAddress?: string;
}

export interface ETIMSInvoiceLine {
  lineNumber: number;
  itemCode: string;
  itemName: string;
  itemType: string;
  quantity: number;
  unitOfMeasure: string;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  discount?: number;
}

export interface ETIMSInvoiceSummary {
  grossAmount: number;
  discountTotal: number;
  taxAmount: number;
  netAmount: number;
  paymentMode: string;
}

export interface ETIMSMetadata {
  currency: string;
  exchangeRate: number;
  origin: string; // 'WEB', 'DESKTOP', 'MOBILE'
  branchId: string;
}

// Report Types
export interface SalesReport {
  period: {
    start: Timestamp;
    end: Timestamp;
  };
  totalSales: number;
  totalTransactions: number;
  averageTransactionValue: number;
  taxAmount: number;
  byPaymentMethod: Record<PaymentMethod, number>;
  byProduct: Array<{
    productId: string;
    productName: string;
    quantity: number;
    revenue: number;
  }>;
  byCategory: Array<{
    category: string;
    revenue: number;
    quantity: number;
  }>;
  byCashier: Array<{
    cashierId: string;
    cashierName: string;
    transactions: number;
    revenue: number;
  }>;
}

export interface LedgerEntry {
  id: string;
  date: Timestamp;
  type: 'debit' | 'credit';
  amount: number;
  balance: number; // Running balance
  reference?: string;
  description: string;
  category?: string;
  paymentMethod?: PaymentMethod;
  metadata?: Record<string, any>;
}

export interface CustomerLedger extends LedgerEntry {
  customerId: string;
  transactionId?: string;
  invoiceNumber?: string;
  paymentId?: string;
}

export interface SupplierLedger extends LedgerEntry {
  supplierId: string;
  billId?: string;
  paymentId?: string;
}

export interface AccountLedger extends LedgerEntry {
  accountId: string;
  payInId?: string;
  payOutId?: string;
}

export interface InventoryReport {
  branchId: string;
  totalProducts: number;
  totalValue: number;
  lowStockItems: number;
  outOfStockItems: number;
  topProducts: Array<{
    productId: string;
    productName: string;
    quantity: number;
    value: number;
    turnoverRate: number;
  }>;
}

// Dashboard Types
export interface DashboardMetrics {
  companyId: string;
  branchId?: string;
  period: {
    start: Timestamp;
    end: Timestamp;
  };
  sales: {
    today: number;
    yesterday: number;
    thisWeek: number;
    lastWeek: number;
    thisMonth: number;
    lastMonth: number;
    growth: number; // Percentage
  };
  transactions: {
    today: number;
    averageValue: number;
  };
  inventory: {
    lowStockCount: number;
    totalValue: number;
  };
  customers: {
    active: number;
    new: number;
  };
}

