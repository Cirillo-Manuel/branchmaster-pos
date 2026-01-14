'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getCompanyBranchStock } from '@/lib/services/branch-stock';
import { getCompanyBranches } from '@/lib/services/branches';
import { createTransfer } from '@/lib/services/transfers';
import { BranchStockItem } from '@/lib/services/branch-stock';
import { Package, Search, Plus, Minus, ArrowRight, X } from 'lucide-react';

interface TransferRequestItem {
  productId: string;
  productName: string;
  quantity: number;
  fromBranchId: string;
  fromBranchName: string;
}

export default function BranchStockPage() {
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const router = useRouter();
  const [stockData, setStockData] = useState<BranchStockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [transferItems, setTransferItems] = useState<TransferRequestItem[]>([]);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [toBranchId, setToBranchId] = useState('');
  const [branches, setBranches] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (companyId) {
      loadData();
    }
  }, [companyId]);

  const loadData = async () => {
    if (!companyId) return;
    try {
      setLoading(true);
      const [stock, branchList] = await Promise.all([
        getCompanyBranchStock(companyId),
        getCompanyBranches(companyId),
      ]);
      setStockData(stock);
      setBranches(branchList);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };

  const categories = Array.from(new Set(stockData.map(item => item.category))).sort();

  const filteredStock = stockData.filter(item => {
    const matchesSearch = 
      item.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const addToTransfer = (item: BranchStockItem, branchId: string, branchName: string) => {
    const existing = transferItems.find(
      ti => ti.productId === item.productId && ti.fromBranchId === branchId
    );

    if (existing) {
      setTransferItems(transferItems.map(ti =>
        ti.productId === item.productId && ti.fromBranchId === branchId
          ? { ...ti, quantity: ti.quantity + 1 }
          : ti
      ));
    } else {
      const branchStock = item.branchStocks.find(bs => bs.branchId === branchId);
      if (branchStock && branchStock.quantity > 0) {
        setTransferItems([...transferItems, {
          productId: item.productId,
          productName: item.productName,
          quantity: 1,
          fromBranchId: branchId,
          fromBranchName: branchName,
        }]);
      }
    }
  };

  const removeFromTransfer = (productId: string, fromBranchId: string) => {
    setTransferItems(transferItems.filter(
      ti => !(ti.productId === productId && ti.fromBranchId === fromBranchId)
    ));
  };

  const updateTransferQuantity = (productId: string, fromBranchId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromTransfer(productId, fromBranchId);
      return;
    }
    setTransferItems(transferItems.map(ti =>
      ti.productId === productId && ti.fromBranchId === fromBranchId
        ? { ...ti, quantity }
        : ti
    ));
  };

  const handleSubmitTransfer = async () => {
    if (!companyId || !toBranchId || !userProfile?.branchId || transferItems.length === 0) {
      alert('Please select a destination branch and add items to transfer');
      return;
    }

    try {
      setSubmitting(true);
      await createTransfer({
        companyId,
        fromBranchId: userProfile.branchId,
        toBranchId,
        items: transferItems.map(ti => ({
          productId: ti.productId,
          quantity: ti.quantity,
          batchIds: [],
          serialNumbers: [],
        })),
        requestedBy: userProfile.id,
        notes: `Transfer request created from Branch Stock view`,
        reason: 'restocking',
        priority: 'normal',
        requiresApproval: true,
        stockReserved: false,
      });

      alert('Transfer request created successfully!');
      setTransferItems([]);
      setShowTransferModal(false);
      setToBranchId('');
      router.push('/dashboard/inventory/transfers');
    } catch (error: any) {
      alert(error.message || 'Failed to create transfer request');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="text-center py-12 text-gray-500">Loading branch stock...</div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Branch Stock</h1>
          <p className="text-gray-600 mt-1">View stock levels across all branches</p>
        </div>
        {transferItems.length > 0 && (
          <button
            onClick={() => setShowTransferModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <ArrowRight className="w-5 h-5" />
            Create Transfer ({transferItems.length} items)
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search products..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Categories</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Transfer Items Summary */}
      {transferItems.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
          <div className="flex justify-between items-center mb-2">
            <h3 className="font-semibold text-blue-900">Items in Transfer List</h3>
            <button
              onClick={() => setTransferItems([])}
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              Clear All
            </button>
          </div>
          <div className="space-y-2">
            {transferItems.map((item, idx) => {
              const stockItem = stockData.find(si => si.productId === item.productId);
              const branchStock = stockItem?.branchStocks.find(bs => bs.branchId === item.fromBranchId);
              const maxQuantity = branchStock?.quantity || 0;

              return (
                <div key={`${item.productId}-${item.fromBranchId}`} className="flex items-center justify-between bg-white rounded p-2">
                  <div className="flex-1">
                    <span className="font-medium">{item.productName}</span>
                    <span className="text-sm text-gray-500 ml-2">from {item.fromBranchName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateTransferQuantity(item.productId, item.fromBranchId, item.quantity - 1)}
                      className="p-1 rounded hover:bg-gray-100"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max={maxQuantity}
                      value={item.quantity}
                      onChange={(e) => updateTransferQuantity(item.productId, item.fromBranchId, parseInt(e.target.value) || 1)}
                      className="w-20 px-2 py-1 border border-gray-300 rounded text-center"
                    />
                    <span className="text-sm text-gray-500">/ {maxQuantity}</span>
                    <button
                      onClick={() => updateTransferQuantity(item.productId, item.fromBranchId, item.quantity + 1)}
                      disabled={item.quantity >= maxQuantity}
                      className="p-1 rounded hover:bg-gray-100 disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => removeFromTransfer(item.productId, item.fromBranchId)}
                      className="p-1 rounded hover:bg-red-100 text-red-600 ml-2"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Stock Table */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto mobile-table-container">
          <table className="min-w-full divide-y divide-gray-200 mobile-table-stack">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Product</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKU</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                {branches.map(branch => (
                  <th key={branch.id} className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                    {branch.name}
                  </th>
                ))}
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total</th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredStock.map((item) => (
                <tr key={item.productId} className="hover:bg-gray-50">
                  <td data-label="Product" className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-gray-400" />
                      <span className="text-sm font-medium text-gray-900">{item.productName}</span>
                    </div>
                  </td>
                  <td data-label="SKU" className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.sku}</td>
                  <td data-label="Category" className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.category}</td>
                  {branches.map(branch => {
                    const branchStock = item.branchStocks.find(bs => bs.branchId === branch.id);
                    const quantity = branchStock?.quantity || 0;
                    return (
                      <td key={branch.id} data-label={branch.name} className="px-6 py-4 whitespace-nowrap text-center">
                        <div className="flex flex-col items-center">
                          <span className={`text-sm font-medium ${quantity > 0 ? 'text-gray-900' : 'text-gray-400'}`}>
                            {quantity.toLocaleString()}
                          </span>
                          {quantity > 0 && userProfile?.branchId && userProfile.branchId !== branch.id && (
                            <button
                              onClick={() => addToTransfer(item, branch.id, branch.name)}
                              className="mt-1 text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              Add
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                  <td data-label="Total" className="px-6 py-4 whitespace-nowrap text-right text-sm font-semibold text-gray-900">
                    {item.totalQuantity.toLocaleString()}
                  </td>
                  <td data-label="Actions" className="px-6 py-4 whitespace-nowrap text-center">
                    {item.totalQuantity > 0 && (
                      <button
                        onClick={() => router.push(`/dashboard/inventory/items?product=${item.productId}`)}
                        className="text-sm text-blue-600 hover:text-blue-800"
                      >
                        View Details
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transfer Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Create Transfer Request</h2>
            
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Destination Branch *
              </label>
              <select
                value={toBranchId}
                onChange={(e) => setToBranchId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select branch...</option>
                {branches
                  .filter(b => b.id !== userProfile?.branchId)
                  .map(branch => (
                    <option key={branch.id} value={branch.id}>{branch.name}</option>
                  ))}
              </select>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Items to Transfer ({transferItems.length})
              </label>
              <div className="max-h-60 overflow-y-auto border border-gray-200 rounded-lg p-2 space-y-2">
                {transferItems.map((item) => (
                  <div key={`${item.productId}-${item.fromBranchId}`} className="flex justify-between items-center text-sm">
                    <span>{item.productName} (from {item.fromBranchName})</span>
                    <span className="font-medium">Qty: {item.quantity}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowTransferModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitTransfer}
                disabled={!toBranchId || submitting}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? 'Creating...' : 'Create Transfer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

