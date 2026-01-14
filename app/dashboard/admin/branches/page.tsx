'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getCompanyBranches, deleteBranch } from '@/lib/services/branches';
import { Branch } from '@/types';
import AdminGuard from '@/components/admin/AdminGuard';
import { Plus, Building2, Edit, Trash2, Search, Settings } from 'lucide-react';

export default function BranchesPage() {
  const { userProfile } = useAuthStore();
  const router = useRouter();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (userProfile?.companyId) {
      loadBranches();
    }
  }, [userProfile]);

  const loadBranches = async () => {
    if (!userProfile?.companyId) return;
    
    try {
      setLoading(true);
      const data = await getCompanyBranches(userProfile.companyId);
      setBranches(data);
    } catch (error) {
      console.error('Error loading branches:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (branchId: string) => {
    if (!confirm('Are you sure you want to delete this branch?')) return;

    try {
      await deleteBranch(branchId);
      await loadBranches();
    } catch (error: any) {
      alert(error.message || 'Failed to delete branch');
    }
  };

  const filteredBranches = branches.filter(
    (branch) =>
      branch.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      branch.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      branch.city.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <AdminGuard>
      <div className="p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Branches</h1>
            <p className="text-gray-600 mt-1">Manage your company branches</p>
          </div>
          <button
            onClick={() => router.push('/dashboard/admin/branches/new')}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Plus className="w-5 h-5" />
            Add Branch
          </button>
        </div>

        {/* Search */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search branches..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Branches List */}
        {loading ? (
          <div className="text-center py-12 text-gray-500">Loading branches...</div>
        ) : filteredBranches.length === 0 ? (
          <div className="text-center py-12">
            <Building2 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 mb-4">No branches found</p>
            <button
              onClick={() => router.push('/dashboard/admin/branches/new')}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Create First Branch
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredBranches.map((branch) => (
              <div
                key={branch.id}
                className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow"
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">{branch.name}</h3>
                    <p className="text-sm text-gray-500">Code: {branch.code}</p>
                  </div>
                  {!branch.isActive && (
                    <span className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded">
                      Inactive
                    </span>
                  )}
                </div>

                <div className="space-y-2 text-sm text-gray-600 mb-4">
                  <p>
                    <span className="font-medium">Address:</span> {branch.address}
                  </p>
                  <p>
                    <span className="font-medium">City:</span> {branch.city}
                  </p>
                  {branch.phone && (
                    <p>
                      <span className="font-medium">Phone:</span> {branch.phone}
                    </p>
                  )}
                  {branch.email && (
                    <p>
                      <span className="font-medium">Email:</span> {branch.email}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex gap-2">
                    <button
                      onClick={() => router.push(`/dashboard/admin/branches/${branch.id}/config`)}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-blue-300 text-blue-600 rounded-lg hover:bg-blue-50"
                    >
                      <Edit className="w-4 h-4" />
                      Configure
                    </button>
                    <button
                      onClick={() => router.push(`/dashboard/admin/branches/${branch.id}/etims`)}
                      className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-purple-300 text-purple-600 rounded-lg hover:bg-purple-50"
                    >
                      <Settings className="w-4 h-4" />
                      eTIMS
                    </button>
                  </div>
                  <button
                    onClick={() => handleDelete(branch.id)}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-red-300 text-red-600 rounded-lg hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminGuard>
  );
}

