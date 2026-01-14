'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { getSalesOrders, SalesOrderListItem } from '@/lib/services/sales-orders';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { usePageHeader, createHeaderActions } from '@/lib/hooks/usePageHeader';
import { Search, FileText, Calendar, Plus, MessageSquare, Phone } from 'lucide-react';
import { shareSalesOrder } from '@/lib/utils/document-share';
import Button from '@/components/ui/button';
import { useRouter } from 'next/navigation';

export default function SalesOrdersPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [orders, setOrders] = useState<SalesOrderListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  usePageHeader({
    title: 'Sales Orders',
    actions: [createHeaderActions.new('/dashboard/sales/orders/new', 'New Order')],
  });

  useEffect(() => {
    const loadOrders = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getSalesOrders(companyId, branchId || undefined, 200);
        setOrders(data);
      } catch (error) {
        console.error('Error loading sales orders:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadOrders();
  }, [companyId, branchId]);

  // Filter orders based on search query
  const filteredOrders = orders.filter((order) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      order.orderNumber.toLowerCase().includes(query) ||
      order.customerName.toLowerCase().includes(query) ||
      order.branchName.toLowerCase().includes(query)
    );
  });

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { label: string; className: string }> = {
      draft: { label: 'Draft', className: 'bg-gray-100 text-gray-800' },
      confirmed: { label: 'Confirmed', className: 'bg-blue-100 text-blue-800' },
      delivered: { label: 'Delivered', className: 'bg-green-100 text-green-800' },
      cancelled: { label: 'Cancelled', className: 'bg-red-100 text-red-800' },
    };

    const config = statusConfig[status] || statusConfig.draft;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${config.className}`}>
        {config.label}
      </span>
    );
  };

  const getPaymentStatusBadge = (status: string) => {
    const statusConfig: Record<string, { label: string; className: string }> = {
      pending: { label: 'Pending', className: 'bg-yellow-100 text-yellow-800' },
      partial: { label: 'Partial', className: 'bg-orange-100 text-orange-800' },
      paid: { label: 'Paid', className: 'bg-green-100 text-green-800' },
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
                    placeholder="Search by order number, customer, or branch..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Orders Table */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
              <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No orders found</h3>
              <p className="text-gray-500 mb-4">
                {searchQuery
                  ? 'Try adjusting your search criteria'
                  : 'No sales orders have been created yet'}
              </p>
              <Button onClick={() => router.push('/dashboard/sales/orders/new')}>
                <Plus className="w-4 h-4 mr-2" />
                Create First Order
              </Button>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto mobile-table-container">
                <table className="min-w-full divide-y divide-gray-200 mobile-table-stack">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Order No.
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
                        Status
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Payment Status
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Delivery Date
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Total
                      </th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredOrders.map((order) => (
                      <tr
                        key={order.id}
                        className="hover:bg-gray-50 transition-colors"
                      >
                        <td data-label="Order No." className="px-4 py-3 whitespace-nowrap text-sm font-medium text-blue-600">
                          {order.orderNumber}
                        </td>
                        <td data-label="Date" className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {format(order.date, 'dd/MM/yyyy')}
                        </td>
                        <td data-label="Customer" className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {order.customerName}
                        </td>
                        <td data-label="Branch" className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {order.branchName}
                        </td>
                        <td data-label="Status" className="px-4 py-3 whitespace-nowrap text-sm">
                          {getStatusBadge(order.status)}
                        </td>
                        <td data-label="Payment" className="px-4 py-3 whitespace-nowrap text-sm">
                          {getPaymentStatusBadge(order.paymentStatus)}
                        </td>
                        <td data-label="Delivery Date" className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {order.deliveryDate ? (
                            <div className="flex items-center gap-1">
                              <Calendar className="w-4 h-4 text-gray-400" />
                              {format(order.deliveryDate, 'dd/MM/yyyy')}
                            </div>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td data-label="Total" className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                          {formatCurrency(order.total)}
                        </td>
                        <td data-label="Actions" className="px-4 py-3 whitespace-nowrap text-sm text-center">
                          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => shareSalesOrder(order.id, 'whatsapp', companyId!, userProfile?.id)}
                              title="Share via WhatsApp"
                            >
                              <MessageSquare className="w-4 h-4 text-green-600" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => shareSalesOrder(order.id, 'sms', companyId!)}
                              title="Share via SMS"
                            >
                              <Phone className="w-4 h-4 text-blue-600" />
                            </Button>
                          </div>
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
                    Showing {filteredOrders.length} of {orders.length} orders
                  </span>
                  <span className="text-gray-600">
                    Total: <span className="font-medium text-gray-900">
                      {formatCurrency(
                        filteredOrders.reduce((sum, order) => sum + order.total, 0)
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

