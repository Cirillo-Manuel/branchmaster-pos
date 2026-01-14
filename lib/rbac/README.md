# RBAC (Role-Based Access Control) Implementation

## Overview

This RBAC system provides **comprehensive, multi-layer security** for the BranchMaster POS system:

- ✅ **UI-Level Protection** - Hide/show features based on permissions
- ✅ **API-Level Protection** - Server-side authorization for all API routes
- ✅ **Database-Level Protection** - Firestore security rules enforce isolation
- ✅ **Audit Logging** - Track all sensitive operations
- ✅ **Offline Safety** - Prevents privilege escalation in offline mode

## Architecture

### Three Layers of Security

1. **Client-Side Guards** (`lib/rbac/guards.tsx`)
   - For UX only - hides buttons/routes
   - Never trust client-side checks
   - Components: `PermissionGuard`, `RoleGuard`, `BranchGuard`
   - Hooks: `useHasPermission`, `useHasRole`, `useCanAccessBranch`

2. **Server-Side Auth** (`lib/rbac/server-auth.ts`)
   - Authoritative validation in API routes
   - Validates Firebase tokens
   - Checks role, company, branch access
   - Functions: `requireAuth`, `validateApiAccess`, `getAuthContext`

3. **Firestore Security Rules** (`firestore.rules`)
   - Database-level enforcement
   - Company/branch isolation
   - Role-based read/write rules
   - Prevents unauthorized data access

## User Roles & Permissions

### 1. Super Admin (Platform Owner)
- **Scope**: All companies, all branches
- **Permissions**: Full system access (`*.*`)
- **Use Case**: Platform management, system configuration

### 2. Company Admin (Company Owner)
- **Scope**: Own company, all branches
- **Permissions**: 
  - Company & branch management
  - User management
  - Product management
  - All reports (company-wide)
  - Settings & configuration
- **Restrictions**: Cannot access other companies

### 3. Branch Manager
- **Scope**: Assigned branch(es) only
- **Permissions**:
  - Branch settings
  - Inventory management (own branch)
  - Sales management (own branch)
  - Staff supervision (limited)
  - Transfers (approve/receive)
  - Reports (branch-only)
- **Restrictions**: Cannot access other branches, cannot change company settings

### 4. Cashier / Sales User
- **Scope**: Assigned branch only
- **Permissions**:
  - POS operations (create sales)
  - View products & inventory
  - Create/update customers
  - Process payments
- **Restrictions**: 
  - Cannot edit prices
  - Cannot access reports
  - Cannot adjust stock
  - Cannot void/refund (unless manager)

### 5. Stock Clerk
- **Scope**: Assigned branch only
- **Permissions**:
  - Inventory management
  - Stock adjustments
  - Receive transfers
  - Receive purchases
  - View products
- **Restrictions**: 
  - Cannot create sales
  - Cannot access financial data
  - Cannot change prices

### 6. Accountant / Auditor
- **Scope**: All branches in company (read-only for most)
- **Permissions**:
  - Read financial data (all branches)
  - Create/update expenses
  - View reports (all branches)
  - eTIMS sync & verification
  - Tax reports
- **Restrictions**: 
  - Cannot perform POS operations
  - Cannot modify inventory
  - Read-only access to most resources

## Resources & Actions

### Resources
- `products`, `inventory`, `sales`, `transactions`
- `customers`, `suppliers`
- `transfers`, `purchases`
- `financial`, `expenses`, `accounts`
- `reports`, `etims`, `settings`
- `users`, `branches`, `company`
- See `lib/rbac/permissions.ts` for complete list

### Actions
- `read`, `view`, `list`, `export`
- `create`, `update`, `delete`
- `approve`, `reject`, `void`, `refund`
- `sync`, `submit`, `retry`
- `configure`, `manage`, `invite`
- See `lib/rbac/permissions.ts` for complete list

## Security Principles

### 1. Company Isolation
- Users can **only** access data from their company
- Exception: Super Admin (all companies)
- Enforced at API and Firestore levels

### 2. Branch Isolation
- Branch-scoped roles (Manager, Cashier, Stock Clerk) can **only** access their branch
- Company Admin & Accountant can access all branches in company
- Super Admin can access all branches

### 3. Role-Based Permissions
- Each role has specific resource/action permissions
- Permissions checked at API routes and Firestore rules
- Client-side checks are for UX only

### 4. Fail Securely
- If permission check fails, deny access
- Never expose error details that leak information
- Log all access denials

### 5. Audit Everything
- Log all sensitive operations:
  - Price changes
  - Stock adjustments
  - Refunds/voids
  - User/role changes
  - Configuration changes
  - eTIMS operations

## Usage

### In API Routes

```typescript
import { requireAuth } from '@/lib/rbac/server-auth';
import { Resource, Action } from '@/lib/rbac/permissions';

export async function POST(req: NextRequest) {
  const { auth, validation } = await requireAuth(
    req,
    Resource.PRODUCTS,
    Action.CREATE,
    { requireCompanyId: true }
  );

  if (!validation.allowed) {
    return NextResponse.json({ error: validation.reason }, { status: 403 });
  }

  // ... perform operation ...
}
```

### In React Components

```typescript
import { useHasPermission } from '@/lib/rbac/guards';
import { Resource, Action } from '@/lib/rbac/permissions';

const canEdit = useHasPermission(Resource.PRODUCT, Action.UPDATE);

{canEdit && <EditButton />}
```

### Audit Logging

```typescript
import { auditPriceChange } from '@/lib/rbac/audit';

await auditPriceChange(
  userId,
  role,
  companyId,
  branchId,
  productId,
  oldPrice,
  newPrice,
  'selling'
);
```

## Offline Safety

### Cached Data Validation
- When offline, only cached data matching user's permissions is accessible
- Permission checks happen before caching
- Invalid operations are queued and validated on sync

### Sync-Time Validation
- All queued operations validated when coming online
- Operations exceeding permissions are rejected
- User notified of rejected operations

## Files

- `lib/rbac/permissions.ts` - Permission definitions and validation functions
- `lib/rbac/server-auth.ts` - Server-side authentication & authorization
- `lib/rbac/guards.tsx` - Client-side guards and hooks
- `lib/rbac/audit.ts` - Audit logging utilities
- `firestore.rules` - Database security rules
- `lib/rbac/USAGE_EXAMPLE.md` - Detailed usage examples

## Migration Notes

The old `lib/utils/permissions.ts` file is deprecated. Use the new system from `lib/rbac/permissions.ts`.

All existing functionality is preserved - the new system adds security layers without breaking changes.

## Testing Checklist

See `VALIDATION_CHECKLIST.md` for comprehensive testing guidelines.

## Compliance

This RBAC system ensures compliance with:
- Kenyan POS regulations (eTIMS context)
- Multi-tenant data isolation
- Audit trail requirements
- Access control best practices

