'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import BranchSwitcher from '@/components/layout/BranchSwitcher';
import { getSupplierPrices } from '@/lib/services/supplier-prices';
import { getProduct } from '@/lib/services/products';
import { getSuppliers } from '@/lib/services/suppliers';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Search, ArrowLeft, DollarSign, Package, Building2 } from 'lucide-react';
import Button from '@/components/ui/button';
import { SupplierProductPrice, Product, Supplier } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface SupplierPriceWithDetails extends SupplierProductPrice {
  product?: Product;
  supplier?: Supplier;
}

export default function SupplierPricesPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const [supplierPrices, setSupplierPrices] = useState<SupplierPriceWithDetails[]>([]);
  const [filteredPrices, setFilteredPrices] = useState<SupplierPriceWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('all');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Load supplier prices
  useEffect(() => {
    const loadData = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        // Load all suppliers
        const suppliersList = await getSuppliers(companyId, 200);
        setSuppliers(suppliersList);

        // Load prices for selected supplier or all
        const pricesList: SupplierPriceWithDetails[] = [];
        
        if (selectedSupplierId === 'all') {
          // Load prices for all suppliers
          for (const supplier of suppliersList) {
            const prices = await getSupplierPrices(companyId, supplier.id, 200);
            for (const price of prices) {
              const product = await getProduct(price.productId);
              pricesList.push({
                ...price,
                product: product || undefined,
                supplier: supplier,
              });
            }
          }
        } else {
          const prices = await getSupplierPrices(companyId, selectedSupplierId, 200);
          const supplier = suppliersList.find(s => s.id === selectedSupplierId);
          for (const price of prices) {
            const product = await getProduct(price.productId);
            pricesList.push({
              ...price,
              product: product || undefined,
              supplier: supplier,
            });
          }
        }

        setSupplierPrices(pricesList);
        setFilteredPrices(pricesList);
      } catch (error) {
        console.error('Error loading supplier prices:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [companyId, selectedSupplierId]);

  // Filter prices based on search
  useEffect(() => {
    if (!debouncedSearch) {
      setFilteredPrices(supplierPrices);
      return;
    }

    const query = debouncedSearch.toLowerCase();
    setFilteredPrices(
      supplierPrices.filter(
        (price) =>
          price.product?.name.toLowerCase().includes(query) ||
          price.product?.sku.toLowerCase().includes(query) ||
          price.supplier?.name.toLowerCase().includes(query)
      )
    );
  }, [debouncedSearch, supplierPrices]);

  return (
    <div className="h-screen w-screen bg-gray-50 flex overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden lg:ml-0">
        {/* Top Navigation Bar */}
        <nav className="bg-white shadow flex-shrink-0">
          <div className="w-full px-3 sm:px-4 md:px-6 lg:px-8 pl-12 lg:pl-3">
            <div className="flex justify-between items-center h-14 sm:h-16">
              <div className="flex items-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push('/dashboard/inventory/items')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                  Supplier Prices
                </h1>
              </div>
              <div className="flex items-center space-x-2 sm:space-x-4">
                <BranchSwitcher />
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto w-full py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            {/* Filters */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by product or supplier..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <select
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Suppliers</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Supplier Prices Table */}
            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : filteredPrices.length === 0 ? (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                <DollarSign className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No supplier prices found</h3>
                <p className="text-gray-500">
                  Supplier prices will appear here after purchases are made
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Product
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Supplier
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Cost Price
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Last Purchase Price
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Last Purchase Date
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {filteredPrices.map((price) => (
                        <tr key={price.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              <Package className="w-5 h-5 text-gray-400 mr-3" />
                              <div>
                                <div className="text-sm font-medium text-gray-900">
                                  {price.product?.name || 'Unknown Product'}
                                </div>
                                <div className="text-sm text-gray-500">
                                  SKU: {price.product?.sku || 'N/A'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              <Building2 className="w-5 h-5 text-gray-400 mr-3" />
                              <div className="text-sm text-gray-900">
                                {price.supplier?.name || 'Unknown Supplier'}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-gray-900">
                            {formatCurrency(price.costPrice)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-500">
                            {price.lastPurchasePrice ? formatCurrency(price.lastPurchasePrice) : 'N/A'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {price.lastPurchaseDate
                              ? format(price.lastPurchaseDate.toDate(), 'MMM dd, yyyy')
                              : 'N/A'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Summary */}
            {filteredPrices.length > 0 && (
              <div className="mt-4 bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <p className="text-sm text-gray-600">
                  Showing {filteredPrices.length} of {supplierPrices.length} supplier prices
                </p>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

