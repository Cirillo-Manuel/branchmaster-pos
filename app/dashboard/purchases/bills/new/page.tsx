'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import { searchProducts } from '@/lib/services/products';
import { searchSuppliers } from '@/lib/services/suppliers';
import { createPurchaseBill } from '@/lib/services/purchase-bills';
import { getProduct } from '@/lib/services/products';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Search, X, Plus, Minus, Trash2, Save, ArrowLeft, Calendar, AlertCircle } from 'lucide-react';
import Button from '@/components/ui/button';
import { Product, Supplier, PurchaseBillItem, PaymentMethod, TaxType } from '@/types';
import { Timestamp } from 'firebase/firestore';
import { PAYMENT_METHODS } from '@/lib/utils/constants';

interface CartItem extends PurchaseBillItem {
  productName: string;
  unit: string;
}

export default function NewPurchaseBillPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [isSaving, setIsSaving] = useState(false);

  // Search states
  const [itemSearchQuery, setItemSearchQuery] = useState('');
  const [supplierSearchQuery, setSupplierSearchQuery] = useState('');
  const [itemSearchResults, setItemSearchResults] = useState<Product[]>([]);
  const [supplierSearchResults, setSupplierSearchResults] = useState<Supplier[]>([]);
  const [showItemResults, setShowItemResults] = useState(false);
  const [showSupplierResults, setShowSupplierResults] = useState(false);

  // Bill states
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');

  // Debounced search for items
  useEffect(() => {
    if (!companyId || !itemSearchQuery.trim()) {
      setItemSearchResults([]);
      setShowItemResults(false);
      return;
    }

    const timeoutId = setTimeout(async () => {
      try {
        const results = await searchProducts(companyId, itemSearchQuery, 10);
        setItemSearchResults(results);
        setShowItemResults(true);
      } catch (error) {
        console.error('Error searching products:', error);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [itemSearchQuery, companyId]);

  // Debounced search for suppliers
  useEffect(() => {
    if (!companyId || !supplierSearchQuery.trim()) {
      setSupplierSearchResults([]);
      setShowSupplierResults(false);
      return;
    }

    const timeoutId = setTimeout(async () => {
      try {
        const results = await searchSuppliers(companyId, supplierSearchQuery, 10);
        setSupplierSearchResults(results);
        setShowSupplierResults(true);
      } catch (error) {
        console.error('Error searching suppliers:', error);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [supplierSearchQuery, companyId]);

  const handleAddItem = async (product: Product) => {
    try {
      const fullProduct = await getProduct(product.id);
      if (!fullProduct) return;

      const cartItem: CartItem = {
        productId: product.id,
        productName: product.name,
        quantity: 1,
        unitCost: product.costPrice || 0,
        unit: product.unit || 'pcs',
        taxRate: product.taxType === TaxType.VAT_16 ? 0.16 : 0,
        taxAmount: 0,
        discountAmount: 0,
        total: product.costPrice || 0,
      };

      setCart((prev) => {
        const existingIndex = prev.findIndex((item) => item.productId === product.id);
        if (existingIndex >= 0) {
          const updated = [...prev];
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: updated[existingIndex].quantity + 1,
          };
          // Recalculate totals
          const subtotal = updated[existingIndex].quantity * updated[existingIndex].unitCost;
          updated[existingIndex].taxAmount = subtotal * updated[existingIndex].taxRate;
          updated[existingIndex].total = subtotal + updated[existingIndex].taxAmount - updated[existingIndex].discountAmount;
          return updated;
        }
        return [...prev, cartItem];
      });

      setItemSearchQuery('');
      setShowItemResults(false);
    } catch (error) {
      console.error('Error adding item:', error);
    }
  };

  const handleRemoveItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleUpdateQuantity = (productId: string, newQuantity: number, unitCost?: number) => {
    if (newQuantity <= 0) {
      handleRemoveItem(productId);
      return;
    }

    setCart((prev) =>
      prev.map((item) => {
        if (item.productId === productId) {
          const cost = unitCost !== undefined ? unitCost : item.unitCost;
          const subtotal = newQuantity * cost;
          const taxAmount = subtotal * item.taxRate;
          return {
            ...item,
            quantity: newQuantity,
            unitCost: cost,
            taxAmount,
            total: subtotal + taxAmount - item.discountAmount,
          };
        }
        return item;
      })
    );
  };

  const handleSelectSupplier = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setSupplierSearchQuery('');
    setShowSupplierResults(false);
  };

  const totals = cart.reduce(
    (acc, item) => {
      acc.subtotal += item.quantity * item.unitCost;
      acc.taxAmount += item.taxAmount;
      acc.discountAmount += item.discountAmount;
      acc.total += item.total;
      return acc;
    },
    { subtotal: 0, taxAmount: 0, discountAmount: 0, total: 0 }
  );

  const handleSaveBill = async () => {
    if (!companyId || !branchId || !userProfile || !selectedSupplier || cart.length === 0) {
      alert('Please select a supplier and add items to the bill');
      return;
    }

    setIsSaving(true);
    try {
      const billData: Omit<import('@/types').PurchaseBill, 'id' | 'billNumber' | 'createdAt' | 'updatedAt'> = {
        companyId,
        branchId,
        supplierId: selectedSupplier.id,
        items: cart,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        total: totals.total,
        paymentMethod,
        paymentDetails: {},
        status: 'pending', // Will be updated when payment is made
        billDate: Timestamp.fromDate(new Date(billDate)),
        dueDate: dueDate ? Timestamp.fromDate(new Date(dueDate)) : undefined,
        notes: notes || undefined,
        createdBy: userProfile.id,
      };

      await createPurchaseBill(billData);
      alert('Purchase bill created successfully! Inventory has been updated.');
      router.push('/dashboard/purchases/bills');
    } catch (error: any) {
      console.error('Error creating purchase bill:', error);
      alert(error.message || 'Failed to create bill. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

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
                  onClick={() => router.push('/dashboard/purchases/bills')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                  New Purchase Bill
                </h1>
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto w-full py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-blue-800">
                    Inventory Impact
                  </p>
                  <p className="text-xs text-blue-700 mt-1">
                    Creating a purchase bill will immediately add items to inventory. Make sure all quantities are correct.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column - Bill Details */}
              <div className="lg:col-span-2 space-y-6">
                {/* Supplier Search */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Supplier <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search supplier by name, phone, or email..."
                      value={supplierSearchQuery}
                      onChange={(e) => setSupplierSearchQuery(e.target.value)}
                      onFocus={() => supplierSearchQuery && setShowSupplierResults(true)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    {selectedSupplier && (
                      <button
                        onClick={() => {
                          setSelectedSupplier(null);
                          setSupplierSearchQuery('');
                        }}
                        className="absolute right-2 top-1/2 transform -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    {showSupplierResults && supplierSearchResults.length > 0 && (
                      <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                        {supplierSearchResults.map((supplier) => (
                          <button
                            key={supplier.id}
                            onClick={() => handleSelectSupplier(supplier)}
                            className="w-full px-4 py-2 text-left hover:bg-gray-100 transition-colors"
                          >
                            <div className="font-medium text-gray-900">{supplier.name}</div>
                            <div className="text-sm text-gray-500">{supplier.phone}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {selectedSupplier && (
                    <div className="mt-2 p-2 bg-blue-50 rounded border border-blue-200">
                      <p className="text-sm font-medium text-blue-900">
                        Selected: {selectedSupplier.name}
                      </p>
                    </div>
                  )}
                </div>

                {/* Item Search */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Add Items
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search products by name, SKU, or barcode..."
                      value={itemSearchQuery}
                      onChange={(e) => setItemSearchQuery(e.target.value)}
                      onFocus={() => itemSearchQuery && setShowItemResults(true)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      autoFocus
                    />
                    {showItemResults && itemSearchResults.length > 0 && (
                      <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                        {itemSearchResults.map((product) => (
                          <button
                            key={product.id}
                            onClick={() => handleAddItem(product)}
                            className="w-full px-4 py-2 text-left hover:bg-gray-100 transition-colors border-b border-gray-100 last:border-b-0"
                          >
                            <div className="flex justify-between items-center">
                              <div>
                                <div className="font-medium text-gray-900">{product.name}</div>
                                <div className="text-sm text-gray-500">
                                  SKU: {product.sku} | Cost: {formatCurrency(product.costPrice || 0)}
                                </div>
                              </div>
                              <Plus className="w-5 h-5 text-blue-600" />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Cart Items */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                  <div className="p-4 border-b border-gray-200">
                    <h2 className="text-lg font-semibold text-gray-900">Bill Items</h2>
                  </div>
                  {cart.length === 0 ? (
                    <div className="p-8 text-center text-gray-500">
                      <p>No items added yet. Search and add products above.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-200">
                      {cart.map((item) => (
                        <div key={item.productId} className="p-4">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex-1">
                              <h4 className="font-medium text-gray-900">{item.productName}</h4>
                              <p className="text-sm text-gray-600">
                                {formatCurrency(item.unitCost)} × {item.quantity} {item.unit}
                              </p>
                            </div>
                            <button
                              onClick={() => handleRemoveItem(item.productId)}
                              className="p-1 text-red-600 hover:text-red-700 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between mt-3">
                            <div className="flex items-center gap-3">
                              <label className="text-sm text-gray-700">Qty:</label>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleUpdateQuantity(item.productId, item.quantity - 1)}
                                  className="p-1.5 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  value={item.quantity}
                                  onChange={(e) => handleUpdateQuantity(item.productId, parseInt(e.target.value) || 1)}
                                  className="w-16 px-2 py-1 text-center border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                                />
                                <button
                                  onClick={() => handleUpdateQuantity(item.productId, item.quantity + 1)}
                                  className="p-1.5 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                              <label className="text-sm text-gray-700 ml-4">Cost:</label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.unitCost}
                                onChange={(e) => handleUpdateQuantity(item.productId, item.quantity, parseFloat(e.target.value) || 0)}
                                className="w-24 px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                              />
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-lg">{formatCurrency(item.total)}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column - Bill Summary */}
              <div className="space-y-6">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 space-y-4 sticky top-4">
                  <h2 className="text-lg font-semibold text-gray-900">Bill Summary</h2>

                  {/* Payment Method */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Payment Method
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method.value} value={method.value}>
                          {method.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Bill Date */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Bill Date
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="date"
                        value={billDate}
                        onChange={(e) => setBillDate(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Due Date */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Due Date (Optional)
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Notes
                    </label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="Add any notes about this bill..."
                    />
                  </div>

                  {/* Totals */}
                  <div className="border-t border-gray-200 pt-4 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Subtotal:</span>
                      <span className="font-medium">{formatCurrency(totals.subtotal)}</span>
                    </div>
                    {totals.taxAmount > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Tax:</span>
                        <span className="font-medium">{formatCurrency(totals.taxAmount)}</span>
                      </div>
                    )}
                    {totals.discountAmount > 0 && (
                      <div className="flex justify-between text-sm text-red-600">
                        <span>Discount:</span>
                        <span>-{formatCurrency(totals.discountAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-lg font-bold border-t border-gray-300 pt-2">
                      <span>Total:</span>
                      <span className="text-blue-600">{formatCurrency(totals.total)}</span>
                    </div>
                  </div>

                  {/* Save Button */}
                  <Button
                    className="w-full"
                    onClick={handleSaveBill}
                    disabled={cart.length === 0 || !selectedSupplier || isSaving}
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {isSaving ? 'Saving...' : 'Save Bill'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

