'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import { getCompanyProducts } from '@/lib/services/products';
import { getCustomers } from '@/lib/services/customers';
import { createSalesOrder } from '@/lib/services/sales-orders';
import { getProductWithPricing } from '@/lib/services/products';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { useViewLevelStore } from '@/store/view-level-store';
import { Search, X, Plus, Minus, Trash2, Save, ArrowLeft, Calendar, UserPlus, AlertCircle } from 'lucide-react';
import Button from '@/components/ui/button';
import { Product, Customer, SalesOrderItem } from '@/types';
import { calculateTax, calculateTransactionTotals } from '@/lib/services/pos';
import { TaxType } from '@/types';
import { Timestamp } from 'firebase/firestore';
import { createCustomer } from '@/lib/services/customers';
import { formatPhoneNumber } from '@/lib/utils/phone';
import { searchProducts as fuzzySearchProducts } from '@/lib/utils/fuzzy-search';
import { fuzzySearch } from '@/lib/utils/fuzzy-search';
import { useKeyboardNavigation } from '@/lib/hooks/useKeyboardNavigation';

interface CartItem extends SalesOrderItem {
  productName: string;
  unit: string;
  taxType: TaxType;
  pricingType: 'tax_inclusive' | 'tax_exclusive';
}

export default function NewSalesOrderPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const { selectedBranchId } = useViewLevelStore();
  
  // For order creation, we need a branch - prioritize selectedBranchId from header, then user's assigned branch
  const branchId = selectedBranchId || userProfile?.branchId || undefined;
  
  const [isSaving, setIsSaving] = useState(false);

  // Search states
  const [itemSearchQuery, setItemSearchQuery] = useState('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [itemSearchResults, setItemSearchResults] = useState<Product[]>([]);
  const [customerSearchResults, setCustomerSearchResults] = useState<Customer[]>([]);
  const [showItemResults, setShowItemResults] = useState(false);
  const [showCustomerResults, setShowCustomerResults] = useState(false);
  
  // Cached data for fuzzy search
  const [cachedProducts, setCachedProducts] = useState<Product[]>([]);
  const [cachedCustomers, setCachedCustomers] = useState<Customer[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  
  // Refs for search inputs
  const itemSearchInputRef = useRef<HTMLInputElement>(null);
  const customerSearchInputRef = useRef<HTMLInputElement>(null);
  
  // Keyboard navigation for items
  const {
    selectedIndex: selectedItemIndex,
    setSelectedIndex: setSelectedItemIndex,
  } = useKeyboardNavigation(
    itemSearchResults,
    (product) => {
      // Only proceed if companyId and branchId are available
      if (!companyId || !branchId) {
        alert('Please select a branch before adding items.');
        return;
      }
      handleAddItem(product);
      setItemSearchQuery('');
      setShowItemResults(false);
      setSelectedItemIndex(-1);
      setTimeout(() => itemSearchInputRef.current?.focus(), 100);
    },
    showItemResults && itemSearchResults.length > 0 && !!companyId && !!branchId
  );
  
  // Keyboard navigation for customers
  const {
    selectedIndex: selectedCustomerIndex,
    setSelectedIndex: setSelectedCustomerIndex,
  } = useKeyboardNavigation(
    customerSearchResults,
    (customer) => {
      handleSelectCustomer(customer);
      setCustomerSearchQuery('');
      setShowCustomerResults(false);
      setSelectedCustomerIndex(-1);
      setTimeout(() => customerSearchInputRef.current?.focus(), 100);
    },
    showCustomerResults && customerSearchResults.length > 0
  );

  // Order states
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentStatus, setPaymentStatus] = useState<'pending' | 'partial' | 'paid'>('pending');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [notes, setNotes] = useState('');

  // Quick customer creation modal states
  const [showCreateCustomerModal, setShowCreateCustomerModal] = useState(false);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [newCustomerAddress, setNewCustomerAddress] = useState('');

  // Load and cache products for fuzzy search
  useEffect(() => {
    const loadProducts = async () => {
      if (!companyId || cachedProducts.length > 0) return;
      
      setIsLoadingProducts(true);
      try {
        const products = await getCompanyProducts(companyId, false, 500);
        setCachedProducts(products);
      } catch (error) {
        console.error('Error loading products:', error);
      } finally {
        setIsLoadingProducts(false);
      }
    };
    
    loadProducts();
  }, [companyId, cachedProducts.length]);

  // Load and cache customers for fuzzy search
  useEffect(() => {
    const loadCustomers = async () => {
      if (!companyId || cachedCustomers.length > 0) return;
      
      setIsLoadingCustomers(true);
      try {
        const customers = await getCustomers(companyId, branchId || undefined, 200);
        setCachedCustomers(customers);
      } catch (error) {
        console.error('Error loading customers:', error);
      } finally {
        setIsLoadingCustomers(false);
      }
    };
    
    loadCustomers();
  }, [companyId, branchId, cachedCustomers.length]);

  // Fuzzy search for items
  useEffect(() => {
    if (!itemSearchQuery.trim()) {
      setItemSearchResults([]);
      setShowItemResults(false);
      setSelectedItemIndex(-1);
      return;
    }

    if (cachedProducts.length === 0) return;

    // Perform instant fuzzy search on cached products
    const results = fuzzySearchProducts(cachedProducts, itemSearchQuery, {
      threshold: 0.2,
      maxResults: 20,
    });

    setItemSearchResults(results);
    setShowItemResults(results.length > 0);
    // First item will be auto-selected by useKeyboardNavigation hook
  }, [itemSearchQuery, cachedProducts]);

  // Fuzzy search for customers
  useEffect(() => {
    if (!customerSearchQuery.trim()) {
      setCustomerSearchResults([]);
      setShowCustomerResults(false);
      setSelectedCustomerIndex(-1);
      return;
    }

    if (cachedCustomers.length === 0) return;

    // Perform instant fuzzy search on cached customers
    const results = fuzzySearch(
      cachedCustomers,
      customerSearchQuery,
      (customer) => [
        customer.name,
        customer.phone,
        customer.email || '',
      ],
      {
        threshold: 0.2,
        maxResults: 20,
      }
    );

    setCustomerSearchResults(results);
    setShowCustomerResults(results.length > 0);
    // First item will be auto-selected by useKeyboardNavigation hook
  }, [customerSearchQuery, cachedCustomers]);

  const handleAddItem = async (product: Product) => {
    if (!companyId) {
      console.error('Missing companyId');
      alert('Company information is missing. Please refresh the page.');
      return;
    }
    
    if (!branchId) {
      console.error('Missing branchId');
      alert('Please select a branch before adding items.');
      return;
    }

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
      setSelectedItemIndex(-1);
      setTimeout(() => itemSearchInputRef.current?.focus(), 100);
    } catch (error) {
      console.error('Error adding item:', error);
      alert(`Failed to add item: ${error instanceof Error ? error.message : 'Unknown error'}`);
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
    setSelectedCustomerIndex(-1);
    setTimeout(() => customerSearchInputRef.current?.focus(), 100);
  };

  const handleCreateCustomer = async () => {
    if (!companyId || !newCustomerName.trim() || !newCustomerPhone.trim()) {
      alert('Please fill in required fields (Name and Phone)');
      return;
    }

    setIsCreatingCustomer(true);
    try {
      // Format phone number
      let formattedPhone = newCustomerPhone.trim();
      try {
        formattedPhone = formatPhoneNumber(newCustomerPhone);
      } catch (error) {
        // If formatting fails, use the raw phone number
        console.warn('Phone number formatting failed:', error);
      }

      // Filter out empty strings and undefined values
      // When creating from sales order page, assign customer to the current branch
      const customerData: Omit<Customer, 'id' | 'currentBalance' | 'loyaltyPoints' | 'createdAt' | 'updatedAt'> = {
        companyId,
        branchId: branchId || undefined, // Assign to current branch if available, otherwise company-wide
        name: newCustomerName.trim(),
        phone: formattedPhone,
        isActive: true,
      };

      // Only add optional fields if they have values
      const emailTrimmed = newCustomerEmail.trim();
      if (emailTrimmed) {
        customerData.email = emailTrimmed;
      }

      const addressTrimmed = newCustomerAddress.trim();
      if (addressTrimmed) {
        customerData.address = addressTrimmed;
      }

      const customerId = await createCustomer(customerData);
      
      // Fetch the newly created customer to select it
      const { getCustomer } = await import('@/lib/services/customers');
      const newCustomer = await getCustomer(customerId);
      
      if (newCustomer) {
        setSelectedCustomer(newCustomer);
        setCustomerSearchQuery(newCustomer.name);
      } else {
        // If we can't fetch the customer, at least clear the form
        console.warn('Customer created but could not be fetched');
      }

      // Reset form and close modal
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNewCustomerEmail('');
      setNewCustomerAddress('');
      setShowCreateCustomerModal(false);
    } catch (error: any) {
      console.error('Error creating customer:', error);
      // Show more detailed error message
      const errorMessage = error?.message || 'Failed to create customer. Please try again.';
      alert(`Error: ${errorMessage}`);
    } finally {
      setIsCreatingCustomer(false);
    }
  };

  const totals = calculateTransactionTotals(cart);

  const handleSaveOrder = async () => {
    if (!companyId || !branchId || !userProfile || cart.length === 0) {
      alert('Please add items to the order');
      return;
    }

    // Validate payment amount if partial or paid
    if (paymentStatus === 'partial' || paymentStatus === 'paid') {
      const paidAmount = parseFloat(paymentAmount) || 0;
      if (paidAmount <= 0) {
        alert('Please enter a valid payment amount');
        return;
      }
      if (paymentStatus === 'paid' && paidAmount < totals.total) {
        alert(`Payment amount (${formatCurrency(paidAmount)}) is less than total (${formatCurrency(totals.total)}). Please adjust.`);
        return;
      }
      if (paidAmount > totals.total) {
        alert(`Payment amount (${formatCurrency(paidAmount)}) exceeds total (${formatCurrency(totals.total)}). Please adjust.`);
        return;
      }
    }

    setIsSaving(true);
    try {
      // Generate order number (simple sequential for now)
      const orderNumber = `SO-${Date.now()}`;
      
      // Filter out undefined values (Firestore doesn't allow undefined)
      const orderData: any = {
        companyId,
        branchId,
        orderNumber,
        items: cart,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        total: totals.total,
        paymentStatus,
        status: 'draft' as const,
        createdBy: userProfile.id,
      };

      // Only include optional fields if they have values
      if (selectedCustomer?.id) {
        orderData.customerId = selectedCustomer.id;
      }
      if (deliveryDate) {
        orderData.deliveryDate = Timestamp.fromDate(new Date(deliveryDate));
      }
      if (notes && notes.trim()) {
        orderData.notes = notes.trim();
      }
      if (paymentStatus === 'partial' || paymentStatus === 'paid') {
        const paidAmount = parseFloat(paymentAmount) || 0;
        if (paidAmount > 0) {
          orderData.paidAmount = paidAmount;
        }
      }

      await createSalesOrder(orderData);
      router.push('/dashboard/sales/orders');
    } catch (error: any) {
      console.error('Error creating sales order:', error);
      const errorMessage = error?.message || 'Failed to create order. Please try again.';
      alert(`Error: ${errorMessage}`);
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
          <div className="w-full px-3 sm:px-4 md:px-6 lg:px-8">
            <div className="flex justify-between items-center h-14 sm:h-16">
              <div className="flex items-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push('/dashboard/sales/orders')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                  New Sales Order
                </h1>
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto w-full py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          {/* Branch Selection Warning */}
          {!branchId && companyId && (
            <div className="mb-4 bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-3">
              <div className="flex items-center gap-2 text-yellow-800">
                <AlertCircle className="w-5 h-5" />
                <p className="text-sm font-medium">
                  Please select a branch from the header to create a sales order.
                </p>
              </div>
            </div>
          )}
          <div className="w-full">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column - Order Details */}
              <div className="lg:col-span-2 space-y-6">
                {/* Customer Search */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Customer
                    </label>
                    <button
                      onClick={() => setShowCreateCustomerModal(true)}
                      className="flex items-center gap-1 px-2 py-1 text-sm text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors"
                      title="Create new customer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>New</span>
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      ref={customerSearchInputRef}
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
                        {customerSearchResults.map((customer, index) => (
                          <button
                            key={customer.id}
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSelectCustomer(customer);
                            }}
                            className={`w-full px-4 py-2 text-left transition-colors ${
                              index === selectedCustomerIndex
                                ? 'bg-blue-100 border-l-4 border-blue-500'
                                : 'hover:bg-gray-100'
                            }`}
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
                      ref={itemSearchInputRef}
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
                        {itemSearchResults.map((product, index) => (
                          <button
                            key={product.id}
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleAddItem(product);
                            }}
                            className={`w-full px-4 py-2 text-left transition-colors border-b border-gray-100 last:border-b-0 ${
                              index === selectedItemIndex
                                ? 'bg-blue-100 border-l-4 border-blue-500'
                                : 'hover:bg-gray-100'
                            }`}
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
                    <h2 className="text-lg font-semibold text-gray-900">Order Items</h2>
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

              {/* Right Column - Order Summary */}
              <div className="space-y-6">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 space-y-4 sticky top-4">
                  <h2 className="text-lg font-semibold text-gray-900">Order Summary</h2>

                  {/* Payment Status */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Payment Status
                    </label>
                    <select
                      value={paymentStatus}
                      onChange={(e) => {
                        setPaymentStatus(e.target.value as 'pending' | 'partial' | 'paid');
                        if (e.target.value === 'paid') {
                          setPaymentAmount(totals.total.toFixed(2));
                        } else if (e.target.value === 'pending') {
                          setPaymentAmount('0');
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="pending">Pending</option>
                      <option value="partial">Partial</option>
                      <option value="paid">Paid</option>
                    </select>
                  </div>

                  {/* Payment Amount */}
                  {(paymentStatus === 'partial' || paymentStatus === 'paid') && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Payment Amount
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={totals.total}
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                        placeholder="Enter payment amount"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      {paymentStatus === 'partial' && parseFloat(paymentAmount) > 0 && (
                        <p className="mt-1 text-sm text-gray-500">
                          Remaining: {formatCurrency(totals.total - (parseFloat(paymentAmount) || 0))}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Delivery Date */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Delivery Date
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="date"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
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
                      placeholder="Add any notes about this order..."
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
                    onClick={handleSaveOrder}
                    disabled={cart.length === 0 || isSaving}
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {isSaving ? 'Saving...' : 'Save Order'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Create Customer Modal */}
      {showCreateCustomerModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold text-gray-900">Create New Customer</h2>
                <button
                  onClick={() => {
                    setShowCreateCustomerModal(false);
                    setNewCustomerName('');
                    setNewCustomerPhone('');
                    setNewCustomerEmail('');
                    setNewCustomerAddress('');
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Customer name"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Phone <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Phone number"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={newCustomerEmail}
                    onChange={(e) => setNewCustomerEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Email address (optional)"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Address
                  </label>
                  <input
                    type="text"
                    value={newCustomerAddress}
                    onChange={(e) => setNewCustomerAddress(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Address (optional)"
                  />
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setShowCreateCustomerModal(false);
                    setNewCustomerName('');
                    setNewCustomerPhone('');
                    setNewCustomerEmail('');
                    setNewCustomerAddress('');
                  }}
                  disabled={isCreatingCustomer}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1"
                  onClick={handleCreateCustomer}
                  disabled={isCreatingCustomer || !newCustomerName.trim() || !newCustomerPhone.trim()}
                >
                  {isCreatingCustomer ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Creating...
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4 mr-2" />
                      Create Customer
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

