'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import { getTransactionsForReturn, createSalesReturn } from '@/lib/services/sales-returns';
import { getTransaction } from '@/lib/services/pos';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Search, X, Plus, Minus, Save, ArrowLeft, FileText, AlertCircle } from 'lucide-react';
import Button from '@/components/ui/button';
import { SaleTransaction, SaleItem, SalesReturnItem, PaymentMethod } from '@/types';
import { Timestamp } from 'firebase/firestore';
import { PAYMENT_METHODS } from '@/lib/utils/constants';

interface SelectedReturnItem extends SalesReturnItem {
  productName: string;
  originalQuantity: number;
  maxReturnable: number;
}

export default function NewSalesReturnPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [isSaving, setIsSaving] = useState(false);

  // Transaction search
  const [transactionSearch, setTransactionSearch] = useState('');
  const [allTransactions, setAllTransactions] = useState<SaleTransaction[]>([]);
  const [showTransactionResults, setShowTransactionResults] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<SaleTransaction | null>(null);

  // Return items
  const [returnItems, setReturnItems] = useState<SelectedReturnItem[]>([]);
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [reason, setReason] = useState('');

  // Load transactions for return
  useEffect(() => {
    const loadTransactions = async () => {
      if (!companyId) return;

      try {
        const transactions = await getTransactionsForReturn(companyId, branchId || undefined, 50);
        setAllTransactions(transactions);
      } catch (error) {
        console.error('Error loading transactions:', error);
      }
    };

    loadTransactions();
  }, [companyId, branchId]);

  // Filter transactions based on search
  const transactionResults = transactionSearch.trim()
    ? allTransactions.filter(
        (t) =>
          t.transactionNumber.toLowerCase().includes(transactionSearch.toLowerCase()) ||
          t.id.toLowerCase().includes(transactionSearch.toLowerCase())
      )
    : allTransactions;

  const handleSelectTransaction = async (transaction: SaleTransaction) => {
    try {
      // Fetch full transaction details
      const fullTransaction = await getTransaction(transaction.id);
      if (!fullTransaction) {
        alert('Transaction not found');
        return;
      }

      setSelectedTransaction(fullTransaction);
      setTransactionSearch('');
      setShowTransactionResults(false);

      // Initialize return items with original items
      const items: SelectedReturnItem[] = fullTransaction.items.map((item, index) => ({
        productId: item.productId,
        productName: item.productName,
        originalItemIndex: index,
        quantity: 0, // Start with 0, user will select
        originalQuantity: item.quantity,
        maxReturnable: item.quantity, // Can return full quantity initially
        unitPrice: item.unitPrice,
        taxRate: item.taxRate,
        taxAmount: 0,
        discountAmount: 0,
        total: 0,
      }));

      setReturnItems(items);
    } catch (error) {
      console.error('Error loading transaction:', error);
      alert('Failed to load transaction details');
    }
  };

  const handleUpdateReturnQuantity = (index: number, quantity: number) => {
    if (quantity < 0) return;

    setReturnItems((prev) =>
      prev.map((item, i) => {
        if (i === index) {
          const maxQty = item.maxReturnable;
          const qty = Math.min(quantity, maxQty);
          
          // Calculate totals based on original item pricing
          const originalItem = selectedTransaction!.items[item.originalItemIndex];
          const subtotal = qty * originalItem.unitPrice;
          const taxAmount = (subtotal * originalItem.taxRate) / (1 + originalItem.taxRate);
          const discountAmount = originalItem.discountAmount > 0 
            ? (originalItem.discountAmount / originalItem.quantity) * qty 
            : 0;
          const total = subtotal - discountAmount;

          return {
            ...item,
            quantity: qty,
            taxAmount,
            discountAmount,
            total,
          };
        }
        return item;
      })
    );
  };

  const handleRemoveReturnItem = (index: number) => {
    setReturnItems((prev) => prev.filter((_, i) => i !== index));
  };

  const calculateReturnTotals = () => {
    return returnItems.reduce(
      (acc, item) => {
        if (item.quantity > 0) {
          acc.subtotal += item.quantity * item.unitPrice;
          acc.taxAmount += item.taxAmount;
          acc.discountAmount += item.discountAmount;
          acc.total += item.total;
        }
        return acc;
      },
      { subtotal: 0, taxAmount: 0, discountAmount: 0, total: 0 }
    );
  };

  const totals = calculateReturnTotals();
  const hasReturnItems = returnItems.some((item) => item.quantity > 0);

  const handleSaveReturn = async () => {
    if (!companyId || !branchId || !userProfile || !selectedTransaction) {
      alert('Please select a transaction');
      return;
    }

    if (!hasReturnItems) {
      alert('Please select items to return');
      return;
    }

    if (!reason.trim()) {
      alert('Please provide a reason for the return');
      return;
    }

    setIsSaving(true);
    try {
      // Filter items that have quantity > 0
      const itemsToReturn = returnItems
        .filter((item) => item.quantity > 0)
        .map((item) => ({
          productId: item.productId,
          productName: item.productName,
          originalItemIndex: item.originalItemIndex,
          quantity: item.quantity,
          originalQuantity: item.originalQuantity,
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
          taxAmount: item.taxAmount,
          discountAmount: item.discountAmount,
          total: item.total,
        }));

      const returnData: Omit<import('@/types').SalesReturn, 'id' | 'returnNumber' | 'createdAt' | 'updatedAt' | 'status' | 'etimsSynced' | 'isFiscalized' | 'etimsSyncAttempts'> = {
        companyId,
        branchId,
        originalTransactionId: selectedTransaction.id,
        originalTransactionNumber: selectedTransaction.transactionNumber,
        customerId: selectedTransaction.customerId,
        items: itemsToReturn,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        total: totals.total,
        refundMethod,
        refundDetails: {},
        reason: reason.trim(),
        createdBy: userProfile.id,
      };

      await createSalesReturn(returnData);
      router.push('/dashboard/sales/returns');
    } catch (error: any) {
      console.error('Error creating sales return:', error);
      alert(error.message || 'Failed to create return. Please try again.');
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
                  onClick={() => router.push('/dashboard/sales/returns')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                  New Sales Return
                </h1>
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto w-full py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column - Return Details */}
              <div className="lg:col-span-2 space-y-6">
                {/* Transaction Search */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Select Original Sale/Invoice
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search by invoice number..."
                      value={transactionSearch}
                      onChange={(e) => setTransactionSearch(e.target.value)}
                      onFocus={() => transactionSearch && setShowTransactionResults(true)}
                      disabled={!!selectedTransaction}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
                    />
                    {selectedTransaction && (
                      <button
                        onClick={() => {
                          setSelectedTransaction(null);
                          setReturnItems([]);
                          setTransactionSearch('');
                        }}
                        className="absolute right-2 top-1/2 transform -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    {showTransactionResults && transactionSearch.trim() && transactionResults.length > 0 && !selectedTransaction && (
                      <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                        {transactionResults.slice(0, 10).map((transaction) => (
                          <button
                            key={transaction.id}
                            onClick={() => handleSelectTransaction(transaction)}
                            className="w-full px-4 py-3 text-left hover:bg-gray-100 transition-colors border-b border-gray-100 last:border-b-0"
                          >
                            <div className="flex justify-between items-center">
                              <div>
                                <div className="font-medium text-gray-900">
                                  {transaction.transactionNumber}
                                </div>
                                <div className="text-sm text-gray-500">
                                  {formatCurrency(transaction.total)} • {transaction.items.length} items
                                </div>
                              </div>
                              <FileText className="w-5 h-5 text-blue-600" />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {selectedTransaction && (
                    <div className="mt-3 p-3 bg-blue-50 rounded border border-blue-200">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-sm font-medium text-blue-900">
                            Invoice: {selectedTransaction.transactionNumber}
                          </p>
                          <p className="text-xs text-blue-700 mt-1">
                            Total: {formatCurrency(selectedTransaction.total)} • {selectedTransaction.items.length} items
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Return Items */}
                {selectedTransaction && (
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                    <div className="p-4 border-b border-gray-200">
                      <h2 className="text-lg font-semibold text-gray-900">Select Items to Return</h2>
                      <p className="text-sm text-gray-500 mt-1">
                        Select the items and quantities you want to return
                      </p>
                    </div>
                    {returnItems.length === 0 ? (
                      <div className="p-8 text-center text-gray-500">
                        <p>No items available for return</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-200">
                        {returnItems.map((item, index) => (
                          <div key={index} className="p-4">
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex-1">
                                <h4 className="font-medium text-gray-900">{item.productName}</h4>
                                <p className="text-sm text-gray-600 mt-1">
                                  Original: {item.originalQuantity} × {formatCurrency(item.unitPrice)}
                                </p>
                                <p className="text-xs text-gray-500 mt-1">
                                  Max returnable: {item.maxReturnable}
                                </p>
                              </div>
                              {item.quantity > 0 && (
                                <button
                                  onClick={() => handleRemoveReturnItem(index)}
                                  className="p-1 text-red-600 hover:text-red-700 hover:bg-red-50 rounded"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <label className="text-sm text-gray-700">Quantity:</label>
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => handleUpdateReturnQuantity(index, item.quantity - 1)}
                                    disabled={item.quantity <= 0}
                                    className="p-1.5 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    <Minus className="w-4 h-4" />
                                  </button>
                                  <input
                                    type="number"
                                    min="0"
                                    max={item.maxReturnable}
                                    value={item.quantity}
                                    onChange={(e) => handleUpdateReturnQuantity(index, parseInt(e.target.value) || 0)}
                                    className="w-16 px-2 py-1 text-center border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                  />
                                  <button
                                    onClick={() => handleUpdateReturnQuantity(index, item.quantity + 1)}
                                    disabled={item.quantity >= item.maxReturnable}
                                    className="p-1.5 bg-gray-100 border border-gray-300 rounded hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                              {item.quantity > 0 && (
                                <div className="text-right">
                                  <p className="font-bold text-lg text-red-600">
                                    {formatCurrency(item.total)}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Column - Return Summary */}
              <div className="space-y-6">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 space-y-4 sticky top-4">
                  <h2 className="text-lg font-semibold text-gray-900">Return Summary</h2>

                  {!selectedTransaction && (
                    <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-yellow-800">
                            Select a transaction first
                          </p>
                          <p className="text-xs text-yellow-700 mt-1">
                            Search and select the original sale/invoice to begin the return process.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedTransaction && (
                    <>
                      {/* Refund Method */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Refund Method
                        </label>
                        <select
                          value={refundMethod}
                          onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        >
                          {PAYMENT_METHODS.map((method) => (
                            <option key={method.value} value={method.value}>
                              {method.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Reason */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Reason for Return <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          rows={3}
                          required
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="Enter reason for return..."
                        />
                      </div>

                      {/* Totals */}
                      {hasReturnItems && (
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
                            <span>Refund Amount:</span>
                            <span className="text-red-600">{formatCurrency(totals.total)}</span>
                          </div>
                        </div>
                      )}

                      {/* Save Button */}
                      <Button
                        className="w-full"
                        onClick={handleSaveReturn}
                        disabled={!hasReturnItems || !reason.trim() || isSaving}
                      >
                        <Save className="w-4 h-4 mr-2" />
                        {isSaving ? 'Processing Return...' : 'Process Return'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

