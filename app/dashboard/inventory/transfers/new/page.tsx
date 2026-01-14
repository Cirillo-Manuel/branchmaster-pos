'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getBranchInventory } from '@/lib/services/inventory';
import { getProduct, searchProducts } from '@/lib/services/products';
import { getOtherBranches, getBranch } from '@/lib/services/branches';
import { createTransfer, createDirectTransfer } from '@/lib/services/transfers';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  ArrowLeft,
  ArrowLeftRight,
  Plus,
  X,
  Search,
  Building2,
  CheckCircle2,
  Package,
  FileText,
  Barcode,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
} from 'lucide-react';
import Button from '@/components/ui/button';
import PageContainer from '@/components/layout/PageContainer';
import { useHeader } from '@/components/layout/HeaderContext';
import { Inventory, Product, Branch, TransferItem, TransferReason, TransferPriority } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface CartItem extends TransferItem {
  productName: string;
  unit: string;
  availableQuantity: number;
  unitCost?: number;
  sku?: string;
}

const TRANSFER_REASONS: { value: TransferReason; label: string; icon: string }[] = [
  { value: 'restocking', label: 'Restocking', icon: '📦' },
  { value: 'sales_transfer', label: 'Sales Transfer', icon: '🛒' },
  { value: 'emergency', label: 'Emergency', icon: '🚨' },
  { value: 'low_stock', label: 'Low Stock Alert', icon: '⚠️' },
  { value: 'excess_stock', label: 'Excess Stock', icon: '📊' },
  { value: 'damaged_goods', label: 'Damaged Goods', icon: '💔' },
  { value: 'expiry_management', label: 'Expiry Management', icon: '📅' },
  { value: 'other', label: 'Other', icon: '📝' },
];

const TRANSFER_PRIORITIES: { value: TransferPriority; label: string; color: string; bgColor: string }[] = [
  { value: 'low', label: 'Low', color: 'text-gray-700', bgColor: 'bg-gray-100' },
  { value: 'normal', label: 'Normal', color: 'text-blue-700', bgColor: 'bg-blue-100' },
  { value: 'high', label: 'High', color: 'text-orange-700', bgColor: 'bg-orange-100' },
  { value: 'urgent', label: 'Urgent', color: 'text-red-700', bgColor: 'bg-red-100' },
];

const STEPS = [
  { id: 1, title: 'Transfer Details', icon: FileText },
  { id: 2, title: 'Add Products', icon: Package },
  { id: 3, title: 'Review & Submit', icon: CheckCircle2 },
];

export default function NewTransferPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [currentStep, setCurrentStep] = useState(1);
  const [inventory, setInventory] = useState<Array<{ inventory: Inventory; product?: Product }>>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchMap, setBranchMap] = useState<Map<string, Branch>>(new Map());
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedToBranchId, setSelectedToBranchId] = useState<string>('');
  const [transferType, setTransferType] = useState<'request' | 'direct'>('request');
  const [reason, setReason] = useState<TransferReason>('restocking');
  const [reasonNotes, setReasonNotes] = useState('');
  const [priority, setPriority] = useState<TransferPriority>('normal');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [showProductSelector, setShowProductSelector] = useState(false);
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Load data
  useEffect(() => {
    const loadData = async () => {
      if (!companyId || !branchId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const [inventoryData, branchesData] = await Promise.all([
          getBranchInventory(companyId, branchId),
          getOtherBranches(companyId, branchId),
        ]);

        // Load product details
        const inventoryWithProducts = await Promise.all(
          inventoryData.map(async (inv) => {
            const product = await getProduct(inv.productId);
            return { inventory: inv, product: product || undefined };
          })
        );

        setInventory(inventoryWithProducts);
        setBranches(branchesData);
        
        // Create branch map
        const map = new Map<string, Branch>();
        branchesData.forEach(b => map.set(b.id, b));
        const currentBranch = await getBranch(branchId);
        if (currentBranch) map.set(branchId, currentBranch);
        setBranchMap(map);
        
        if (branchesData.length > 0) {
          setSelectedToBranchId(branchesData[0].id);
        }
      } catch (error) {
        console.error('Error loading data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [companyId, branchId]);

  const addToCart = useCallback((item: { inventory: Inventory; product?: Product }) => {
    if (!item.product) return;

    const product = item.product; // Store in local variable for type narrowing
    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex((c) => c.productId === item.inventory.productId);
      if (existingIndex >= 0) {
        const updated = [...prevCart];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: Math.min(updated[existingIndex].quantity + 1, item.inventory.quantity),
        };
        return updated;
      } else {
        return [
          ...prevCart,
          {
            productId: item.inventory.productId,
            quantity: 1,
            productName: product.name,
            unit: product.unit,
            availableQuantity: item.inventory.quantity,
            unitCost: product.costPrice || 0,
            sku: product.sku,
          },
        ];
      }
    });
  }, []);

  // Handle barcode search
  const handleBarcodeSearch = useCallback(async (code: string) => {
    if (!code.trim() || !companyId) return;
    
    try {
      const products = await searchProducts(companyId, code, 10);
      if (products.length > 0) {
        const product = products[0];
        const inventoryItem = inventory.find(
          inv => inv.inventory.productId === product.id && inv.inventory.quantity > 0
        );
        
        if (inventoryItem) {
          addToCart(inventoryItem);
          setBarcodeInput('');
        } else {
          alert('Product not available in current branch inventory');
        }
      } else {
        alert('Product not found');
      }
    } catch (error) {
      console.error('Error searching product:', error);
      alert('Error searching for product. Please try again.');
    }
  }, [companyId, inventory, addToCart]);

  // Filter inventory
  const filteredInventory = inventory.filter((item) => {
    if (item.inventory.quantity <= 0) return false;
    if (!item.product) return false; // Skip items without product data
    if (!debouncedSearch) return true;
    const query = debouncedSearch.toLowerCase();
    return (
      item.product.name.toLowerCase().includes(query) ||
      item.product.sku.toLowerCase().includes(query) ||
      (item.product.barcode && item.product.barcode.toLowerCase().includes(query))
    );
  });

  const updateCartItem = (productId: string, quantity: number) => {
    const item = cart.find((c) => c.productId === productId);
    if (!item) return;

    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }

    if (quantity > item.availableQuantity) {
      alert(`Available quantity is only ${item.availableQuantity}`);
      return;
    }

    setCart(cart.map((c) => (c.productId === productId ? { ...c, quantity } : c)));
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter((c) => c.productId !== productId));
  };

  const validateStep = (step: number): boolean => {
    switch (step) {
      case 1:
        return !!selectedToBranchId;
      case 2:
        return cart.length > 0;
      case 3:
        return true;
      default:
        return false;
    }
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(Math.min(currentStep + 1, 3));
    }
  };

  const handlePrevious = () => {
    setCurrentStep(Math.max(currentStep - 1, 1));
  };

  const handleSaveTransfer = async () => {
    if (!companyId || !branchId || !selectedToBranchId || !userProfile?.id) {
      alert('Please fill in all required fields');
      return;
    }

    if (cart.length === 0) {
      alert('Please add at least one item to transfer');
      return;
    }

    setIsSaving(true);
    try {
      const transferItems: TransferItem[] = cart.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      }));

      const transferData = {
        companyId,
        fromBranchId: branchId,
        toBranchId: selectedToBranchId,
        items: transferItems,
        requestedBy: userProfile.id,
        reason,
        reasonNotes: reasonNotes.trim() || undefined,
        priority,
        notes: notes.trim() || undefined,
        requiresApproval: transferType === 'request',
        stockReserved: false,
      };

      if (transferType === 'direct') {
        await createDirectTransfer(transferData, userProfile.id);
      } else {
        await createTransfer(transferData);
      }

      router.push('/dashboard/inventory/transfers');
    } catch (error: any) {
      console.error('Error creating transfer:', error);
      alert(error.message || 'Failed to create transfer. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const { setTitle, setActions } = useHeader();

  useEffect(() => {
    setTitle('Create New Transfer');
    setActions(
      <Button
        variant="outline"
        size="sm"
        onClick={() => router.push('/dashboard/inventory/transfers')}
      >
        <ArrowLeft className="w-4 h-4 mr-2" />
        Back
      </Button>
    );
    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, router]);

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalValue = cart.reduce((sum, item) => sum + (item.unitCost || 0) * item.quantity, 0);

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Transfer Information</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Transfer Type <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => setTransferType('request')}
                      className={`p-4 border-2 rounded-lg text-left transition-all ${
                        transferType === 'request'
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="font-medium text-gray-900">Transfer Request</div>
                      <div className="text-sm text-gray-500 mt-1">Requires approval before processing</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransferType('direct')}
                      className={`p-4 border-2 rounded-lg text-left transition-all ${
                        transferType === 'direct'
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="font-medium text-gray-900">Direct Transfer</div>
                      <div className="text-sm text-gray-500 mt-1">Immediate transfer without approval</div>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    To Branch <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <select
                      value={selectedToBranchId}
                      onChange={(e) => setSelectedToBranchId(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select destination branch</option>
                      {branches.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Reason for Transfer <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={reason}
                      onChange={(e) => setReason(e.target.value as TransferReason)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {TRANSFER_REASONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.icon} {r.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Priority
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TransferPriority)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {TRANSFER_PRIORITIES.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {reason === 'other' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Reason Details
                    </label>
                    <textarea
                      value={reasonNotes}
                      onChange={(e) => setReasonNotes(e.target.value)}
                      rows={2}
                      placeholder="Please specify the reason for this transfer..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Additional Notes
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    placeholder="Additional notes or instructions..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">Add Products</h3>
                <Button
                  size="sm"
                  onClick={() => setShowProductSelector(true)}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Browse Products
                </Button>
              </div>

              {/* Barcode Scanner Input */}
              <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Barcode className="w-4 h-4 inline mr-2" />
                  Scan Barcode or Enter Product Code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Scan barcode or enter product code..."
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') {
                        handleBarcodeSearch(barcodeInput);
                      }
                    }}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    autoFocus
                  />
                  <Button
                    size="sm"
                    onClick={() => handleBarcodeSearch(barcodeInput)}
                    disabled={!barcodeInput.trim()}
                  >
                    Add
                  </Button>
                </div>
              </div>

              {/* Product Search */}
              <div className="mb-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search products by name, SKU, or barcode..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Product List */}
              {isLoading ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : filteredInventory.length === 0 ? (
                <div className="text-center py-12">
                  <Package className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-500">No products available</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {filteredInventory.map((item) => {
                    const inCart = cart.find(c => c.productId === item.inventory.productId);
                    return (
                      <div
                        key={item.inventory.productId}
                        className={`flex items-center justify-between p-3 border rounded-lg transition-all ${
                          inCart
                            ? 'border-blue-300 bg-blue-50'
                            : 'border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex-1">
                          <h3 className="font-medium text-gray-900">{item.product?.name || 'Unknown'}</h3>
                          <p className="text-sm text-gray-500">
                            SKU: {item.product?.sku || 'N/A'} • Available: {item.inventory.quantity} {item.product?.unit || ''}
                          </p>
                        </div>
                        {inCart ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => updateCartItem(item.inventory.productId, inCart.quantity - 1)}
                              className="w-8 h-8 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-100"
                            >
                              -
                            </button>
                            <span className="w-12 text-center font-medium">{inCart.quantity}</span>
                            <button
                              onClick={() => updateCartItem(item.inventory.productId, inCart.quantity + 1)}
                              disabled={inCart.quantity >= item.inventory.quantity}
                              className="w-8 h-8 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-100 disabled:opacity-50"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => addToCart(item)}
                            disabled={item.inventory.quantity <= 0}
                          >
                            <Plus className="w-4 h-4 mr-1" />
                            Add
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Cart Summary */}
            {cart.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Selected Items ({totalItems})</h3>
                <div className="space-y-3">
                  {cart.map((item) => (
                    <div key={item.productId} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                      <div className="flex-1">
                        <h4 className="font-medium text-gray-900">{item.productName}</h4>
                        <p className="text-sm text-gray-500">SKU: {item.sku} • {item.unitCost ? formatCurrency(item.unitCost) : 'N/A'} per {item.unit}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => updateCartItem(item.productId, item.quantity - 1)}
                            className="w-8 h-8 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-100"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            max={item.availableQuantity}
                            value={item.quantity}
                            onChange={(e) => updateCartItem(item.productId, parseInt(e.target.value) || 1)}
                            className="w-16 px-2 py-1 text-sm border border-gray-300 rounded text-center"
                          />
                          <button
                            onClick={() => updateCartItem(item.productId, item.quantity + 1)}
                            disabled={item.quantity >= item.availableQuantity}
                            className="w-8 h-8 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-100 disabled:opacity-50"
                          >
                            +
                          </button>
                        </div>
                        <div className="text-right min-w-[100px]">
                          <div className="font-medium text-gray-900">
                            {item.unitCost ? formatCurrency(item.unitCost * item.quantity) : 'N/A'}
                          </div>
                          <div className="text-xs text-gray-500">{item.quantity} {item.unit}</div>
                        </div>
                        <button
                          onClick={() => removeFromCart(item.productId)}
                          className="text-red-600 hover:text-red-800 p-1"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">Total Items:</span>
                    <span className="font-semibold text-gray-900">{totalItems}</span>
                  </div>
                  {totalValue > 0 && (
                    <div className="flex justify-between items-center mt-2">
                      <span className="text-sm text-gray-600">Estimated Value:</span>
                      <span className="font-semibold text-gray-900">{formatCurrency(totalValue)}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Transfer Summary</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-medium text-gray-500 mb-2">Transfer Details</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Type:</span>
                        <span className="font-medium text-gray-900">
                          {transferType === 'request' ? 'Transfer Request' : 'Direct Transfer'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">From:</span>
                        <span className="font-medium text-gray-900">
                          {branchMap.get(branchId || '')?.name || branchId}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">To:</span>
                        <span className="font-medium text-gray-900">
                          {branchMap.get(selectedToBranchId)?.name || selectedToBranchId}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Reason:</span>
                        <span className="font-medium text-gray-900">
                          {TRANSFER_REASONS.find(r => r.value === reason)?.label || reason}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Priority:</span>
                        <span className={`font-medium px-2 py-1 rounded ${
                          TRANSFER_PRIORITIES.find(p => p.value === priority)?.bgColor || 'bg-gray-100'
                        } ${TRANSFER_PRIORITIES.find(p => p.value === priority)?.color || 'text-gray-700'}`}>
                          {TRANSFER_PRIORITIES.find(p => p.value === priority)?.label || priority}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-medium text-gray-500 mb-2">Items Summary</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Total Items:</span>
                        <span className="font-medium text-gray-900">{cart.length}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Total Quantity:</span>
                        <span className="font-medium text-gray-900">{totalItems}</span>
                      </div>
                      {totalValue > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-600">Estimated Value:</span>
                          <span className="font-medium text-gray-900">{formatCurrency(totalValue)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {notes && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-500 mb-2">Notes</h4>
                      <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded">{notes}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Items List */}
              <div className="mt-6 pt-6 border-t border-gray-200">
                <h4 className="text-sm font-medium text-gray-500 mb-3">Items to Transfer</h4>
                <div className="space-y-2">
                  {cart.map((item) => (
                    <div key={item.productId} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div>
                        <div className="font-medium text-gray-900">{item.productName}</div>
                        <div className="text-sm text-gray-500">SKU: {item.sku} • {item.quantity} {item.unit}</div>
                      </div>
                      {item.unitCost && (
                        <div className="text-right">
                          <div className="font-medium text-gray-900">{formatCurrency(item.unitCost * item.quantity)}</div>
                          <div className="text-xs text-gray-500">{formatCurrency(item.unitCost)} each</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {cart.length === 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5" />
                <div>
                  <h4 className="font-medium text-yellow-900">No items selected</h4>
                  <p className="text-sm text-yellow-700 mt-1">Please go back and add products to transfer.</p>
                </div>
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <PageContainer maxWidth="xl" padding="md">
      <div className="space-y-6">
        {/* Progress Steps */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              const isActive = currentStep === step.id;
              const isCompleted = currentStep > step.id;
              
              return (
                <div key={step.id} className="flex items-center flex-1">
                  <div className="flex flex-col items-center flex-1">
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all ${
                        isCompleted
                          ? 'bg-green-500 border-green-500 text-white'
                          : isActive
                          ? 'bg-blue-500 border-blue-500 text-white'
                          : 'bg-white border-gray-300 text-gray-400'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="w-6 h-6" />
                      ) : (
                        <Icon className="w-6 h-6" />
                      )}
                    </div>
                    <div className={`mt-2 text-sm font-medium ${
                      isActive ? 'text-blue-600' : isCompleted ? 'text-green-600' : 'text-gray-400'
                    }`}>
                      {step.title}
                    </div>
                  </div>
                  {index < STEPS.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-4 ${
                      isCompleted ? 'bg-green-500' : 'bg-gray-300'
                    }`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Step Content */}
        {renderStepContent()}

        {/* Navigation Buttons */}
        <div className="flex justify-between items-center bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <Button
            variant="outline"
            onClick={handlePrevious}
            disabled={currentStep === 1}
          >
            <ChevronLeft className="w-4 h-4 mr-2" />
            Previous
          </Button>

          <div className="text-sm text-gray-500">
            Step {currentStep} of {STEPS.length}
          </div>

          {currentStep < STEPS.length ? (
            <Button
              onClick={handleNext}
              disabled={!validateStep(currentStep)}
            >
              Next
              <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          ) : (
            <Button
              onClick={handleSaveTransfer}
              disabled={isSaving || cart.length === 0 || !selectedToBranchId}
            >
              <ArrowLeftRight className="w-4 h-4 mr-2" />
              {isSaving
                ? 'Creating...'
                : transferType === 'direct'
                ? 'Create Direct Transfer'
                : 'Create Transfer Request'}
            </Button>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
