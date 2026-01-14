'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { getBranchTransactions } from '@/lib/services/pos';
import { getCustomer } from '@/lib/services/customers';
import { formatCurrency } from '@/lib/utils/format';
import { format, startOfDay, endOfDay, subDays } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Download, Users, Search } from 'lucide-react';
import Button from '@/components/ui/button';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface CustomerReport {
  customerId: string;
  customerName: string;
  transactions: number;
  revenue: number;
}

export default function SalesByCustomerPage() {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [report, setReport] = useState<{ byCustomer: CustomerReport[]; totalCustomers: number } | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [startDate, setStartDate] = useState(subDays(new Date(), 30).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 300);

  useEffect(() => {
    const loadReport = async () => {
      if (!companyId || !branchId) return;

      setIsLoading(true);
      try {
        const start = startOfDay(new Date(startDate));
        const end = endOfDay(new Date(endDate));
        const transactions = await getBranchTransactions(companyId, branchId, start, end, 1000);

        // Aggregate by customer
        const customerMap = new Map<string, CustomerReport>();

        for (const transaction of transactions) {
          const customerId = transaction.customerId || 'walk-in';
          const existing = customerMap.get(customerId) || {
            customerId,
            customerName: 'Walk-in Customer',
            transactions: 0,
            revenue: 0,
          };

          existing.transactions += 1;
          existing.revenue += transaction.total;

          if (customerId !== 'walk-in' && existing.customerName === 'Walk-in Customer') {
            const customer = await getCustomer(customerId);
            if (customer) {
              existing.customerName = customer.name;
            }
          }

          customerMap.set(customerId, existing);
        }

        const byCustomer = Array.from(customerMap.values()).sort((a, b) => b.revenue - a.revenue);

        setReport({ byCustomer, totalCustomers: byCustomer.length });
        
        // Auto-select first customer
        if (byCustomer.length > 0 && !selectedCustomer) {
          setSelectedCustomer(byCustomer[0]);
        }
      } catch (error) {
        console.error('Error loading report:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadReport();
  }, [companyId, branchId, startDate, endDate]);

  // Filter customers based on search
  const filteredCustomers = report?.byCustomer.filter((customer) => {
    if (!debouncedSearch) return true;
    const query = debouncedSearch.toLowerCase();
    return customer.customerName.toLowerCase().includes(query);
  }) || [];

  // Auto-select first customer when filtered customers change
  useEffect(() => {
    if (filteredCustomers.length > 0 && !selectedCustomer) {
      setSelectedCustomer(filteredCustomers[0]);
    } else if (filteredCustomers.length > 0 && selectedCustomer && !filteredCustomers.find(c => c.customerId === selectedCustomer.customerId)) {
      setSelectedCustomer(filteredCustomers[0]);
    }
  }, [filteredCustomers, selectedCustomer]);

  const handleExport = () => {
    // TODO: Implement export
    console.log('Exporting...');
  };

  if (!companyId || !branchId) {
    return (
      <div className="p-6">
        <div className="text-center py-12 text-gray-500">Please select a branch to view sales by customer report</div>
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-gray-50 flex overflow-hidden">
      {/* Main Content - Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side - Customers List (flexible width) */}
        <div className="w-80 min-w-[280px] max-w-[400px] flex flex-col border-r border-gray-200 bg-white flex-shrink-0">
          {/* Filters */}
          <div className="p-4 border-b border-gray-200">
            <div className="grid grid-cols-2 gap-2 mb-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 uppercase mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 uppercase mb-1">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search customers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Customers List */}
          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="p-8 text-center">
                <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500">No customers found</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {filteredCustomers.map((customer) => (
                  <div
                    key={customer.customerId}
                    onClick={() => setSelectedCustomer(customer)}
                    className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${
                      selectedCustomer?.customerId === customer.customerId ? 'bg-blue-50 border-l-4 border-blue-500' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-gray-900 truncate">{customer.customerName}</h3>
                        <p className="text-sm text-gray-500 mt-1">
                          {customer.transactions} {customer.transactions === 1 ? 'transaction' : 'transactions'}
                        </p>
                        <div className="flex items-center gap-4 mt-2">
                          <span className="text-sm font-medium text-gray-900">
                            {formatCurrency(customer.revenue)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Side - Customer Details (flexible, takes remaining space) */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {selectedCustomer ? (
            <>
              {/* Customer Details Section */}
              <div className="flex-1 overflow-y-auto p-6">
                <div className="space-y-6">
                  {/* Customer Header */}
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h2 className="text-2xl font-bold text-gray-900">{selectedCustomer.customerName}</h2>
                        <p className="text-sm text-gray-500 mt-1">
                          {selectedCustomer.customerId === 'walk-in' ? 'Walk-in Customer' : `Customer ID: ${selectedCustomer.customerId.substring(0, 12)}...`}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleExport}
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Export
                      </Button>
                    </div>

                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-6">
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">Total Transactions</label>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                          {selectedCustomer.transactions}
                        </p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">Total Revenue</label>
                        <p className="text-2xl font-bold text-blue-600 mt-1">
                          {formatCurrency(selectedCustomer.revenue)}
                        </p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">Avg per Transaction</label>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                          {formatCurrency(selectedCustomer.transactions > 0 ? selectedCustomer.revenue / selectedCustomer.transactions : 0)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Period Info */}
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Report Period</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">Start Date</label>
                        <p className="text-sm font-medium text-gray-900 mt-1">
                          {format(new Date(startDate), 'MMM dd, yyyy')}
                        </p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">End Date</label>
                        <p className="text-sm font-medium text-gray-900 mt-1">
                          {format(new Date(endDate), 'MMM dd, yyyy')}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No customer selected</h3>
                <p className="text-gray-500">Select a customer from the list to view details</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
