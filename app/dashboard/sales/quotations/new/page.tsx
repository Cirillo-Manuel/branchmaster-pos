'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import { searchProducts } from '@/lib/services/products';
import { searchCustomers } from '@/lib/services/customers';
import { createSalesQuotation } from '@/lib/services/sales-quotations';
import { getProductWithPricing } from '@/lib/services/products';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Search, X, Plus, Minus, Trash2, Save, ArrowLeft, Calendar } from 'lucide-react';
import Button from '@/components/ui/button';
import { Product, Customer, SalesQuotationItem } from '@/types';
import { calculateTax, calculateTransactionTotals } from '@/lib/services/pos';
import { TaxType } from '@/types';
import { Timestamp } from 'firebase/firestore';

interface CartItem extends SalesQuotationItem {
  productName: string;
  unit: string;
  taxType: TaxType;
  pricingType: 'tax_inclusive' | 'tax_exclusive';
}

export default function NewSalesQuotationPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [isSaving, setIsSaving] = useState(false);

  // Search states
  const [itemSearchQuery, setItemSearchQuery] = useState('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [itemSearchResults, setItemSearchResults] = useState<Product[]>([]);
  const [customerSearchResults, setCustomerSearchResults] = useState<Customer[]>([]);
  const [showItemResults, setShowItemResults] = useState(false);
  const [showCustomerResults, setShowCustomerResults] = useState(false);

  // Quotation states
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<'draft' | 'sent'>('draft');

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

  // Debounced search for customers
  useEffect(() => {
    if (!companyId || !customerSearchQuery.trim()) {
      setCustomerSearchResults([]);
      setShowCustomerResults(false);
      return;
    }

    const timeoutId = setTimeout(async () => {
      try {
        const results = await searchCustomers(companyId, customerSearchQuery, branchId || undefined, 10);
        setCustomerSearchResults(results);
        setShowCustomerResults(true);
      } catch (error) {
        console.error('Error searching customers:', error);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [customerSearchQuery, companyId, branchId]);

  const handleAddItem = async (product: Product) => {
    if (!companyId || !branchId) return;

    try {
      const { effectivePrice } = await getProductWithPricing(companyId, branchId, product.id);
      
      const taxAmount = calculateTax(
        effectivePrice,
        product.taxType || 'vat_16',
        'tax_exclusive'
      );

      const cartItem: CartItem = {
        productId: product.id,
        productName: product.name,
        quantity: 1,
        unitPrice: effectivePrice,
        unit: product.unit || 'pcs',
        taxRate: product.taxType === TaxType.VAT_16 ? 0.16 : 0,
        taxAmount,
        discountAmount: 0,
        total: effectivePrice + taxAmount,
        taxType: product.taxType || 'vat_16',
        pricingType: 'tax_exclusive',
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
          const subtotal = updated[existingIndex].quantity * updated[existingIndex].unitPrice;
          updated[existingIndex].taxAmount = calculateTax(
            subtotal,
            updated[existingIndex].taxType,
            updated[existingIndex].pricingType
          );
          updated[existingIndex].total = subtotal + updated[existingIndex].taxAmount;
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

  const handleUpdateQuantity = (productId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      handleRemoveItem(productId);
      return;
    }

    setCart((prev) =>
      prev.map((item) => {
        if (item.productId === productId) {
          const subtotal = newQuantity * item.unitPrice;
          const taxAmount = calculateTax(subtotal, item.taxType, item.pricingType);
          return {
            ...item,
            quantity: newQuantity,
            taxAmount,
            total: subtotal + taxAmount - (item.discountAmount || 0),
          };
        }
        return item;
      })
    );
  };

  const handleSelectCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setCustomerSearchQuery('');
    setShowCustomerResults(false);
  };

  const totals = calculateTransactionTotals(cart);

  const handleSaveQuotation = async () => {
    if (!companyId || !branchId || !userProfile || cart.length === 0) {
      alert('Please add items to the quotation');
      return;
    }

    setIsSaving(true);
    try {
      const quotationData: Omit<import('@/types').SalesQuotation, 'id' | 'quotationNumber' | 'createdAt' | 'updatedAt'> = {
        companyId,
        branchId,
        customerId: selectedCustomer?.id,
        items: cart,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        total: totals.total,
        validUntil: validUntil ? Timestamp.fromDate(new Date(validUntil)) : undefined,
        status,
        notes: notes || undefined,
        createdBy: userProfile.id,
      };

      await createSalesQuotation(quotationData);
      router.push('/dashboard/sales/quotations');
    } catch (error) {
      console.error('Error creating sales quotation:', error);
      alert('Failed to create quotation. Please try again.');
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
                  onClick={() => router.push('/dashboard/sales/quotations')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                  New Sales Quotation
                </h1>
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto w-full py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column - Quotation Details */}
              <div className="lg:col-span-2 space-y-6">
                {/* Customer Search */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Customer
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search customer by name, phone, or email..."
                      value={customerSearchQuery}
                      onChange={(e) => setCustomerSearchQuery(e.target.value)}
                      onFocus={() => customerSearchQuery && setShowCustomerResults(true)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    {selectedCustomer && (
                      <button
                        onClick={() => {
                          setSelectedCustomer(null);
                          setCustomerSearchQuery('');
                        }}
                        className="absolute right-2 top-1/2 transform -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    {showCustomerResults && customerSearchResults.length > 0 && (
                      <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                        {customerSearchResults.map((customer) => (
                          <button
                            key={customer.id}
                            onClick={() => handleSelectCustomer(customer)}
                            className="w-full px-4 py-2 text-left hover:bg-gray-100 transition-colors"
                          >
                            <div className="font-medium text-gray-900">{customer.name}</div>
                            <div className="text-sm text-gray-500">{customer.phone}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {selectedCustomer && (
                    <div className="mt-2 p-2 bg-blue-50 rounded border border-blue-200">
                      <p className="text-sm font-medium text-blue-900">
                        Selected: {selectedCustomer.name}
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
                                  SKU: {product.sku} | {formatCurrency(product.sellingPrice)}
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
                    <h2 className="text-lg font-semibold text-gray-900">Quotation Items</h2>
                    <p className="text-sm text-gray-500 mt-1">
                      Note: Quotations do not affect inventory levels
                    </p>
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
                                {formatCurrency(item.unitPrice)} × {item.quantity} {item.unit}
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
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleUpdateQuantity(item.productId, item.quantity - 1)}
                                className="p-1.5 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="w-12 text-center font-medium">{item.quantity}</span>
                              <button
                                onClick={() => handleUpdateQuantity(item.productId, item.quantity + 1)}
                                className="p-1.5 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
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

              {/* Right Column - Quotation Summary */}
              <div className="space-y-6">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 space-y-4 sticky top-4">
                  <h2 className="text-lg font-semibold text-gray-900">Quotation Summary</h2>

                  {/* Status */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'draft' | 'sent')}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="draft">Draft</option>
                      <option value="sent">Sent</option>
                    </select>
                  </div>

                  {/* Valid Until */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Valid Until
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="date"
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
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
                      placeholder="Add any notes about this quotation..."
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
                    onClick={handleSaveQuotation}
                    disabled={cart.length === 0 || isSaving}
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {isSaving ? 'Saving...' : 'Save Quotation'}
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

