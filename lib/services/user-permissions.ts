import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { CompanyMember, Permission } from '@/types/membership';
import { Resource, Action } from '@/lib/rbac/permissions';

/**
 * Get all available permissions grouped by resource
 */
export const getAvailablePermissions = (): Array<{
  resource: Resource;
  label: string;
  actions: Array<{ action: Action; label: string }>;
}> => {
  return [
    {
      resource: Resource.STOCKTAKES,
      label: 'Stocktakes',
      actions: [
        { action: Action.CREATE, label: 'Create Stocktake' },
        { action: Action.READ, label: 'View Stocktakes' },
        { action: Action.UPDATE, label: 'Edit Stocktake' },
        { action: Action.APPROVE, label: 'Approve Stocktake' },
      ],
    },
    {
      resource: Resource.INVENTORY,
      label: 'Inventory',
      actions: [
        { action: Action.READ, label: 'View Inventory' },
        { action: Action.UPDATE, label: 'Update Inventory' },
      ],
    },
    {
      resource: Resource.PRODUCTS,
      label: 'Products',
      actions: [
        { action: Action.CREATE, label: 'Create Product' },
        { action: Action.READ, label: 'View Products' },
        { action: Action.UPDATE, label: 'Edit Product' },
        { action: Action.DELETE, label: 'Delete Product' },
      ],
    },
    {
      resource: Resource.SALES,
      label: 'Sales',
      actions: [
        { action: Action.CREATE, label: 'Create Sale' },
        { action: Action.READ, label: 'View Sales' },
        { action: Action.UPDATE, label: 'Edit Sale' },
        { action: Action.VOID, label: 'Void Sale' },
        { action: Action.REFUND, label: 'Refund Sale' },
      ],
    },
    {
      resource: Resource.PURCHASES,
      label: 'Purchases',
      actions: [
        { action: Action.CREATE, label: 'Create Purchase' },
        { action: Action.READ, label: 'View Purchases' },
        { action: Action.UPDATE, label: 'Edit Purchase' },
        { action: Action.APPROVE, label: 'Approve Purchase' },
      ],
    },
    {
      resource: Resource.TRANSFERS,
      label: 'Transfers',
      actions: [
        { action: Action.CREATE, label: 'Create Transfer' },
        { action: Action.READ, label: 'View Transfers' },
        { action: Action.UPDATE, label: 'Edit Transfer' },
        { action: Action.APPROVE, label: 'Approve Transfer' },
        { action: Action.RECEIVE, label: 'Receive Transfer' },
      ],
    },
    {
      resource: Resource.CUSTOMERS,
      label: 'Customers',
      actions: [
        { action: Action.CREATE, label: 'Create Customer' },
        { action: Action.READ, label: 'View Customers' },
        { action: Action.UPDATE, label: 'Edit Customer' },
        { action: Action.DELETE, label: 'Delete Customer' },
      ],
    },
    {
      resource: Resource.SUPPLIERS,
      label: 'Suppliers',
      actions: [
        { action: Action.CREATE, label: 'Create Supplier' },
        { action: Action.READ, label: 'View Suppliers' },
        { action: Action.UPDATE, label: 'Edit Supplier' },
        { action: Action.DELETE, label: 'Delete Supplier' },
      ],
    },
    {
      resource: Resource.REPORTS,
      label: 'Reports',
      actions: [
        { action: Action.READ, label: 'View Reports' },
        { action: Action.EXPORT, label: 'Export Reports' },
      ],
    },
    {
      resource: Resource.ACCOUNTS,
      label: 'Accounts',
      actions: [
        { action: Action.CREATE, label: 'Create Account' },
        { action: Action.READ, label: 'View Accounts' },
        { action: Action.UPDATE, label: 'Edit Account' },
      ],
    },
    {
      resource: Resource.EXPENSES,
      label: 'Expenses',
      actions: [
        { action: Action.CREATE, label: 'Create Expense' },
        { action: Action.READ, label: 'View Expenses' },
        { action: Action.UPDATE, label: 'Edit Expense' },
        { action: Action.DELETE, label: 'Delete Expense' },
      ],
    },
  ];
};

/**
 * Convert Resource and Action to permission string
 */
export const resourceActionToPermission = (resource: Resource, action: Action): Permission => {
  return `${resource}:${action}` as Permission;
};

/**
 * Parse permission string to Resource and Action
 */
export const parsePermission = (permission: Permission): { resource: Resource; action: Action } | null => {
  const parts = permission.split(':');
  if (parts.length !== 2) return null;
  return {
    resource: parts[0] as Resource,
    action: parts[1] as Action,
  };
};

/**
 * Get user permissions (role permissions + granted permissions)
 */
export const getUserPermissions = async (userId: string, companyId: string): Promise<Permission[]> => {
  try {
    // Get company member record
    const membersRef = collection(db, 'companyMembers');
    const q = query(
      membersRef,
      where('userId', '==', userId),
      where('companyId', '==', companyId)
    );
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      return [];
    }

    const member = snapshot.docs[0].data() as CompanyMember;
    return member.permissions || [];
  } catch (error) {
    console.error('Error getting user permissions:', error);
    return [];
  }
};

/**
 * Grant permission to user
 */
export const grantPermission = async (
  userId: string,
  companyId: string,
  permission: Permission
): Promise<void> => {
  try {
    const membersRef = collection(db, 'companyMembers');
    const q = query(
      membersRef,
      where('userId', '==', userId),
      where('companyId', '==', companyId)
    );
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      throw new Error('User not found in company');
    }

    const memberDoc = snapshot.docs[0];
    const member = memberDoc.data() as CompanyMember;
    const currentPermissions = member.permissions || [];
    
    if (currentPermissions.includes(permission)) {
      return; // Permission already granted
    }

    const updatedPermissions = [...currentPermissions, permission];
    
    await updateDoc(doc(db, 'companyMembers', memberDoc.id), {
      permissions: updatedPermissions,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error granting permission:', error);
    throw error;
  }
};

/**
 * Revoke permission from user
 */
export const revokePermission = async (
  userId: string,
  companyId: string,
  permission: Permission
): Promise<void> => {
  try {
    const membersRef = collection(db, 'companyMembers');
    const q = query(
      membersRef,
      where('userId', '==', userId),
      where('companyId', '==', companyId)
    );
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      throw new Error('User not found in company');
    }

    const memberDoc = snapshot.docs[0];
    const member = memberDoc.data() as CompanyMember;
    const currentPermissions = member.permissions || [];
    
    const updatedPermissions = currentPermissions.filter((p) => p !== permission);
    
    await updateDoc(doc(db, 'companyMembers', memberDoc.id), {
      permissions: updatedPermissions,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error revoking permission:', error);
    throw error;
  }
};

/**
 * Update user permissions (replace all)
 */
export const updateUserPermissions = async (
  userId: string,
  companyId: string,
  permissions: Permission[]
): Promise<void> => {
  try {
    const membersRef = collection(db, 'companyMembers');
    const q = query(
      membersRef,
      where('userId', '==', userId),
      where('companyId', '==', companyId)
    );
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      throw new Error('User not found in company');
    }

    const memberDoc = snapshot.docs[0];
    
    await updateDoc(doc(db, 'companyMembers', memberDoc.id), {
      permissions: permissions,
      updatedAt: Timestamp.now(),
    });
  } catch (error) {
    console.error('Error updating user permissions:', error);
    throw error;
  }
};

