'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getStocktakes, createStocktake, cancelStocktake } from '@/lib/services/stocktake';
import PageContainer from '@/components/layout/PageContainer';
import { useHeader } from '@/components/layout/HeaderContext';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Search, Plus, ClipboardCheck, X, Eye, AlertCircle } from 'lucide-react';
import Button from '@/components/ui/button';
import { Stocktake } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { getCompanyCategories } from '@/lib/services/categories';

export default function StocktakePage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [stocktakes, setStocktakes] = useState<Stocktake[]>([]);
  const [filteredStocktakes, setFilteredStocktakes] = useState<Stocktake[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_progress' | 'pending_approval' | 'completed' | 'rejected'>('all');
  const [showStartDialog, setShowStartDialog] = useState(false);
  const [stocktakeType, setStocktakeType] = useState<'full' | 'partial'>('full');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Load categories
  useEffect(() => {
    const loadCategories = async () => {
      if (!companyId) return;
      try {
        const data = await getCompanyCategories(companyId);
        setCategories(data);
      } catch (error) {
        console.error('Error loading categories:', error);
      }
    };
    loadCategories();
  }, [companyId]);

  // Load stocktakes
  useEffect(() => {
    const loadStocktakes = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getStocktakes(companyId, branchId || undefined, 200);
        setStocktakes(data);
        setFilteredStocktakes(data);
      } catch (error) {
        console.error('Error loading stocktakes:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadStocktakes();
  }, [companyId, branchId]);

  // Filter stocktakes
  useEffect(() => {
    let filtered = stocktakes;

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter((st) => st.status === statusFilter);
    }

    // Filter by search query
    if (debouncedSearch) {
      const query = debouncedSearch.toLowerCase();
      filtered = filtered.filter(
        (st) =>
          st.stocktakeNumber.toLowerCase().includes(query) ||
          st.notes?.toLowerCase().includes(query)
      );
    }

    setFilteredStocktakes(filtered);
  }, [debouncedSearch, statusFilter, stocktakes]);

  const handleCreateStocktake = async () => {
    if (!companyId || !branchId || !userProfile?.id) {
      alert('Missing required information');
      return;
    }

    setIsCreating(true);
    try {
      const stocktakeId = await createStocktake(companyId, branchId, userProfile.id, {
        type: stocktakeType,
        categories: stocktakeType === 'partial' ? selectedCategories : undefined,
        notes: undefined,
      });
      router.push(`/dashboard/inventory/stocktake/${stocktakeId}`);
    } catch (error: any) {
      console.error('Error creating stocktake:', error);
      alert(error.message || 'Failed to create stocktake. Please try again.');
    } finally {
      setIsCreating(false);
      setShowStartDialog(false);
    }
  };

  const handleCancelStocktake = async (stocktakeId: string) => {
    if (!confirm('Are you sure you want to cancel this stocktake?')) {
      return;
    }

    try {
      await cancelStocktake(stocktakeId);
      // Reload stocktakes
      const data = await getStocktakes(companyId || '', branchId || undefined, 200);
      setStocktakes(data);
      setFilteredStocktakes(data);
    } catch (error) {
      console.error('Error cancelling stocktake:', error);
      alert('Failed to cancel stocktake. Please try again.');
    }
  };

  const getStatusBadge = (status: Stocktake['status']) => {
    const styles = {
      in_progress: 'bg-blue-100 text-blue-800',
      pending_approval: 'bg-yellow-100 text-yellow-800',
      completed: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
    };

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status]}`}>
        {status.replace('_', ' ').toUpperCase()}
      </span>
    );
  };

  // Set header title and actions
  useEffect(() => {
    setTitle('Stocktake');
    setActions(
      <Button
        size="sm"
        onClick={() => setShowStartDialog(true)}
        disabled={isCreating || !branchId}
      >
        <Plus className="w-4 h-4 mr-2" />
        {isCreating ? 'Creating...' : 'New Stocktake'}
      </Button>
    );

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, isCreating, branchId]);

  return (
    <PageContainer maxWidth="xl" padding="md">
      <div className="space-y-6">
        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by stocktake number or notes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Status</option>
                  <option value="in_progress">In Progress</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="completed">Completed</option>
                  <option value="rejected">Rejected</option>
                </select>
          </div>
        </div>

        {/* Stocktakes List */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        ) : filteredStocktakes.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                <ClipboardCheck className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No stocktakes found</h3>
                <p className="text-gray-500 mb-4">
                  {statusFilter === 'all'
                    ? 'Create a new stocktake to get started'
                    : 'No stocktakes match your criteria'}
                </p>
                {statusFilter === 'all' && (
                  <Button onClick={handleCreateStocktake} disabled={!branchId}>
                    <Plus className="w-4 h-4 mr-2" />
                    Create First Stocktake
                  </Button>
                )}
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Stocktake Number
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Started
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Completed
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Notes
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {filteredStocktakes.map((stocktake) => (
                        <tr key={stocktake.id} className="hover:bg-gray-50">
                          <td data-label="Stocktake Number" className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-medium text-gray-900">
                              {stocktake.stocktakeNumber}
                            </div>
                          </td>
                          <td data-label="Status" className="px-6 py-4 whitespace-nowrap">
                            {getStatusBadge(stocktake.status)}
                          </td>
                          <td data-label="Started" className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {format(stocktake.startDate.toDate(), 'MMM dd, yyyy HH:mm')}
                          </td>
                          <td data-label="Completed" className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {stocktake.completedAt
                              ? format(stocktake.completedAt.toDate(), 'MMM dd, yyyy HH:mm')
                              : '-'}
                          </td>
                          <td data-label="Notes" className="px-6 py-4 text-sm text-gray-500">
                            {stocktake.notes || '-'}
                          </td>
                          <td data-label="Actions" className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => router.push(`/dashboard/inventory/stocktake/${stocktake.id}`)}
                              >
                                <Eye className="w-4 h-4 mr-1" />
                                View
                              </Button>
                              {stocktake.status === 'in_progress' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleCancelStocktake(stocktake.id)}
                                  className="text-red-600 border-red-300 hover:bg-red-50"
                                >
                                  <X className="w-4 h-4 mr-1" />
                                  Cancel
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
          </div>
        </div>
        )}

        {/* Summary */}
        {filteredStocktakes.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <p className="text-sm text-gray-600">
              Showing {filteredStocktakes.length} of {stocktakes.length} stocktakes
            </p>
          </div>
        )}
      </div>
    </PageContainer>
  );
}


