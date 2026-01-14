'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { getPurchaseReturns, PurchaseReturnListItem } from '@/lib/services/purchase-returns';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { usePageHeader, createHeaderActions } from '@/lib/hooks/usePageHeader';
import { Search, FileText, RotateCcw, Plus } from 'lucide-react';
import Button from '@/components/ui/button';
import { useRouter } from 'next/navigation';

export default function PurchaseReturnsPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [returns, setReturns] = useState<PurchaseReturnListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  usePageHeader({
    title: 'Purchase Returns',
    actions: [createHeaderActions.new('/dashboard/purchases/returns/new', 'New Return')],
  });

  useEffect(() => {
    const loadReturns = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getPurchaseReturns(companyId, branchId || undefined, 200);
        setReturns(data);
      } catch (error) {
        console.error('Error loading purchase returns:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadReturns();
  }, [companyId, branchId]);

  // Filter returns based on search query
  const filteredReturns = returns.filter((returnItem) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      returnItem.returnNumber.toLowerCase().includes(query) ||
      returnItem.originalBillNumber.toLowerCase().includes(query) ||
      returnItem.supplierName.toLowerCase().includes(query) ||
      returnItem.branchName.toLowerCase().includes(query)
    );
  });

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { label: string; className: string }> = {
      pending: { label: 'Pending', className: 'bg-yellow-100 text-yellow-800' },
      completed: { label: 'Completed', className: 'bg-green-100 text-green-800' },
      cancelled: { label: 'Cancelled', className: 'bg-red-100 text-red-800' },
    };

    const config = statusConfig[status] || statusConfig.pending;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${config.className}`}>
        {config.label}
      </span>
    );
  };

  return (
    <div className="py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          {/* Search and Filters */}
          <div className="mb-4 sm:mb-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by return number, bill number, supplier, or branch..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Returns Table */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : filteredReturns.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
              <RotateCcw className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No returns found</h3>
              <p className="text-gray-500 mb-4">
                {searchQuery
                  ? 'Try adjusting your search criteria'
                  : 'No purchase returns have been created yet'}
              </p>
              <Button onClick={() => router.push('/dashboard/purchases/returns/new')}>
                <Plus className="w-4 h-4 mr-2" />
                Create First Return
              </Button>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Return No.
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Original Bill
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Supplier
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Branch
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Return Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredReturns.map((returnItem) => (
                      <tr
                        key={returnItem.id}
                        className="hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => {
                          // TODO: Navigate to return detail page
                          console.log('View return:', returnItem.id);
                        }}
                      >
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-blue-600">
                          {returnItem.returnNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {format(returnItem.date, 'dd/MM/yyyy')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {returnItem.originalBillNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {returnItem.supplierName}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {returnItem.branchName}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm">
                          {getStatusBadge(returnItem.status)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-red-600">
                          {formatCurrency(returnItem.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Summary */}
              <div className="bg-gray-50 px-4 py-3 border-t border-gray-200">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-gray-600">
                    Showing {filteredReturns.length} of {returns.length} returns
                  </span>
                  <span className="text-gray-600">
                    Total Returns: <span className="font-medium text-red-600">
                      {formatCurrency(
                        filteredReturns.reduce((sum, returnItem) => sum + returnItem.total, 0)
                      )}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          )}
    </div>
  );
}

