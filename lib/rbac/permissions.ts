/**
 * RBAC Permission System
 * 
 * Centralized permission definitions and validation for multi-company, multi-branch POS system.
 * 
 * SECURITY PRINCIPLES:
 * - Server-side validation is authoritative
 * - Client-side checks are for UX only
 * - Branch isolation is mandatory for branch-scoped roles
 * - Company isolation is mandatory for all roles
 */

import { UserRole, Permission } from '@/types';

// ==================== RESOURCE DEFINITIONS ====================

export enum Resource {
  // System
  SYSTEM = 'system',
  PLATFORM = 'platform',
  
  // Company & Branch
  COMPANY = 'company',
  BRANCHES = 'branches',
  BRANCH = 'branch',
  
  // Users & Roles
  USERS = 'users',
  USER = 'user',
  USER_INVITATIONS = 'user_invitations',
  MEMBERS = 'members',
  
  // Products & Inventory
  PRODUCTS = 'products',
  PRODUCT = 'product',
  INVENTORY = 'inventory',
  STOCK_MOVEMENTS = 'stock_movements',
  STOCKTAKES = 'stocktakes',
  STOCK_ADJUSTMENTS = 'stock_adjustments',
  BATCHES = 'batches',
  SERIAL_NUMBERS = 'serial_numbers',
  
  // Pricing
  PRICING = 'pricing',
  PRICE_REVIEWS = 'price_reviews',
  PRODUCT_OVERRIDES = 'product_overrides',
  
  // Sales & POS
  SALES = 'sales',
  SALE = 'sale',
  TRANSACTIONS = 'transactions',
  TRANSACTION = 'transaction',
  POS = 'pos',
  SALES_ORDERS = 'sales_orders',
  SALES_QUOTATIONS = 'sales_quotations',
  SALES_RETURNS = 'sales_returns',
  REFUNDS = 'refunds',
  VOIDS = 'voids',
  
  // Purchases
  PURCHASES = 'purchases',
  PURCHASE_ORDERS = 'purchase_orders',
  PURCHASE_BILLS = 'purchase_bills',
  PURCHASE_RETURNS = 'purchase_returns',
  
  // Transfers
  TRANSFERS = 'transfers',
  TRANSFER = 'transfer',
  
  // Customers & Suppliers
  CUSTOMERS = 'customers',
  CUSTOMER = 'customer',
  SUPPLIERS = 'suppliers',
  SUPPLIER = 'supplier',
  
  // Finance & Accounting
  FINANCIAL = 'financial',
  ACCOUNTS = 'accounts',
  PAY_INS = 'pay_ins',
  PAY_OUTS = 'pay_outs',
  EXPENSES = 'expenses',
  EXPENSE = 'expense',
  LEDGER = 'ledger',
  CASHFLOW = 'cashflow',
  
  // Reports
  REPORTS = 'reports',
  SALES_REPORTS = 'sales_reports',
  PROFIT_REPORTS = 'profit_reports',
  INVENTORY_REPORTS = 'inventory_reports',
  TAX_REPORTS = 'tax_reports',
  FINANCIAL_REPORTS = 'financial_reports',
  
  // eTIMS
  ETIMS = 'etims',
  ETIMS_CONFIG = 'etims_config',
  ETIMS_SUBMISSIONS = 'etims_submissions',
  ETIMS_RETRIES = 'etims_retries',
  
  // Settings
  SETTINGS = 'settings',
  COMPANY_SETTINGS = 'company_settings',
  BRANCH_SETTINGS = 'branch_settings',
  RECEIPT_TEMPLATES = 'receipt_templates',
  HARDWARE_CONFIG = 'hardware_config',
  
  // Subscription & Billing
  SUBSCRIPTION = 'subscription',
  BILLING = 'billing',
  SMS_BILLING = 'sms_billing',
  
  // Automation
  AUTOMATION = 'automation',
  
  // SMS & Communications
  SMS = 'sms',
  PROMOTIONAL_SMS = 'promotional_sms',
  WHATSAPP = 'whatsapp',
  
  // Payments
  PAYMENTS = 'payments',
  PAYMENT_METHODS = 'payment_methods',
  DARAJA = 'daraja',
  BUNI = 'buni',
  LIPANA = 'lipana',
}

// ==================== ACTION DEFINITIONS ====================

export enum Action {
  // Read actions
  READ = 'read',
  VIEW = 'view',
  LIST = 'list',
  EXPORT = 'export',
  
  // Write actions
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  
  // Special actions
  APPROVE = 'approve',
  REJECT = 'reject',
  VOID = 'void',
  REFUND = 'refund',
  SYNC = 'sync',
  SUBMIT = 'submit',
  RETRY = 'retry',
  RECEIVE = 'receive',
  LOCK = 'lock',
  UNLOCK = 'unlock',
  
  // Configuration actions
  CONFIGURE = 'configure',
  MANAGE = 'manage',
  ASSIGN = 'assign',
  INVITE = 'invite',
  SUSPEND = 'suspend',
  ACTIVATE = 'activate',
  
  // Wildcards
  ALL = '*',
}

// ==================== ROLE PERMISSIONS MAP ====================

/**
 * Comprehensive permission map for each role.
 * 
 * Format: { resource: Resource, actions: Action[] }
 * 
 * Branch-scoped resources require branchId validation.
 * Company-scoped resources require companyId validation.
 */
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  // ===== SUPER ADMIN (Platform Owner) =====
  [UserRole.SUPER_ADMIN]: [
    { resource: '*', actions: ['*'] }, // Full system access
  ],

  // ===== COMPANY OWNER / COMPANY ADMIN =====
  [UserRole.COMPANY_ADMIN]: [
    // Company & Branch Management
    { resource: Resource.COMPANY, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.BRANCHES, actions: [Action.CREATE, Action.READ, Action.UPDATE] },
    { resource: Resource.BRANCH, actions: [Action.READ, Action.UPDATE, Action.CONFIGURE] },
    
    // User Management
    { resource: Resource.USERS, actions: [Action.CREATE, Action.READ, Action.UPDATE, Action.INVITE, Action.SUSPEND, Action.ACTIVATE] },
    { resource: Resource.USER, actions: [Action.READ, Action.UPDATE, Action.ASSIGN] },
    { resource: Resource.USER_INVITATIONS, actions: [Action.CREATE, Action.READ, Action.UPDATE, Action.DELETE] },
    { resource: Resource.MEMBERS, actions: [Action.READ, Action.UPDATE] },
    
    // Products & Inventory (Company-wide)
    { resource: Resource.PRODUCTS, actions: [Action.CREATE, Action.READ, Action.UPDATE, Action.DELETE] },
    { resource: Resource.PRODUCT, actions: [Action.CREATE, Action.READ, Action.UPDATE, Action.DELETE] },
    { resource: Resource.INVENTORY, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.STOCK_MOVEMENTS, actions: [Action.READ] },
    { resource: Resource.STOCKTAKES, actions: [Action.READ, Action.CREATE, Action.UPDATE, Action.APPROVE] },
    { resource: Resource.STOCK_ADJUSTMENTS, actions: [Action.READ, Action.CREATE, Action.APPROVE] },
    
    // Pricing
    { resource: Resource.PRICING, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.PRICE_REVIEWS, actions: [Action.READ, Action.APPROVE, Action.REJECT] },
    { resource: Resource.PRODUCT_OVERRIDES, actions: [Action.CREATE, Action.READ, Action.UPDATE, Action.DELETE] },
    
    // Sales (Read-only, all branches)
    { resource: Resource.SALES, actions: [Action.READ, Action.VIEW, Action.EXPORT] },
    { resource: Resource.TRANSACTIONS, actions: [Action.READ, Action.VIEW] },
    { resource: Resource.SALES_ORDERS, actions: [Action.READ] },
    { resource: Resource.SALES_QUOTATIONS, actions: [Action.READ] },
    { resource: Resource.SALES_RETURNS, actions: [Action.READ, Action.APPROVE] },
    
    // Purchases (All branches)
    { resource: Resource.PURCHASES, actions: [Action.READ, Action.VIEW] },
    { resource: Resource.PURCHASE_ORDERS, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.PURCHASE_BILLS, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.PURCHASE_RETURNS, actions: [Action.READ, Action.APPROVE] },
    
    // Transfers (All branches)
    { resource: Resource.TRANSFERS, actions: [Action.READ, Action.CREATE, Action.UPDATE, Action.APPROVE] },
    { resource: Resource.TRANSFER, actions: [Action.READ, Action.UPDATE, Action.APPROVE, Action.REJECT] },
    
    // Customers & Suppliers (Company-wide)
    { resource: Resource.CUSTOMERS, actions: [Action.CREATE, Action.READ, Action.UPDATE] },
    { resource: Resource.CUSTOMER, actions: [Action.CREATE, Action.READ, Action.UPDATE] },
    { resource: Resource.SUPPLIERS, actions: [Action.CREATE, Action.READ, Action.UPDATE, Action.DELETE] },
    { resource: Resource.SUPPLIER, actions: [Action.CREATE, Action.READ, Action.UPDATE, Action.DELETE] },
    
    // Finance & Accounting (All branches)
    { resource: Resource.FINANCIAL, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.ACCOUNTS, actions: [Action.CREATE, Action.READ, Action.UPDATE] },
    { resource: Resource.PAY_INS, actions: [Action.READ, Action.CREATE] },
    { resource: Resource.PAY_OUTS, actions: [Action.READ, Action.CREATE] },
    { resource: Resource.EXPENSES, actions: [Action.READ, Action.CREATE, Action.UPDATE, Action.DELETE] },
    { resource: Resource.LEDGER, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.CASHFLOW, actions: [Action.READ, Action.EXPORT] },
    
    // Reports (All branches)
    { resource: Resource.REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.SALES_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.PROFIT_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.INVENTORY_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.TAX_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.FINANCIAL_REPORTS, actions: [Action.READ, Action.EXPORT] },
    
    // eTIMS (All branches)
    { resource: Resource.ETIMS, actions: [Action.READ, Action.CONFIGURE] },
    { resource: Resource.ETIMS_CONFIG, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.ETIMS_SUBMISSIONS, actions: [Action.READ, Action.RETRY] },
    
    // Settings
    { resource: Resource.SETTINGS, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.COMPANY_SETTINGS, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.BRANCH_SETTINGS, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.RECEIPT_TEMPLATES, actions: [Action.READ, Action.UPDATE] },
    
    // Subscription & Billing
    { resource: Resource.SUBSCRIPTION, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.BILLING, actions: [Action.READ, Action.VIEW] },
    { resource: Resource.SMS_BILLING, actions: [Action.READ] },
    
    // Automation
    { resource: Resource.AUTOMATION, actions: [Action.READ, Action.UPDATE] },
    
    // SMS & Communications
    { resource: Resource.SMS, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.PROMOTIONAL_SMS, actions: [Action.CREATE, Action.READ, Action.UPDATE] },
    
    // Payments Configuration
    { resource: Resource.PAYMENT_METHODS, actions: [Action.READ, Action.CONFIGURE] },
    { resource: Resource.DARAJA, actions: [Action.READ, Action.CONFIGURE] },
    { resource: Resource.BUNI, actions: [Action.READ, Action.CONFIGURE] },
    { resource: Resource.LIPANA, actions: [Action.READ, Action.CONFIGURE] },
  ],

  // ===== BRANCH MANAGER =====
  [UserRole.BRANCH_MANAGER]: [
    // Branch (Own branch only)
    { resource: Resource.BRANCH, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.BRANCH_SETTINGS, actions: [Action.READ, Action.UPDATE] },
    
    // Products (Read-only)
    { resource: Resource.PRODUCTS, actions: [Action.READ] },
    { resource: Resource.PRODUCT, actions: [Action.READ] },
    
    // Inventory (Own branch only)
    { resource: Resource.INVENTORY, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.STOCK_MOVEMENTS, actions: [Action.READ] },
    { resource: Resource.STOCKTAKES, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.STOCK_ADJUSTMENTS, actions: [Action.READ, Action.CREATE] },
    { resource: Resource.BATCHES, actions: [Action.READ] },
    
    // Pricing (Read-only, can request reviews)
    { resource: Resource.PRICING, actions: [Action.READ] },
    { resource: Resource.PRICE_REVIEWS, actions: [Action.READ, Action.CREATE] },
    
    // Sales (Own branch only)
    { resource: Resource.SALES, actions: [Action.READ, Action.VIEW] },
    { resource: Resource.TRANSACTIONS, actions: [Action.READ, Action.VIEW, Action.VOID] },
    { resource: Resource.SALES_ORDERS, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.SALES_QUOTATIONS, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.SALES_RETURNS, actions: [Action.READ, Action.CREATE, Action.APPROVE] },
    { resource: Resource.VOIDS, actions: [Action.CREATE, Action.READ] },
    
    // Purchases (Own branch only)
    { resource: Resource.PURCHASES, actions: [Action.READ, Action.VIEW] },
    { resource: Resource.PURCHASE_ORDERS, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.PURCHASE_BILLS, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.PURCHASE_RETURNS, actions: [Action.READ, Action.CREATE] },
    
    // Transfers (Own branch as source/destination)
    { resource: Resource.TRANSFERS, actions: [Action.READ, Action.CREATE, Action.UPDATE, Action.APPROVE, Action.RECEIVE] },
    { resource: Resource.TRANSFER, actions: [Action.READ, Action.UPDATE, Action.APPROVE, Action.RECEIVE] },
    
    // Customers (Company-wide read, own branch can create/update)
    { resource: Resource.CUSTOMERS, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.CUSTOMER, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    
    // Suppliers (Read-only)
    { resource: Resource.SUPPLIERS, actions: [Action.READ] },
    { resource: Resource.SUPPLIER, actions: [Action.READ] },
    
    // Finance (Own branch only)
    { resource: Resource.ACCOUNTS, actions: [Action.READ] },
    { resource: Resource.PAY_INS, actions: [Action.READ, Action.CREATE] },
    { resource: Resource.PAY_OUTS, actions: [Action.READ, Action.CREATE] },
    { resource: Resource.EXPENSES, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.CASHFLOW, actions: [Action.READ] },
    
    // Reports (Own branch only)
    { resource: Resource.REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.SALES_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.PROFIT_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.INVENTORY_REPORTS, actions: [Action.READ, Action.EXPORT] },
    
    // Staff (Limited - own branch staff only)
    { resource: Resource.USERS, actions: [Action.READ] },
    { resource: Resource.USER, actions: [Action.READ] },
    
    // eTIMS (Own branch only)
    { resource: Resource.ETIMS, actions: [Action.READ] },
    { resource: Resource.ETIMS_CONFIG, actions: [Action.READ] },
    { resource: Resource.ETIMS_SUBMISSIONS, actions: [Action.READ, Action.RETRY] },
  ],

  // ===== CASHIER / SALES USER =====
  [UserRole.CASHIER]: [
    // Products (Read-only, limited fields)
    { resource: Resource.PRODUCTS, actions: [Action.READ] },
    { resource: Resource.PRODUCT, actions: [Action.READ] },
    
    // Inventory (Read-only, limited to available quantity)
    { resource: Resource.INVENTORY, actions: [Action.READ] },
    
    // Sales (Create & read own sales only)
    { resource: Resource.POS, actions: [Action.CREATE, Action.READ] },
    { resource: Resource.SALES, actions: [Action.CREATE, Action.READ] },
    { resource: Resource.TRANSACTIONS, actions: [Action.CREATE, Action.READ] },
    
    // Customers (Create & update for sales)
    { resource: Resource.CUSTOMERS, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    { resource: Resource.CUSTOMER, actions: [Action.READ, Action.CREATE, Action.UPDATE] },
    
    // Payments (Can process payments)
    { resource: Resource.PAYMENTS, actions: [Action.CREATE, Action.READ] },
  ],

  // ===== STOCK CLERK =====
  [UserRole.STOCK_CLERK]: [
    // Products (Read-only)
    { resource: Resource.PRODUCTS, actions: [Action.READ] },
    { resource: Resource.PRODUCT, actions: [Action.READ] },
    
    // Inventory (Own branch only)
    { resource: Resource.INVENTORY, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.STOCK_MOVEMENTS, actions: [Action.READ, Action.CREATE] },
    { resource: Resource.BATCHES, actions: [Action.READ, Action.CREATE] },
    { resource: Resource.SERIAL_NUMBERS, actions: [Action.READ, Action.CREATE] },
    
    // Transfers (Receive only, can create outgoing)
    { resource: Resource.TRANSFERS, actions: [Action.READ, Action.CREATE, Action.RECEIVE] },
    { resource: Resource.TRANSFER, actions: [Action.READ, Action.RECEIVE] },
    
    // Purchases (Receive stock)
    { resource: Resource.PURCHASES, actions: [Action.READ] },
    { resource: Resource.PURCHASE_ORDERS, actions: [Action.READ] },
    { resource: Resource.PURCHASE_BILLS, actions: [Action.READ, Action.UPDATE] }, // Can mark as received
    { resource: Resource.PURCHASE_RETURNS, actions: [Action.READ, Action.CREATE] },
  ],

  // ===== ACCOUNTANT / AUDITOR =====
  [UserRole.ACCOUNTANT]: [
    // Sales (Read-only, all branches)
    { resource: Resource.SALES, actions: [Action.READ, Action.VIEW] },
    { resource: Resource.TRANSACTIONS, actions: [Action.READ, Action.VIEW] },
    
    // Finance & Accounting (Read & update, all branches)
    { resource: Resource.FINANCIAL, actions: [Action.READ, Action.UPDATE] },
    { resource: Resource.ACCOUNTS, actions: [Action.READ] },
    { resource: Resource.PAY_INS, actions: [Action.READ] },
    { resource: Resource.PAY_OUTS, actions: [Action.READ] },
    { resource: Resource.EXPENSES, actions: [Action.CREATE, Action.READ, Action.UPDATE, Action.DELETE] },
    { resource: Resource.LEDGER, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.CASHFLOW, actions: [Action.READ, Action.EXPORT] },
    
    // Reports (Read-only, all branches)
    { resource: Resource.REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.SALES_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.PROFIT_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.TAX_REPORTS, actions: [Action.READ, Action.EXPORT] },
    { resource: Resource.FINANCIAL_REPORTS, actions: [Action.READ, Action.EXPORT] },
    
    // eTIMS (Read & sync, all branches)
    { resource: Resource.ETIMS, actions: [Action.READ] },
    { resource: Resource.ETIMS_SUBMISSIONS, actions: [Action.READ, Action.SYNC, Action.RETRY] },
    
    // Products & Inventory (Read-only, cost visibility)
    { resource: Resource.PRODUCTS, actions: [Action.READ] },
    { resource: Resource.INVENTORY, actions: [Action.READ] },
    { resource: Resource.BATCHES, actions: [Action.READ] }, // Can see cost prices
  ],
};

// ==================== HELPER FUNCTIONS ====================

/**
 * Check if a role has permission for a resource and action.
 * 
 * @param role - User role
 * @param resource - Resource to check
 * @param action - Action to check
 * @returns true if permission granted
 */
export function hasPermission(
  role: UserRole,
  resource: string,
  action: string,
  grantedPermissions?: string[]
): boolean {
  const permissions = ROLE_PERMISSIONS[role] || [];
  
  // Check role-based permissions
  const hasRolePermission = permissions.some((perm) => {
    // Super admin wildcard check
    if (perm.resource === '*' && perm.actions.includes('*')) {
      return true;
    }
    
    // Resource match (exact or wildcard)
    const resourceMatch =
      perm.resource === resource || perm.resource === '*';
    
    // Action match (exact or wildcard)
    const actionMatch =
      perm.actions.includes(action as Action) || perm.actions.includes('*');
    
    return resourceMatch && actionMatch;
  });

  if (hasRolePermission) {
    return true;
  }

  // Check granted permissions if provided
  if (grantedPermissions && grantedPermissions.length > 0) {
    const permissionString = `${resource}:${action}`;
    
    // Check for exact match
    if (grantedPermissions.includes(permissionString)) {
      return true;
    }
    
    // Check for wildcard permissions
    if (grantedPermissions.includes('*')) {
      return true;
    }
    
    // Check for resource-level wildcard (e.g., "stocktakes:*")
    const resourceWildcard = `${resource}:*`;
    if (grantedPermissions.includes(resourceWildcard)) {
      return true;
    }
  }

  return false;
}

/**
 * Check if a role can access a branch.
 * 
 * @param role - User role
 * @param userBranchId - User's assigned branch ID (null for company admin)
 * @param targetBranchId - Branch ID being accessed
 * @param userCompanyId - User's company ID
 * @param targetCompanyId - Company ID of target branch
 * @returns true if access allowed
 */
export function canAccessBranch(
  role: UserRole,
  userBranchId: string | null | undefined,
  targetBranchId: string | null | undefined,
  userCompanyId: string,
  targetCompanyId?: string
): boolean {
  // Super admin: full access
  if (role === UserRole.SUPER_ADMIN) {
    return true;
  }
  
  // Company admin: all branches in own company
  if (role === UserRole.COMPANY_ADMIN) {
    return userCompanyId === (targetCompanyId || userCompanyId);
  }
  
  // Branch-scoped roles: only own branch
  if (role === UserRole.BRANCH_MANAGER || role === UserRole.CASHIER || role === UserRole.STOCK_CLERK) {
    return userBranchId === targetBranchId && userCompanyId === (targetCompanyId || userCompanyId);
  }
  
  // Accountant: all branches in company (read-only)
  if (role === UserRole.ACCOUNTANT) {
    return userCompanyId === (targetCompanyId || userCompanyId);
  }
  
  return false;
}

/**
 * Check if a role can access company data.
 * 
 * @param role - User role
 * @param userCompanyId - User's company ID
 * @param targetCompanyId - Target company ID
 * @returns true if access allowed
 */
export function canAccessCompany(
  role: UserRole,
  userCompanyId: string,
  targetCompanyId: string
): boolean {
  // Super admin: full access
  if (role === UserRole.SUPER_ADMIN) {
    return true;
  }
  
  // All other roles: only own company
  return userCompanyId === targetCompanyId;
}

/**
 * Get effective branch filter for a role.
 * Returns branchId if role is branch-scoped, undefined for company-wide access.
 * 
 * @param role - User role
 * @param userBranchId - User's branch ID
 * @returns branchId for branch-scoped roles, undefined for company-wide
 */
export function getEffectiveBranchFilter(
  role: UserRole,
  userBranchId: string | null | undefined
): string | null | undefined {
  // Super admin & Company admin: no branch filter (all branches)
  if (role === UserRole.SUPER_ADMIN || role === UserRole.COMPANY_ADMIN || role === UserRole.ACCOUNTANT) {
    return undefined;
  }
  
  // Branch-scoped roles: filter by own branch
  return userBranchId || null;
}

/**
 * Check if resource requires branch scope.
 * 
 * @param resource - Resource name
 * @returns true if resource is branch-scoped
 */
export function isBranchScopedResource(resource: string): boolean {
  const branchScopedResources = [
    Resource.INVENTORY,
    Resource.SALES,
    Resource.TRANSACTIONS,
    Resource.TRANSFERS,
    Resource.PURCHASES,
    Resource.EXPENSES,
    Resource.PAY_INS,
    Resource.PAY_OUTS,
    Resource.STOCKTAKES,
    Resource.STOCK_ADJUSTMENTS,
    Resource.BRANCH,
    Resource.BRANCH_SETTINGS,
    Resource.ETIMS_CONFIG,
  ];
  
  return branchScopedResources.includes(resource as Resource);
}

/**
 * Validate that user has permission and proper scope (company/branch).
 * 
 * @param role - User role
 * @param resource - Resource being accessed
 * @param action - Action being performed
 * @param userCompanyId - User's company ID
 * @param userBranchId - User's branch ID (null for company admin)
 * @param targetCompanyId - Target company ID
 * @param targetBranchId - Target branch ID (if branch-scoped resource)
 * @returns { allowed: boolean, reason?: string }
 */
export function validateAccess(
  role: UserRole,
  resource: string,
  action: string,
  userCompanyId: string,
  userBranchId: string | null | undefined,
  targetCompanyId?: string,
  targetBranchId?: string | null
): { allowed: boolean; reason?: string } {
  // Check permission
  if (!hasPermission(role, resource, action)) {
    return {
      allowed: false,
      reason: `Role ${role} does not have ${action} permission on ${resource}`,
    };
  }
  
  // Check company isolation
  if (targetCompanyId && !canAccessCompany(role, userCompanyId, targetCompanyId)) {
    return {
      allowed: false,
      reason: 'Cannot access data from another company',
    };
  }
  
  // Check branch isolation for branch-scoped resources
  if (isBranchScopedResource(resource)) {
    if (targetBranchId && !canAccessBranch(role, userBranchId, targetBranchId, userCompanyId, targetCompanyId)) {
      return {
        allowed: false,
        reason: 'Cannot access data from another branch',
      };
    }
  }
  
  return { allowed: true };
}

