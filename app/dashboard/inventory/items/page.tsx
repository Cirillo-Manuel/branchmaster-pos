'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getCompanyProducts, searchProducts, getProduct } from '@/lib/services/products';
import { getInventory, getBranchInventory } from '@/lib/services/inventory';
import { getProductLedger } from '@/lib/services/product-ledger';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { useViewLevelStore } from '@/store/view-level-store';
import { Search, Plus, Package, Edit, TrendingUp, TrendingDown, ArrowRight, ArrowLeft, Upload, RefreshCw } from 'lucide-react';
import Button from '@/components/ui/button';
import { Product, Inventory } from '@/types';
import { ProductLedgerEntry } from '@/lib/services/product-ledger';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { useHeader } from '@/components/layout/HeaderContext';

export default function ItemsPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const { viewLevel } = useViewLevelStore();
  const { setTitle, setActions } = useHeader();
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedInventory, setSelectedInventory] = useState<Inventory | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<ProductLedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [productStockMap, setProductStockMap] = useState<Record<string, number>>({});
  const debouncedSearch = useDebounce(searchQuery, 300);
  
  // Check if we're in company view (no branch selected)
  const isCompanyView = viewLevel === 'company' || !branchId;

  // Load products and stock quantities
  useEffect(() => {
    const loadProducts = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getCompanyProducts(companyId, false, 500);
        setProducts(data);
        setFilteredProducts(data);
        
        // Load stock quantities if branch is selected
        if (branchId) {
          const inventory = await getBranchInventory(companyId, branchId);
          const stockMap: Record<string, number> = {};
          inventory.forEach((inv) => {
            stockMap[inv.productId] = inv.quantity;
          });
          setProductStockMap(stockMap);
        } else {
          setProductStockMap({});
        }
      } catch (error) {
        console.error('Error loading products:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadProducts();
  }, [companyId, branchId]);

  // Filter products based on search
  useEffect(() => {
    if (!debouncedSearch) {
      setFilteredProducts(products);
      return;
    }

    const search = async () => {
      try {
        const results = await searchProducts(companyId || '', debouncedSearch, 100);
        setFilteredProducts(results);
      } catch (error) {
        console.error('Error searching products:', error);
        // Fallback to client-side filtering
        const query = debouncedSearch.toLowerCase();
        setFilteredProducts(
          products.filter(
            (p) =>
              p.name.toLowerCase().includes(query) ||
              p.sku.toLowerCase().includes(query) ||
              p.barcode?.toLowerCase().includes(query) ||
              p.description?.toLowerCase().includes(query)
          )
        );
      }
    };

    if (companyId) {
      search();
    }
  }, [debouncedSearch, companyId, products]);

  // Load product details when selected
  const loadProductDetails = useCallback(async (product: Product) => {
    if (!companyId) return;

    setIsLoadingDetails(true);
    try {
      // Get full product details
      const fullProduct = await getProduct(product.id);
      if (fullProduct) {
        setSelectedProduct(fullProduct);
      } else {
        setSelectedProduct(product);
      }

      // Only load inventory and ledger if we have a branch selected (not in company view)
      if (branchId) {
        // Get inventory for the selected branch
        const inventory = await getInventory(companyId, branchId, product.id);
        setSelectedInventory(inventory);

        // Get ledger entries for the selected branch
        const ledger = await getProductLedger(companyId, product.id, branchId, 100);
        setLedgerEntries(ledger);
      } else {
        // In company view, clear inventory and ledger
        setSelectedInventory(null);
        setLedgerEntries([]);
      }
    } catch (error) {
      console.error('Error loading product details:', error);
    } finally {
      setIsLoadingDetails(false);
    }
  }, [companyId, branchId]);

  // Auto-select first product if none selected
  useEffect(() => {
    if (!selectedProduct && filteredProducts.length > 0) {
      loadProductDetails(filteredProducts[0]);
    }
  }, [filteredProducts, selectedProduct, loadProductDetails]);

  // Reload product details when branch changes (if product is selected)
  useEffect(() => {
    if (selectedProduct && companyId) {
      loadProductDetails(selectedProduct);
    }
  }, [branchId, viewLevel]); // Reload when branch or view level changes

  // Set header title
  useEffect(() => {
    setTitle('Items');
    return () => {
      setTitle(null);
    };
  }, [setTitle]);

  return (
    <div className="h-full flex overflow-hidden">
          {/* Left Side - 30% - Items List */}
          <div className="w-[30%] flex flex-col border-r border-gray-200 bg-white">
            {/* Search */}
            <div className="p-4 border-b border-gray-200">
              <div className="flex items-center gap-3 mb-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search items..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <span className="text-sm text-gray-600 whitespace-nowrap">
                  {filteredProducts.length} items
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => router.push('/dashboard/inventory/items/new')}
                  className="flex-1"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add New
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                >
                  Select
                </Button>
              </div>
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto">
              {isLoading ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="p-8 text-center">
                  <Package className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-500">No items found</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-200">
                  {filteredProducts.map((product) => {
                    const stock = branchId ? (productStockMap[product.id] ?? 0) : null;
                    return (
                      <div
                        key={product.id}
                        onClick={() => loadProductDetails(product)}
                        className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${
                          selectedProduct?.id === product.id ? 'bg-blue-50 border-l-4 border-blue-500' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <h3 className="font-medium text-gray-900 truncate">{product.name}</h3>
                            <p className="text-sm text-gray-500 mt-1">
                              SKU: {product.sku}
                            </p>
                            {stock !== null && (
                              <p className={`text-sm font-medium mt-1 ${
                                stock < 0 ? 'text-red-600' : stock === 0 ? 'text-gray-500' : 'text-gray-700'
                              }`}>
                                {stock} in stock
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Side - 70% - Product Details */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {selectedProduct ? (
              <>
                {/* Product Details Section */}
                <div className="flex-1 overflow-y-auto p-6">
                  {isLoadingDetails ? (
                    <div className="flex justify-center py-12">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {/* Item Overview */}
                      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                        <div className="flex items-start justify-between mb-6">
                          <div>
                            <h2 className="text-2xl font-bold text-gray-900">{selectedProduct.name}</h2>
                            <p className="text-sm text-gray-500 mt-1">
                              SKU: {selectedProduct.sku} • Category: {selectedProduct.category}
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.push(`/dashboard/inventory/items/${selectedProduct.id}/edit`)}
                          >
                            <Edit className="w-4 h-4 mr-2" />
                            Edit
                          </Button>
                        </div>

                        {isCompanyView ? (
                          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                            <p className="text-sm text-blue-800">
                              <strong>Company View:</strong> Please select a branch from the branch selector to view stock information and transaction ledger for this item.
                            </p>
                          </div>
                        ) : selectedInventory ? (
                          <div className="space-y-4">
                            <div>
                              <span className="text-sm text-gray-600">Current Stock: </span>
                              <span className="text-lg font-bold text-green-600">{selectedInventory.quantity}</span>
                            </div>
                            {(() => {
                              // Calculate average purchase price from purchase transactions
                              const purchaseEntries = ledgerEntries.filter(e => e.type === 'purchase' && e.unitPrice);
                              const totalPurchaseValue = purchaseEntries.reduce((sum, e) => sum + (e.total || 0), 0);
                              const totalPurchaseQuantity = purchaseEntries.reduce((sum, e) => sum + e.quantity, 0);
                              const avgPurchasePrice = totalPurchaseQuantity > 0 ? totalPurchaseValue / totalPurchaseQuantity : selectedProduct.costPrice;
                              const estimatedProfit = selectedProduct.sellingPrice - avgPurchasePrice;
                              
                              return (
                                <>
                                  <div>
                                    <span className="text-sm text-gray-600">Avg. Purchase Price: </span>
                                    <span className="text-sm font-medium text-gray-900">{formatCurrency(avgPurchasePrice)}</span>
                                  </div>
                                  <div>
                                    <span className="text-sm text-gray-600">Sale Price: </span>
                                    <span className="text-sm font-medium text-gray-900">{formatCurrency(selectedProduct.sellingPrice)}</span>
                                  </div>
                                  <div>
                                    <span className="text-sm text-gray-600">Est. Next Sale Profit: </span>
                                    <span className="text-sm font-bold text-green-600">{formatCurrency(estimatedProfit)}</span>
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                        ) : null}
                      </div>

                      {/* Transaction History */}
                      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-4">
                          Transaction History
                          {ledgerEntries.length > 0 && (
                            <span className="text-sm font-normal text-gray-500 ml-2">
                              ({ledgerEntries.length} transactions)
                            </span>
                          )}
                        </h3>
                        {isCompanyView ? (
                          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                            <p className="text-sm text-blue-800">
                              <strong>Company View:</strong> Please select a branch from the branch selector to view transaction ledger for this item.
                            </p>
                          </div>
                        ) : ledgerEntries.length === 0 ? (
                          <p className="text-gray-500 text-center py-8">No transactions found</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                              <thead className="bg-gray-50">
                                <tr>
                                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Type
                                  </th>
                                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Ref
                                  </th>
                                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Details
                                  </th>
                                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Date
                                  </th>
                                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Quantity
                                  </th>
                                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Price/Unit
                                  </th>
                                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Running Stock
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="bg-white divide-y divide-gray-200">
                                {ledgerEntries.slice().reverse().map((entry) => {
                                  const isSale = entry.type === 'sale' || entry.type === 'transfer_out';
                                  const getDetails = () => {
                                    if (entry.type === 'sale') return 'Cash Sale';
                                    if (entry.type === 'purchase') return 'Purchase';
                                    if (entry.type === 'return') return 'Return';
                                    if (entry.type === 'transfer_in') return 'Transfer In';
                                    if (entry.type === 'transfer_out') return 'Transfer Out';
                                    if (entry.type === 'adjustment') return 'Adjustment';
                                    return entry.notes || '-';
                                  };
                                  
                                  return (
                                    <tr key={entry.id} className="hover:bg-gray-50">
                                      <td className="px-4 py-3 whitespace-nowrap">
                                        <span className="text-sm font-medium text-gray-900 capitalize">
                                          {entry.type.replace('_', ' ')}
                                        </span>
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                        {entry.reference}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                                        {getDetails()}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                        {format(entry.date.toDate(), 'MM/dd/yyyy')}
                                      </td>
                                      <td className={`px-4 py-3 whitespace-nowrap text-sm text-right font-medium ${
                                        isSale ? 'text-red-600' : 'text-gray-900'
                                      }`}>
                                        {isSale ? '-' : ''}{entry.quantity}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right text-gray-600">
                                        {entry.unitPrice ? formatCurrency(entry.unitPrice) : '-'}
                                      </td>
                                      <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                                        {entry.balance}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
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

        {/* Fixed Bottom Right Action Buttons */}
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3">
          <Button
            size="md"
            variant="outline"
            onClick={() => router.push('/dashboard/inventory/items/import')}
            className="shadow-lg"
          >
            <Upload className="w-4 h-4 mr-2" />
            Import
          </Button>
          <Button
            size="md"
            variant="outline"
            onClick={() => router.push('/dashboard/inventory/items/conversion')}
            className="shadow-lg"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Conversions
          </Button>
          <Button
            size="md"
            onClick={() => router.push('/dashboard/inventory/items/new')}
            className="shadow-lg"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add New
          </Button>
        </div>
    </div>
  );
}

