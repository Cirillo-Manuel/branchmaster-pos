'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { getSalesQuotations, SalesQuotationListItem, convertQuotationToBill, convertQuotationToOrder } from '@/lib/services/sales-quotations';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { usePageHeader, createHeaderActions } from '@/lib/hooks/usePageHeader';
import { Search, FileText, Calendar, CheckCircle, XCircle, Receipt, ShoppingCart, Plus } from 'lucide-react';
import Button from '@/components/ui/button';
import { PaymentMethod } from '@/types';
import { useRouter } from 'next/navigation';

export default function SalesQuotationsPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [quotations, setQuotations] = useState<SalesQuotationListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [convertingId, setConvertingId] = useState<string | null>(null);

  usePageHeader({
    title: 'Sales Quotations',
    actions: [createHeaderActions.new('/dashboard/sales/quotations/new', 'New Quotation')],
  });

  useEffect(() => {
    const loadQuotations = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getSalesQuotations(companyId, branchId || undefined, 200);
        setQuotations(data);
      } catch (error) {
        console.error('Error loading sales quotations:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadQuotations();
  }, [companyId, branchId]);

  const handleConvertToBill = async (quotationId: string) => {
    if (!userProfile) {
      alert('User not authenticated');
      return;
    }

    if (!confirm('Convert this quotation to a bill? This will create a sale transaction and affect inventory.')) {
      return;
    }

    setConvertingId(quotationId);
    try {
      // For simplicity, using cash payment method. In production, you might want a dialog to select payment method
      await convertQuotationToBill(quotationId, PaymentMethod.CASH, {}, userProfile.id);
      alert('Quotation converted to bill successfully!');
      // Reload quotations
      const data = await getSalesQuotations(companyId || '', branchId || undefined, 200);
      setQuotations(data);
    } catch (error: any) {
      console.error('Error converting quotation to bill:', error);
      alert(error.message || 'Failed to convert quotation to bill');
    } finally {
      setConvertingId(null);
    }
  };

  const handleConvertToOrder = async (quotationId: string) => {
    if (!confirm('Convert this quotation to an order? This will create a sales order (does not affect inventory).')) {
      return;
    }

    setConvertingId(quotationId);
    try {
      await convertQuotationToOrder(quotationId);
      alert('Quotation converted to order successfully!');
      // Reload quotations
      const data = await getSalesQuotations(companyId || '', branchId || undefined, 200);
      setQuotations(data);
    } catch (error: any) {
      console.error('Error converting quotation to order:', error);
      alert(error.message || 'Failed to convert quotation to order');
    } finally {
      setConvertingId(null);
    }
  };

  // Filter quotations based on search query
  const filteredQuotations = quotations.filter((quotation) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      quotation.quotationNumber.toLowerCase().includes(query) ||
      quotation.customerName.toLowerCase().includes(query) ||
      quotation.branchName.toLowerCase().includes(query)
    );
  });

  const getStatusBadge = (status: string, convertedTo?: string) => {
    const statusConfig: Record<string, { label: string; className: string; icon?: any }> = {
      draft: { label: 'Draft', className: 'bg-gray-100 text-gray-800' },
      sent: { label: 'Sent', className: 'bg-blue-100 text-blue-800' },
      accepted: { label: 'Accepted', className: 'bg-green-100 text-green-800', icon: CheckCircle },
      rejected: { label: 'Rejected', className: 'bg-red-100 text-red-800', icon: XCircle },
      expired: { label: 'Expired', className: 'bg-orange-100 text-orange-800' },
      converted: { 
        label: convertedTo === 'bill' ? 'Converted to Bill' : 'Converted to Order', 
        className: 'bg-purple-100 text-purple-800' 
      },
    };

    const config = statusConfig[status] || statusConfig.draft;
    const Icon = config.icon;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1 ${config.className}`}>
        {Icon && <Icon className="w-3 h-3" />}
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
                    placeholder="Search by quotation number, customer, or branch..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Quotations Table */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : filteredQuotations.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
              <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No quotations found</h3>
              <p className="text-gray-500 mb-4">
                {searchQuery
                  ? 'Try adjusting your search criteria'
                  : 'No sales quotations have been created yet'}
              </p>
              <Button onClick={() => router.push('/dashboard/sales/quotations/new')}>
                <Plus className="w-4 h-4 mr-2" />
                Create First Quotation
              </Button>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Quotation No.
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Customer
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Branch
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Valid Until
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Total
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredQuotations.map((quotation) => (
                      <tr
                        key={quotation.id}
                        className="hover:bg-gray-50 transition-colors"
                      >
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-blue-600">
                          {quotation.quotationNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {format(quotation.date, 'dd/MM/yyyy')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {quotation.customerName}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {quotation.branchName}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {quotation.validUntil ? (
                            <div className="flex items-center gap-1">
                              <Calendar className="w-4 h-4 text-gray-400" />
                              {format(quotation.validUntil, 'dd/MM/yyyy')}
                            </div>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm">
                          {getStatusBadge(quotation.status, quotation.convertedTo)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                          {formatCurrency(quotation.total)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-right">
                          {quotation.status !== 'converted' && (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleConvertToBill(quotation.id);
                                }}
                                disabled={convertingId === quotation.id}
                                className="p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors disabled:opacity-50"
                                title="Convert to Bill"
                              >
                                <Receipt className="w-4 h-4" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleConvertToOrder(quotation.id);
                                }}
                                disabled={convertingId === quotation.id}
                                className="p-1.5 text-green-600 hover:text-green-700 hover:bg-green-50 rounded transition-colors disabled:opacity-50"
                                title="Convert to Order"
                              >
                                <ShoppingCart className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                          {quotation.status === 'converted' && (
                            <span className="text-xs text-gray-500">
                              {quotation.convertedTo === 'bill' ? 'Converted to Bill' : 'Converted to Order'}
                            </span>
                          )}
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
                    Showing {filteredQuotations.length} of {quotations.length} quotations
                  </span>
                  <span className="text-gray-600">
                    Total: <span className="font-medium text-gray-900">
                      {formatCurrency(
                        filteredQuotations.reduce((sum, q) => sum + q.total, 0)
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

