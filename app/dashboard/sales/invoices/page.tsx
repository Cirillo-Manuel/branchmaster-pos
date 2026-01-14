'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { getSalesInvoices, SalesInvoiceListItem } from '@/lib/services/sales';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { TransactionStatus } from '@/types';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { usePageHeader } from '@/lib/hooks/usePageHeader';
import { Search, FileText, MessageSquare, Phone } from 'lucide-react';
import { shareInvoice } from '@/lib/utils/document-share';
import Button from '@/components/ui/button';

export default function SalesInvoicesPage() {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [invoices, setInvoices] = useState<SalesInvoiceListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  usePageHeader({ title: 'Sales Invoices' });

  useEffect(() => {
    const loadInvoices = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getSalesInvoices(companyId, branchId || undefined, 200);
        setInvoices(data);
      } catch (error) {
        console.error('Error loading sales invoices:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadInvoices();
  }, [companyId, branchId]);

  // Filter invoices based on search query
  const filteredInvoices = invoices.filter((invoice) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      invoice.invoiceNo.toLowerCase().includes(query) ||
      invoice.partyName.toLowerCase().includes(query) ||
      invoice.branchName.toLowerCase().includes(query)
    );
  });

  const getStatusBadge = (status: TransactionStatus) => {
    const statusConfig = {
      [TransactionStatus.COMPLETED]: {
        label: 'Completed',
        className: 'bg-green-100 text-green-800',
      },
      [TransactionStatus.PENDING]: {
        label: 'Pending',
        className: 'bg-yellow-100 text-yellow-800',
      },
      [TransactionStatus.VOIDED]: {
        label: 'Voided',
        className: 'bg-red-100 text-red-800',
      },
      [TransactionStatus.REFUNDED]: {
        label: 'Refunded',
        className: 'bg-gray-100 text-gray-800',
      },
      [TransactionStatus.PARTIALLY_REFUNDED]: {
        label: 'Partially Refunded',
        className: 'bg-orange-100 text-orange-800',
      },
    };

    const config = statusConfig[status] || statusConfig[TransactionStatus.PENDING];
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
                    placeholder="Search by invoice number, customer, or branch..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Invoices Table */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
              <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No invoices found</h3>
              <p className="text-gray-500">
                {searchQuery
                  ? 'Try adjusting your search criteria'
                  : 'No sales invoices have been created yet'}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto mobile-table-container">
                <table className="min-w-full divide-y divide-gray-200 mobile-table-stack">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Invoice No.
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Branch
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Party Name
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Payment Method
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Invoice Total
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Balance Due
                      </th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredInvoices.map((invoice) => (
                      <tr
                        key={invoice.id}
                        className="hover:bg-gray-50 transition-colors"
                      >
                        <td data-label="Date" className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {format(invoice.date, 'dd/MM/yyyy')}
                        </td>
                        <td data-label="Invoice No." className="px-4 py-3 whitespace-nowrap text-sm font-medium text-blue-600">
                          {invoice.invoiceNo}
                        </td>
                        <td data-label="Branch" className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {invoice.branchName}
                        </td>
                        <td data-label="Party Name" className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                          {invoice.partyName}
                        </td>
                        <td data-label="Payment Method" className="px-4 py-3 whitespace-nowrap text-sm">
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-gray-600">
                              {invoice.paymentMethod === 'mpesa' ? '📱 M-Pesa' :
                               invoice.paymentMethod === 'cash' ? '💵 Cash' :
                               invoice.paymentMethod === 'card' ? '💳 Card' :
                               invoice.paymentMethod === 'bank_transfer' ? '🏦 Bank' :
                               invoice.paymentMethod === 'credit' ? '📝 Credit' :
                               invoice.paymentMethod || 'Mixed'}
                            </span>
                            {invoice.paymentMethod === 'mpesa' && invoice.mpesaStatus && (
                              <span className={`text-xs px-1.5 py-0.5 rounded ${
                                invoice.mpesaStatus === 'completed' ? 'bg-green-100 text-green-700' :
                                invoice.mpesaStatus === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                                'bg-red-100 text-red-700'
                              }`}>
                                {invoice.mpesaStatus === 'completed' ? '✓ Paid' :
                                 invoice.mpesaStatus === 'pending' ? '⏳ Pending' :
                                 '✗ Failed'}
                              </span>
                            )}
                            {invoice.mpesaReceiptNumber && (
                              <span className="text-xs text-gray-500">
                                Receipt: {invoice.mpesaReceiptNumber}
                              </span>
                            )}
                          </div>
                        </td>
                        <td data-label="Status" className="px-4 py-3 whitespace-nowrap text-sm">
                          {getStatusBadge(invoice.status)}
                        </td>
                        <td data-label="Invoice Total" className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                          {formatCurrency(invoice.invoiceTotal)}
                        </td>
                        <td data-label="Balance Due" className="px-4 py-3 whitespace-nowrap text-sm text-right">
                          <span
                            className={
                              invoice.balanceDue > 0
                                ? 'font-medium text-orange-600'
                                : 'text-gray-500'
                            }
                          >
                            {formatCurrency(invoice.balanceDue)}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center">
                          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => shareInvoice(invoice.id, 'whatsapp', companyId!, userProfile?.id)}
                              title="Share via WhatsApp"
                            >
                              <MessageSquare className="w-4 h-4 text-green-600" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => shareInvoice(invoice.id, 'sms', companyId!)}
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
                    Showing {filteredInvoices.length} of {invoices.length} invoices
                  </span>
                  <div className="flex gap-4">
                    <span className="text-gray-600">
                      Total: <span className="font-medium text-gray-900">
                        {formatCurrency(
                          filteredInvoices.reduce((sum, inv) => sum + inv.invoiceTotal, 0)
                        )}
                      </span>
                    </span>
                    <span className="text-gray-600">
                      Balance Due: <span className="font-medium text-orange-600">
                        {formatCurrency(
                          filteredInvoices.reduce((sum, inv) => sum + inv.balanceDue, 0)
                        )}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
    </div>
  );
}

