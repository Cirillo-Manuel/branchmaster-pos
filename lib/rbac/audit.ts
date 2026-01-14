/**
 * Audit Logging Service
 * 
 * Logs all sensitive operations for compliance and security auditing.
 * 
 * AUDITED ACTIONS:
 * - Price changes
 * - Stock adjustments
 * - Refunds/voids
 * - User creation/modification
 * - Role changes
 * - Branch/company configuration changes
 * - eTIMS operations
 * - Financial transactions
 */

import { Timestamp, doc, collection, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { AuditLog } from '@/types';
import { UserRole } from '@/types';

export interface AuditLogData {
  userId: string;
  role: UserRole;
  companyId: string;
  branchId?: string | null;
  action: string;
  resource: string;
  resourceId: string;
  changes?: Record<string, {
    old?: any;
    new?: any;
  }>;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Create audit log entry.
 * 
 * @param data - Audit log data
 * @returns Promise resolving when log is created
 */
export async function createAuditLog(data: AuditLogData): Promise<void> {
  try {
    const auditRef = doc(collection(db, 'auditLogs'));
    
    const auditEntry: Omit<AuditLog, 'id'> = {
      companyId: data.companyId,
      branchId: data.branchId || undefined,
      userId: data.userId,
      action: data.action,
      resource: data.resource,
      resourceId: data.resourceId,
      changes: data.changes || {},
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
      timestamp: Timestamp.now(),
    };

    await setDoc(auditRef, auditEntry);
  } catch (error) {
    // Don't throw - audit logging failure shouldn't break operations
    console.error('[AUDIT] Failed to create audit log:', error);
  }
}

/**
 * Helper to create audit log for price changes.
 */
export async function auditPriceChange(
  userId: string,
  role: UserRole,
  companyId: string,
  branchId: string | null | undefined,
  productId: string,
  oldPrice: number,
  newPrice: number,
  priceType: 'selling' | 'wholesale' | 'cost',
  metadata?: Record<string, any>
): Promise<void> {
  await createAuditLog({
    userId,
    role,
    companyId,
    branchId,
    action: 'price_change',
    resource: 'product',
    resourceId: productId,
    changes: {
      [`${priceType}Price`]: {
        old: oldPrice,
        new: newPrice,
      },
    },
    metadata,
  });
}

/**
 * Helper to create audit log for stock adjustments.
 */
export async function auditStockAdjustment(
  userId: string,
  role: UserRole,
  companyId: string,
  branchId: string,
  productId: string,
  oldQuantity: number,
  newQuantity: number,
  reason: string,
  metadata?: Record<string, any>
): Promise<void> {
  await createAuditLog({
    userId,
    role,
    companyId,
    branchId,
    action: 'stock_adjustment',
    resource: 'inventory',
    resourceId: productId,
    changes: {
      quantity: {
        old: oldQuantity,
        new: newQuantity,
      },
      reason: {
        old: undefined,
        new: reason,
      },
    },
    metadata,
  });
}

/**
 * Helper to create audit log for refunds/voids.
 */
export async function auditRefundOrVoid(
  userId: string,
  role: UserRole,
  companyId: string,
  branchId: string,
  transactionId: string,
  action: 'refund' | 'void',
  amount: number,
  reason: string,
  metadata?: Record<string, any>
): Promise<void> {
  await createAuditLog({
    userId,
    role,
    companyId,
    branchId,
    action: action,
    resource: 'transaction',
    resourceId: transactionId,
    changes: {
      status: {
        old: 'completed',
        new: action === 'refund' ? 'refunded' : 'voided',
      },
      amount: {
        old: undefined,
        new: amount,
      },
      reason: {
        old: undefined,
        new: reason,
      },
    },
    metadata,
  });
}

/**
 * Helper to create audit log for user/role changes.
 */
export async function auditUserChange(
  userId: string,
  role: UserRole,
  companyId: string,
  targetUserId: string,
  action: 'create' | 'update' | 'delete' | 'suspend' | 'activate' | 'role_change',
  changes?: Record<string, { old?: any; new?: any }>,
  metadata?: Record<string, any>
): Promise<void> {
  await createAuditLog({
    userId,
    role,
    companyId,
    branchId: null,
    action: `user_${action}`,
    resource: 'user',
    resourceId: targetUserId,
    changes,
    metadata,
  });
}

/**
 * Helper to create audit log for configuration changes.
 */
export async function auditConfigChange(
  userId: string,
  role: UserRole,
  companyId: string,
  branchId: string | null | undefined,
  configType: 'company' | 'branch' | 'etims' | 'payment',
  configId: string,
  changes: Record<string, { old?: any; new?: any }>,
  metadata?: Record<string, any>
): Promise<void> {
  await createAuditLog({
    userId,
    role,
    companyId,
    branchId,
    action: 'config_change',
    resource: configType,
    resourceId: configId,
    changes,
    metadata,
  });
}

/**
 * Helper to create audit log for eTIMS operations.
 */
export async function auditETIMSOperation(
  userId: string,
  role: UserRole,
  companyId: string,
  branchId: string,
  transactionId: string,
  operation: 'submit' | 'retry' | 'sync' | 'configure',
  success: boolean,
  error?: string,
  metadata?: Record<string, any>
): Promise<void> {
  await createAuditLog({
    userId,
    role,
    companyId,
    branchId,
    action: `etims_${operation}`,
    resource: 'etims',
    resourceId: transactionId,
    changes: {
      success: {
        old: undefined,
        new: success,
      },
      ...(error && {
        error: {
          old: undefined,
          new: error,
        },
      }),
    },
    metadata,
  });
}

