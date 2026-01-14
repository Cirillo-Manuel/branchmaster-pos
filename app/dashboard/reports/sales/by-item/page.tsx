'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { getBranchTransactions } from '@/lib/services/pos';
import { getProduct } from '@/lib/services/products';
import { formatCurrency } from '@/lib/utils/format';
import { format, startOfDay, endOfDay, subDays } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Download, Package, Search } from 'lucide-react';
import Button from '@/components/ui/button';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface ItemReport {
  productId: string;
  productName: string;
  quantity: number;
  revenue: number;
  transactions: number;
}

export default function SalesByItemPage() {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [report, setReport] = useState<{ byItem: ItemReport[]; totalItems: number } | null>(null);
  const [selectedItem, setSelectedItem] = useState<ItemReport | null>(null);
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

        // Aggregate by product
        const productMap = new Map<string, ItemReport>();

        for (const transaction of transactions) {
          for (const item of transaction.items) {
            const existing = productMap.get(item.productId) || {
              productId: item.productId,
              productName: 'Unknown',
              quantity: 0,
              revenue: 0,
              transactions: 0,
            };

            existing.quantity += item.quantity;
            existing.revenue += item.total;
            existing.transactions += 1;

            // Get product name
            if (existing.productName === 'Unknown') {
              const product = await getProduct(item.productId);
              if (product) {
                existing.productName = product.name;
              }
            }

            productMap.set(item.productId, existing);
          }
        }

        const byItem = Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue);

        setReport({ byItem, totalItems: byItem.length });
        
        // Auto-select first item
        if (byItem.length > 0 && !selectedItem) {
          setSelectedItem(byItem[0]);
        }
      } catch (error) {
        console.error('Error loading report:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadReport();
  }, [companyId, branchId, startDate, endDate]);

  // Filter items based on search
  const filteredItems = report?.byItem.filter((item) => {
    if (!debouncedSearch) return true;
    const query = debouncedSearch.toLowerCase();
    return item.productName.toLowerCase().includes(query);
  }) || [];

  // Auto-select first item when filtered items change
  useEffect(() => {
    if (filteredItems.length > 0 && !selectedItem) {
      setSelectedItem(filteredItems[0]);
    } else if (filteredItems.length > 0 && selectedItem && !filteredItems.find(i => i.productId === selectedItem.productId)) {
      setSelectedItem(filteredItems[0]);
    }
  }, [filteredItems, selectedItem]);

  const handleExport = (format: 'excel' | 'csv') => {
    // TODO: Implement export
    console.log(`Exporting to ${format}`);
  };

  if (!companyId || !branchId) {
    return (
      <div className="p-6">
        <div className="text-center py-12 text-gray-500">Please select a branch to view sales by item report</div>
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-gray-50 flex overflow-hidden">
      {/* Main Content - Split Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side - Items List (flexible width) */}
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
                placeholder="Search items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Items List */}
          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-8 text-center">
                <Package className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500">No items found</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {filteredItems.map((item) => (
                  <div
                    key={item.productId}
                    onClick={() => setSelectedItem(item)}
                    className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${
                      selectedItem?.productId === item.productId ? 'bg-blue-50 border-l-4 border-blue-500' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-gray-900 truncate">{item.productName}</h3>
                        <p className="text-sm text-gray-500 mt-1">
                          {item.quantity.toLocaleString()} sold
                        </p>
                        <div className="flex items-center gap-4 mt-2">
                          <span className="text-sm font-medium text-gray-900">
                            {formatCurrency(item.revenue)}
                          </span>
                          <span className="text-xs text-gray-500">
                            {item.transactions} transactions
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

        {/* Right Side - Item Details (flexible, takes remaining space) */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          {selectedItem ? (
            <>
              {/* Item Details Section */}
              <div className="flex-1 overflow-y-auto p-6">
                <div className="space-y-6">
                  {/* Item Header */}
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h2 className="text-2xl font-bold text-gray-900">{selectedItem.productName}</h2>
                        <p className="text-sm text-gray-500 mt-1">
                          Product ID: {selectedItem.productId.substring(0, 12)}...
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleExport('excel')}
                        >
                          <Download className="w-4 h-4 mr-2" />
                          Export Excel
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleExport('csv')}
                        >
                          <Download className="w-4 h-4 mr-2" />
                          Export CSV
                        </Button>
                      </div>
                    </div>

                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">Total Quantity</label>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                          {selectedItem.quantity.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">Total Revenue</label>
                        <p className="text-2xl font-bold text-blue-600 mt-1">
                          {formatCurrency(selectedItem.revenue)}
                        </p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">Transactions</label>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                          {selectedItem.transactions}
                        </p>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-500 uppercase">Avg per Transaction</label>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                          {formatCurrency(selectedItem.transactions > 0 ? selectedItem.revenue / selectedItem.transactions : 0)}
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
                <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No item selected</h3>
                <p className="text-gray-500">Select an item from the list to view details</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
