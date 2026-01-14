'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { CompanyMemberRole } from '@/types/membership';
import { Branch } from '@/types';
import { getMaxAssignableRole } from '@/lib/utils/permissions-backend';
import { useAuthStore } from '@/store/auth-store';
import { mapUserRoleToCompanyMemberRole } from '@/lib/utils/user-profile-with-membership';

interface InviteUserModalProps {
  open: boolean;
  onClose: () => void;
  branches: Branch[];
}

export default function InviteUserModal({ open, onClose, branches }: InviteUserModalProps) {
  const { userProfile } = useAuthStore();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<CompanyMemberRole>(CompanyMemberRole.CASHIER);
  const [branchId, setBranchId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Get available roles based on current user's permissions
  const getAvailableRoles = (): CompanyMemberRole[] => {
    if (!userProfile) return [CompanyMemberRole.CASHIER];
    
    // Map old UserRole to CompanyMemberRole for permission check
    const mappedRole = mapUserRoleToCompanyMemberRole(userProfile.role) as CompanyMemberRole;
    const currentRole = mappedRole === 'ADMIN' || userProfile.role === 'company_admin' || userProfile.role === 'super_admin'
      ? CompanyMemberRole.ADMIN
      : mappedRole === 'MANAGER' || userProfile.role === 'branch_manager'
      ? CompanyMemberRole.MANAGER
      : CompanyMemberRole.CASHIER;
    
    const allRoles = [
      CompanyMemberRole.OWNER,
      CompanyMemberRole.ADMIN,
      CompanyMemberRole.MANAGER,
      CompanyMemberRole.CASHIER,
      CompanyMemberRole.VIEWER,
    ];
    
    // For now, if user is admin, they can assign MANAGER, CASHIER, VIEWER
    if (currentRole === CompanyMemberRole.ADMIN) {
      return [CompanyMemberRole.MANAGER, CompanyMemberRole.CASHIER, CompanyMemberRole.VIEWER];
    }
    
    // For manager, they can assign CASHIER, VIEWER
    if (currentRole === CompanyMemberRole.MANAGER) {
      return [CompanyMemberRole.CASHIER, CompanyMemberRole.VIEWER];
    }
    
    // Default: only CASHIER
    return [CompanyMemberRole.CASHIER];
  };

  const availableRoles = getAvailableRoles();
  const roleLabels: Record<CompanyMemberRole, string> = {
    [CompanyMemberRole.OWNER]: 'Owner',
    [CompanyMemberRole.ADMIN]: 'Admin',
    [CompanyMemberRole.MANAGER]: 'Manager',
    [CompanyMemberRole.CASHIER]: 'Cashier',
    [CompanyMemberRole.VIEWER]: 'Viewer',
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { auth } = await import('@/lib/firebase/config');
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('You must be logged in');
      }

      const idToken = await currentUser.getIdToken();

      const response = await fetch('/api/v2/invitations/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          role,
          branchId: branchId || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send invitation');
      }

      console.log('[InviteUserModal] Invitation created successfully:', {
        invitationId: data.invitationId,
        token: data.token,
        message: data.message,
      });

      // Reset form
      setEmail('');
      setRole(CompanyMemberRole.CASHIER);
      setBranchId('');
      onClose();
    } catch (error: any) {
      setError(error.message || 'Failed to send invitation');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">Invite User</h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="user@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Role *
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as CompanyMemberRole)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              {availableRoles.map((r) => (
                <option key={r} value={r}>
                  {roleLabels[r]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Branch (Optional)
            </label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Company-wide</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Sending...' : 'Send Invitation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

