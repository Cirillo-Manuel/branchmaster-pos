'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import {
  getStocktake,
  getStocktakeItems,
  updateStocktakeItem,
  submitStocktakeForApproval,
  approveStocktake,
  addPendingItemToStocktake,
  updatePendingItemData,
  approvePendingItem,
  rejectPendingItem,
} from '@/lib/services/stocktake';
import AddPendingItemModal from '@/components/stocktake/AddPendingItemModal';
import PendingItemEditModal from '@/components/stocktake/PendingItemEditModal';
import { getProduct } from '@/lib/services/products';
import { updateDoc, doc, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  ArrowLeft,
  Save,
  CheckCircle,
  AlertCircle,
  Search,
  TrendingUp,
  TrendingDown,
  Minus,
  Plus,
  Edit,
} from 'lucide-react';
import Button from '@/components/ui/button';
import { Stocktake, StocktakeItem, Product, UserRole } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface StocktakeItemWithProduct extends StocktakeItem {
  product?: Product;
}

export default function StocktakeDetailPage() {
  const router = useRouter();
  const params = useParams();
  const stocktakeId = params.id as string;
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [stocktake, setStocktake] = useState<Stocktake | null>(null);
  const [items, setItems] = useState<StocktakeItemWithProduct[]>([]);
  const [filteredItems, setFilteredItems] = useState<StocktakeItemWithProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [varianceFilter, setVarianceFilter] = useState<'all' | 'variance' | 'no_variance'>('all');
  const [pendingUpdates, setPendingUpdates] = useState<Map<string, number>>(new Map());
  const [countedItemIds, setCountedItemIds] = useState<Set<string>>(new Set());
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const debouncedSearch = useDebounce(searchQuery, 300);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [showEditPendingModal, setShowEditPendingModal] = useState(false);
  const [selectedPendingItem, setSelectedPendingItem] = useState<StocktakeItem | null>(null);
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [isSavingPending, setIsSavingPending] = useState(false);
  const [isApprovingPending, setIsApprovingPending] = useState(false);

  // Check if user is admin
  const isAdmin = userProfile?.role === UserRole.COMPANY_ADMIN || userProfile?.role === UserRole.SUPER_ADMIN;

  // Load stocktake and items
  useEffect(() => {
    const loadData = async () => {
      if (!stocktakeId) return;

      setIsLoading(true);
      try {
        const [stocktakeData, itemsData] = await Promise.all([
          getStocktake(stocktakeId),
          getStocktakeItems(stocktakeId),
        ]);

        if (!stocktakeData) {
          alert('Stocktake not found');
          router.push('/dashboard/inventory/stocktake');
          return;
        }

        setStocktake(stocktakeData);

        // Load product details for each item (skip for pending items)
        const itemsWithProducts: StocktakeItemWithProduct[] = await Promise.all(
          itemsData.map(async (item) => {
            if (item.isPending || !item.productId) {
              return {
                ...item,
                product: undefined,
              };
            }
            const product = await getProduct(item.productId);
            return {
              ...item,
              product: product || undefined,
            };
          })
        );

        setItems(itemsWithProducts);
        setFilteredItems(itemsWithProducts);
        
        // Initialize counted items set - items that have been modified from expected
        const modifiedItems = new Set<string>();
        itemsWithProducts.forEach((item) => {
          if (item.countedQuantity !== item.expectedQuantity) {
            modifiedItems.add(item.id);
          }
        });
        setCountedItemIds(modifiedItems);
      } catch (error) {
        console.error('Error loading stocktake:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [stocktakeId, router]);

  // Filter items
  useEffect(() => {
    let filtered = items;

    // Exclude pending items from main list (they're shown separately)
    filtered = filtered.filter((item) => !item.isPending || item.pendingStatus !== 'pending');

    // Filter by search
    if (debouncedSearch) {
      const query = debouncedSearch.toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.productName.toLowerCase().includes(query) ||
          item.product?.name.toLowerCase().includes(query) ||
          item.product?.sku.toLowerCase().includes(query)
      );
    }

    // Filter by variance
    if (varianceFilter === 'variance') {
      filtered = filtered.filter((item) => item.variance !== 0);
    } else if (varianceFilter === 'no_variance') {
      filtered = filtered.filter((item) => item.variance === 0);
    }

    setFilteredItems(filtered);
  }, [debouncedSearch, varianceFilter, items]);

  // Auto-save debounced updates
  useEffect(() => {
    if (pendingUpdates.size === 0 || stocktake?.status !== 'in_progress') return;

    // Clear existing timeout
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    // Set new timeout for debounced save
    saveTimeoutRef.current = setTimeout(async () => {
      setIsSaving(true);
      try {
        for (const [itemId, countedQuantity] of pendingUpdates.entries()) {
          await updateStocktakeItem(stocktakeId, itemId, countedQuantity);
        }
        setPendingUpdates(new Map());
      } catch (error) {
        console.error('Error auto-saving counts:', error);
      } finally {
        setIsSaving(false);
      }
    }, 1000); // 1 second debounce

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [pendingUpdates, stocktakeId, stocktake?.status]);

  const handleUpdateCount = (itemId: string, countedQuantity: number) => {
    // Update local state immediately for better UX
    setItems((prevItems) =>
      prevItems.map((item) =>
        item.id === itemId
          ? {
              ...item,
              countedQuantity,
              variance: countedQuantity - item.expectedQuantity,
            }
          : item
      )
    );

    // Mark item as counted
    setCountedItemIds((prev) => new Set(prev).add(itemId));

    // Queue for debounced auto-save
    if (stocktake?.status === 'in_progress') {
      setPendingUpdates((prev) => {
        const updated = new Map(prev);
        updated.set(itemId, countedQuantity);
        return updated;
      });
    }
  };

  const handleSubmitForApproval = async () => {
    if (!confirm('Submit this stocktake for approval? You will not be able to make further changes.')) {
      return;
    }

    setIsCompleting(true);
    try {
      await submitStocktakeForApproval(stocktakeId);
      const updated = await getStocktake(stocktakeId);
      if (updated) setStocktake(updated);
      alert('Stocktake submitted for approval successfully!');
    } catch (error) {
      console.error('Error submitting stocktake:', error);
      alert('Failed to submit stocktake. Please try again.');
    } finally {
      setIsCompleting(false);
    }
  };

  const handleApproveStocktake = async () => {
    if (!userProfile?.id) return;

    if (!confirm('Approve and finalize this stocktake? This will apply all adjustments to inventory.')) {
      return;
    }

    setIsCompleting(true);
    try {
      await approveStocktake(stocktakeId, userProfile.id);
      const updated = await getStocktake(stocktakeId);
      if (updated) setStocktake(updated);
      alert('Stocktake approved and finalized successfully!');
    } catch (error: any) {
      console.error('Error approving stocktake:', error);
      alert(error.message || 'Failed to approve stocktake. Please try again.');
    } finally {
      setIsCompleting(false);
    }
  };

  // Pending item handlers
  const handleAddPendingItem = async (name: string, quantity: number, notes?: string) => {
    if (!userProfile?.id) {
      throw new Error('User not authenticated');
    }

    setIsAddingItem(true);
    try {
      await addPendingItemToStocktake(stocktakeId, name, quantity, userProfile.id, notes);
      // Reload items
      const itemsData = await getStocktakeItems(stocktakeId);
      const itemsWithProducts: StocktakeItemWithProduct[] = await Promise.all(
        itemsData.map(async (item) => {
          if (item.isPending || !item.productId) {
            return { ...item, product: undefined };
          }
          const product = await getProduct(item.productId);
          return { ...item, product: product || undefined };
        })
      );
      setItems(itemsWithProducts);
      setFilteredItems(itemsWithProducts);
    } catch (error: any) {
      throw error;
    } finally {
      setIsAddingItem(false);
    }
  };

  const handleSavePendingItem = async (
    itemId: string,
    data: StocktakeItem['pendingProductData'],
    quantity: number
  ) => {
    setIsSavingPending(true);
    try {
      await updatePendingItemData(stocktakeId, itemId, data, quantity);
      // Reload items
      const itemsData = await getStocktakeItems(stocktakeId);
      const itemsWithProducts: StocktakeItemWithProduct[] = await Promise.all(
        itemsData.map(async (item) => {
          if (item.isPending || !item.productId) {
            return { ...item, product: undefined };
          }
          const product = await getProduct(item.productId);
          return { ...item, product: product || undefined };
        })
      );
      setItems(itemsWithProducts);
      setFilteredItems(itemsWithProducts);
    } catch (error: any) {
      throw error;
    } finally {
      setIsSavingPending(false);
    }
  };

  const handleApprovePendingItem = async (itemId: string) => {
    if (!userProfile?.id) {
      throw new Error('User not authenticated');
    }

    setIsApprovingPending(true);
    try {
      await approvePendingItem(stocktakeId, itemId, userProfile.id);
      // Reload items
      const itemsData = await getStocktakeItems(stocktakeId);
      const itemsWithProducts: StocktakeItemWithProduct[] = await Promise.all(
        itemsData.map(async (item) => {
          if (item.isPending || !item.productId) {
            return { ...item, product: undefined };
          }
          const product = await getProduct(item.productId);
          return { ...item, product: product || undefined };
        })
      );
      setItems(itemsWithProducts);
      setFilteredItems(itemsWithProducts);
    } catch (error: any) {
      throw error;
    } finally {
      setIsApprovingPending(false);
    }
  };

  const handleRejectPendingItem = async (itemId: string) => {
    if (!userProfile?.id) {
      throw new Error('User not authenticated');
    }

    try {
      await rejectPendingItem(stocktakeId, itemId, userProfile.id);
      // Reload items
      const itemsData = await getStocktakeItems(stocktakeId);
      const itemsWithProducts: StocktakeItemWithProduct[] = await Promise.all(
        itemsData.map(async (item) => {
          if (item.isPending || !item.productId) {
            return { ...item, product: undefined };
          }
          const product = await getProduct(item.productId);
          return { ...item, product: product || undefined };
        })
      );
      setItems(itemsWithProducts);
      setFilteredItems(itemsWithProducts);
    } catch (error: any) {
      throw error;
    }
  };

  const handleRejectStocktake = async () => {
    if (!userProfile?.id) return;

    if (!confirm('Reject this stocktake? It will be returned to in-progress status for corrections.')) {
      return;
    }

    setIsCompleting(true);
    try {
      // Reject should change status back to in_progress, not rejected
      await updateDoc(doc(db, 'stocktakes', stocktakeId), {
        status: 'in_progress',
        updatedAt: Timestamp.now(),
      });
      const updated = await getStocktake(stocktakeId);
      if (updated) setStocktake(updated);
      alert('Stocktake rejected. You can now make corrections.');
    } catch (error) {
      console.error('Error rejecting stocktake:', error);
      alert('Failed to reject stocktake. Please try again.');
    } finally {
      setIsCompleting(false);
    }
  };

  const itemsWithVariance = items.filter((item) => item.variance !== 0).length;
  const totalVarianceCount = items.reduce((sum, item) => sum + Math.abs(item.variance), 0);
  // Count items that have been explicitly counted (user has interacted with the field)
  const countedItems = countedItemIds.size;
  const progressPercentage = items.length > 0 ? (countedItems / items.length) * 100 : 0;

  if (isLoading) {
    return (
      <div className="h-screen w-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!stocktake) {
    return null;
  }

  return (
    <>
    <div className="h-full w-full bg-gray-50 flex flex-col">
      {/* Top Navigation Bar */}
      <nav className="bg-white shadow flex-shrink-0">
        <div className="w-full px-3 sm:px-4 md:px-6 lg:px-8">
            <div className="flex justify-between items-center h-14 sm:h-16">
              <div className="flex items-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push('/dashboard/inventory/stocktake')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <div>
                  <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                    {stocktake.stocktakeNumber}
                  </h1>
                  <p className="text-xs text-gray-500">
                    {stocktake.status.replace('_', ' ').toUpperCase()}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2 sm:space-x-4">
                {stocktake.status === 'in_progress' && (
                  <Button
                    size="sm"
                    onClick={handleSubmitForApproval}
                    disabled={isCompleting}
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />
                    {isCompleting ? 'Submitting...' : 'Submit for Approval'}
                  </Button>
                )}
                {stocktake.status === 'pending_approval' && userProfile && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleRejectStocktake}
                      disabled={isCompleting}
                      className="text-red-600 border-red-300 hover:bg-red-50"
                    >
                      <AlertCircle className="w-4 h-4 mr-2" />
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleApproveStocktake}
                      disabled={isCompleting}
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      {isCompleting ? 'Approving...' : 'Approve & Finalize'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto w-full py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <p className="text-sm text-gray-500">Total Items</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{items.length}</p>
              </div>
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <p className="text-sm text-gray-500">Items with Variance</p>
                <p className="text-2xl font-bold text-orange-600 mt-1">{itemsWithVariance}</p>
              </div>
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <p className="text-sm text-gray-500">Total Variance Units</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {totalVarianceCount.toLocaleString()}
                </p>
              </div>
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                <p className="text-sm text-gray-500">Status</p>
                <p className="text-lg font-semibold text-gray-900 mt-1">
                  {stocktake.status.replace('_', ' ').toUpperCase()}
                </p>
              </div>
            </div>

            {/* Progress Bar */}
            {stocktake.status === 'in_progress' && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700">Counting Progress</span>
                  <span className="text-sm text-gray-500">
                    {countedItems} of {items.length} items counted
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-blue-600 h-3 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(progressPercentage, 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Pending Items Section */}
            {items.filter((item) => item.isPending && item.pendingStatus === 'pending').length > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg shadow-sm p-6 mb-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 text-yellow-600" />
                      Pending Items ({items.filter((item) => item.isPending && item.pendingStatus === 'pending').length})
                    </h3>
                    <p className="text-sm text-gray-600 mt-1">
                      New items found during stocktake. {isAdmin ? 'Review and approve to add to inventory.' : 'Waiting for admin approval.'}
                    </p>
                  </div>
                </div>
                <div className="space-y-3">
                  {items
                    .filter((item) => item.isPending && item.pendingStatus === 'pending')
                    .map((item) => (
                      <div
                        key={item.id}
                        className="bg-white rounded-lg border border-yellow-200 p-4 flex items-center justify-between"
                      >
                        <div className="flex-1">
                          <div className="font-medium text-gray-900">{item.productName}</div>
                          <div className="text-sm text-gray-500 mt-1">
                            Quantity: {item.countedQuantity} {item.pendingProductData?.unit || 'pcs'}
                            {item.pendingProductData?.category && ` • Category: ${item.pendingProductData.category}`}
                            {item.pendingProductData?.costPrice && ` • Cost: ${formatCurrency(item.pendingProductData.costPrice)}`}
                            {item.pendingProductData?.sellingPrice && ` • Selling: ${formatCurrency(item.pendingProductData.sellingPrice)}`}
                          </div>
                          {item.notes && <div className="text-sm text-gray-500 mt-1">Notes: {item.notes}</div>}
                        </div>
                        <div className="flex gap-2 ml-4">
                          {isAdmin && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedPendingItem(item);
                                  setShowEditPendingModal(true);
                                }}
                              >
                                <Edit className="w-4 h-4 mr-1" />
                                {item.pendingProductData?.costPrice ? 'Edit' : 'Add Details'}
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Filters and Add Button */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search items..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <select
                  value={varianceFilter}
                  onChange={(e) => setVarianceFilter(e.target.value as any)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Items</option>
                  <option value="variance">With Variance</option>
                  <option value="no_variance">No Variance</option>
                </select>
                {stocktake.status === 'in_progress' && (
                  <Button
                    onClick={() => setShowAddItemModal(true)}
                    variant="outline"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add New Item
                  </Button>
                )}
              </div>
            </div>

            {/* Items Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Product
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Expected Qty
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Counted Qty
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Variance
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredItems.filter((item) => !item.isPending || item.pendingStatus !== 'pending').map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {item.product?.name || 'Unknown Product'}
                            </div>
                            <div className="text-sm text-gray-500">
                              SKU: {item.product?.sku || 'N/A'}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm text-gray-900">
                          {item.expectedQuantity.toLocaleString()} {item.product?.unit || ''}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {stocktake.status === 'completed' || stocktake.status === 'pending_approval' ? (
                            <span className="text-sm font-medium text-gray-900">
                              {item.countedQuantity.toLocaleString()} {item.product?.unit || ''}
                            </span>
                          ) : (
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              step="0.01"
                              value={item.countedQuantity}
                              onChange={(e) => {
                                const newCount = parseFloat(e.target.value) || 0;
                                handleUpdateCount(item.id, newCount);
                              }}
                              className="w-24 px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-right"
                            />
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-1">
                            {item.variance > 0 ? (
                              <TrendingUp className="w-4 h-4 text-red-600" />
                            ) : item.variance < 0 ? (
                              <TrendingDown className="w-4 h-4 text-green-600" />
                            ) : (
                              <Minus className="w-4 h-4 text-gray-400" />
                            )}
                            <span
                              className={`text-sm font-medium ${
                                item.variance > 0
                                  ? 'text-red-600'
                                  : item.variance < 0
                                  ? 'text-green-600'
                                  : 'text-gray-600'
                              }`}
                            >
                              {item.variance > 0 ? '+' : ''}
                              {item.variance.toLocaleString()} {item.product?.unit || ''}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Modals */}
      <AddPendingItemModal
        open={showAddItemModal}
        onClose={() => setShowAddItemModal(false)}
        onAdd={handleAddPendingItem}
        isAdding={isAddingItem}
      />

      <PendingItemEditModal
        open={showEditPendingModal}
        onClose={() => {
          setShowEditPendingModal(false);
          setSelectedPendingItem(null);
        }}
        item={selectedPendingItem}
        companyId={companyId || ''}
        onSave={handleSavePendingItem}
        onApprove={handleApprovePendingItem}
        onReject={handleRejectPendingItem}
        isSaving={isSavingPending}
        isApproving={isApprovingPending}
        canApprove={isAdmin}
      />
    </>
  );
}


