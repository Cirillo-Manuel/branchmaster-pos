'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { createUserInvitation } from '@/lib/services/users';
import { getCompanyBranches } from '@/lib/services/branches';
import { canAddUser } from '@/lib/services/subscription';
import { UserRole, Branch } from '@/types';
import AdminGuard from '@/components/admin/AdminGuard';
import { ArrowLeft, AlertCircle } from 'lucide-react';

export default function InviteUserPage() {
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [canAdd, setCanAdd] = useState<boolean | null>(null);
  const [formData, setFormData] = useState({
    email: '',
    role: UserRole.CASHIER,
    branchId: '',
  });

  useEffect(() => {
    if (userProfile?.companyId) {
      loadBranches();
    }
  }, [userProfile]);

  useEffect(() => {
    const checkLimit = async () => {
      if (companyId) {
        const allowed = await canAddUser(companyId);
        setCanAdd(allowed);
      }
    };
    checkLimit();
  }, [companyId]);

  const loadBranches = async () => {
    if (!userProfile?.companyId) return;
    try {
      const data = await getCompanyBranches(userProfile.companyId);
      setBranches(data);
    } catch (error) {
      console.error('Error loading branches:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.companyId || !userProfile?.id) return;

    try {
      setLoading(true);
      await createUserInvitation(
        formData.email,
        userProfile.companyId,
        formData.role,
        formData.branchId || undefined,
        userProfile.id
      );
      // Success - redirect to users page where they can see the invitation
      router.push('/dashboard/admin/users');
    } catch (error: any) {
      console.error('Invitation creation error:', error);
      console.error('Error details:', {
        code: error?.code,
        message: error?.message,
        stack: error?.stack,
      });
      
      // Show detailed error message
      const errorMessage = error?.message || 'Failed to send invitation';
      alert(`Error: ${errorMessage}\n\nCheck browser console (F12) for more details.`);
    } finally {
      setLoading(false);
    }
  };

  const roles = [
    { value: UserRole.CASHIER, label: 'Cashier' },
    { value: UserRole.STOCK_CLERK, label: 'Stock Clerk' },
    { value: UserRole.BRANCH_MANAGER, label: 'Branch Manager' },
    { value: UserRole.ACCOUNTANT, label: 'Accountant' },
    { value: UserRole.COMPANY_ADMIN, label: 'Company Admin' },
  ];

  return (
    <AdminGuard>
      <div className="p-6">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6"
        >
          <ArrowLeft className="w-5 h-5" />
          Back
        </button>

        <h1 className="text-2xl font-bold text-gray-900 mb-6">Invite User</h1>

        {canAdd === false && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
              <div>
                <h3 className="font-semibold text-red-900 mb-1">User Limit Reached</h3>
                <p className="text-sm text-red-800 mb-3">
                  You have reached the maximum number of users allowed by your subscription plan.
                </p>
                <button
                  onClick={() => router.push('/dashboard/admin/billing')}
                  className="text-sm font-medium text-red-900 hover:text-red-700 underline"
                >
                  Upgrade your subscription to add more users
                </button>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="user@example.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role *
                </label>
                <select
                  required
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  {roles.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Branch (Optional)
                </label>
                <select
                  value={formData.branchId}
                  onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Company-wide (No specific branch)</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-sm text-gray-500">
                  Leave empty for company admin roles. Branch-specific roles require a branch.
                </p>
              </div>
            </div>
          </div>

          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => router.back()}
              className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || canAdd === false}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Sending...' : 'Send Invitation'}
            </button>
          </div>
        </form>
      </div>
    </AdminGuard>
  );
}

