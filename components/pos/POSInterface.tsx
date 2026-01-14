'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { usePOSStore, SplitPayment } from '@/store/pos-store';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { useViewLevelStore } from '@/store/view-level-store';
import { createSaleTransaction } from '@/lib/services/pos';
import { createPayInFromSale } from '@/lib/services/pay-ins';
import { getCompanyProducts, getProductWithPricing } from '@/lib/services/products';
import { searchCustomers } from '@/lib/services/customers';
import { getPOSAccounts } from '@/lib/services/accounts';
import { getCompany } from '@/lib/services/companies';
// Phone number formatting utility (removed Daraja dependency)
const formatPhoneNumber = (phone: string): string => {
  // Remove all non-digit characters
  let cleaned = phone.replace(/\D/g, '');
  // Convert to 254 format if starts with 0
  if (cleaned.startsWith('0')) {
    cleaned = '254' + cleaned.substring(1);
  } else if (!cleaned.startsWith('254')) {
    cleaned = '254' + cleaned;
  }
  return cleaned;
};
import { holdSale, getHeldSales, deleteHeldSale, HeldSale } from '@/lib/services/held-sales';
import { searchProducts as fuzzySearchProducts } from '@/lib/utils/fuzzy-search';
import { Product } from '@/types';
import { getTransaction } from '@/lib/services/pos';
import { getBranch } from '@/lib/services/branches';
import ReceiptPrint from './ReceiptPrint';
import { ReceiptPDF } from '@/components/receipts/ReceiptPDF';
import Button from '@/components/ui/button';
import { PaymentMethod, TransactionStatus } from '@/types';
import { PAYMENT_METHODS } from '@/lib/utils/constants';
import { Search, X, Plus, Minus, Trash2, Printer, Send, Save, AlertCircle, CheckCircle, Package, AlertTriangle, ChevronDown, Share2, UserPlus } from 'lucide-react';
import { formatCurrency } from '@/lib/utils/format';
import QuickAddItemModal from './QuickAddItemModal';
import QuickAddCustomerModal from './QuickAddCustomerModal';

// Payment Summary Component
function PaymentSummary({ 
  accountPayments, 
  totals, 
  posAccounts 
}: { 
  accountPayments: Record<string, string>; 
  totals: { total: number }; 
  posAccounts: any[] 
}) {
  const totalPaid = Object.values(accountPayments).reduce((sum, amount) => {
    return sum + (parseFloat(amount) || 0);
  }, 0);
  const remaining = totals.total - totalPaid;
  const cashAccount = posAccounts.find(a => a.type === 'cash');
  const cashAmount = cashAccount ? (parseFloat(accountPayments[cashAccount.id] || '0') || 0) : 0;
  const change = cashAmount > totals.total ? cashAmount - totals.total : 0;

  return (
    <div className="mt-4 space-y-2 pt-4 border-t border-gray-200">
      <div className="flex justify-between text-sm">
        <span className="text-gray-600">Total Amount:</span>
        <span className="font-semibold text-gray-900">{formatCurrency(totals.total)}</span>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-gray-600">Total Paid:</span>
        <span className={`font-bold text-lg ${totalPaid >= totals.total ? 'text-[#00a651]' : 'text-[#f59e0b]'}`}>
          {formatCurrency(totalPaid)}
        </span>
      </div>
      {remaining > 0 && (
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">Remaining:</span>
          <span className="font-semibold text-[#ef4444]">{formatCurrency(remaining)}</span>
        </div>
      )}
      {change > 0 && (
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">Change:</span>
          <span className="font-bold text-lg text-[#00a651]">{formatCurrency(change)}</span>
        </div>
      )}
    </div>
  );
}

export default function POSInterface() {
  const {
    cart,
    paymentMethod,
    paymentDetails,
    selectedCustomer,
    isCredit,
    isWholesale,
    splitPayments,
    notes,
    getCartTotals,
    getTotalPaid,
    getRemainingBalance,
    setPaymentMethod,
    setPaymentDetails,
    setIsCredit,
    setIsWholesale,
    setSelectedCustomer,
    addSplitPayment,
    removeSplitPayment,
    updateSplitPayment,
    clearSplitPayments,
    removeFromCart,
    updateCartItem,
    clearCart,
    addToCart,
    setNotes,
  } = usePOSStore();

  const { userProfile } = useAuthStore();
  const { companyId, branchId: effectiveBranchId } = useBranchFilter();
  const { viewLevel, selectedBranchId } = useViewLevelStore();
  const router = useRouter();
  
  // For POS, we need a branch - prioritize selectedBranchId from header, then effectiveBranchId
  // IMPORTANT: Do NOT fallback to userProfile.branchId when at company view - this causes sales to be
  // attributed to wrong branch. At company view, branchId must be undefined to block POS.
  // The header selection takes precedence as that's what the user explicitly chose
  const branchId = viewLevel === 'company' && !selectedBranchId
    ? undefined  // Force undefined at company level to block POS
    : (selectedBranchId || effectiveBranchId || undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [cachedProducts, setCachedProducts] = useState<Product[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerResults, setCustomerResults] = useState<any[]>([]);
  const [showCustomerResults, setShowCustomerResults] = useState(false);
  const [cashAmount, setCashAmount] = useState('');
  const [isHolding, setIsHolding] = useState(false);
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [newPaymentMethod, setNewPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [newPaymentAmount, setNewPaymentAmount] = useState('');
  const [newPaymentDetails, setNewPaymentDetails] = useState<{ [key: string]: string }>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [transactionId, setTransactionId] = useState<string | null>(null);
  const [buniPhoneNumber, setBuniPhoneNumber] = useState('');
  const [isPushingBuniPayment, setIsPushingBuniPayment] = useState(false);
  const [buniCheckoutRequestID, setBuniCheckoutRequestID] = useState<string | null>(null);
  const [lipanaPhoneNumber, setLipanaPhoneNumber] = useState('');
  const [isPushingLipanaPayment, setIsPushingLipanaPayment] = useState(false);
  const [lipanaCheckoutRequestID, setLipanaCheckoutRequestID] = useState<string | null>(null);
  const [posAccounts, setPosAccounts] = useState<any[]>([]);
  const [accountPayments, setAccountPayments] = useState<Record<string, string>>({}); // accountId -> amount
  const [lastAddedProductId, setLastAddedProductId] = useState<string | null>(null);
  const [heldSales, setHeldSales] = useState<HeldSale[]>([]);
  const [showHeldSales, setShowHeldSales] = useState(false);
  const [branchWarningDismissed, setBranchWarningDismissed] = useState(false);
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);
  const [showQuickAddCustomerModal, setShowQuickAddCustomerModal] = useState(false);
  const [companySettings, setCompanySettings] = useState<any>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [showPDFDownload, setShowPDFDownload] = useState(false);
  const [receiptTransaction, setReceiptTransaction] = useState<any>(null);
  const [receiptBranch, setReceiptBranch] = useState<any>(null);
  const [receiptCompany, setReceiptCompany] = useState<any>(null);
  const [showReprintNotification, setShowReprintNotification] = useState(false);
  const [fiscalizedTransactionId, setFiscalizedTransactionId] = useState<string | null>(null);
  const [productInventory, setProductInventory] = useState<Record<string, number>>({}); // productId -> quantity
  const [selectedAction, setSelectedAction] = useState<'save' | 'save-print' | 'save-print-share' | 'print' | 'share'>('save-print');
  const [showActionDropdown, setShowActionDropdown] = useState(false);
  const cartListRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const actionDropdownRef = useRef<HTMLDivElement>(null);
  const firstPaymentAccountRef = useRef<HTMLInputElement>(null);
  const quantityInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const searchResultRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [focusedResultIndex, setFocusedResultIndex] = useState<number>(-1);
  const totals = getCartTotals();
  const totalPaid = getTotalPaid();
  const remainingBalance = getRemainingBalance();

  // Auto-scroll to bottom when cart items change
  useEffect(() => {
    if (cartListRef.current && cart.length > 0) {
      cartListRef.current.scrollTop = cartListRef.current.scrollHeight;
    }
  }, [cart]);

  // Debug: Log cart changes
  useEffect(() => {
    console.log('Cart updated:', cart.length, 'items', cart);
  }, [cart]);

  // Clear split payments when credit is enabled
  useEffect(() => {
    if (isCredit) {
      clearSplitPayments();
    }
  }, [isCredit, clearSplitPayments]);

  // Load and cache products when companyId changes
  useEffect(() => {
    const loadProducts = async () => {
      if (!companyId) {
        setCachedProducts([]);
        return;
      }

      setIsLoadingProducts(true);
      try {
        // Load all active products (up to 1000 for caching)
        const products = await getCompanyProducts(companyId, false, 1000);
        setCachedProducts(products);
      } catch (error) {
        console.error('Error loading products:', error);
        setCachedProducts([]);
      } finally {
        setIsLoadingProducts(false);
      }
    };

    loadProducts();
  }, [companyId]);

  // Load company settings to check if quick add is enabled
  useEffect(() => {
    const loadCompanySettings = async () => {
      if (!companyId) {
        setCompanySettings(null);
        return;
      }

      try {
        const company = await getCompany(companyId);
        if (company) {
          setCompanySettings(company.settings);
        }
      } catch (error) {
        console.error('Error loading company settings:', error);
      }
    };

    loadCompanySettings();
  }, [companyId]);

  // Load POS accounts when companyId and branchId are available
  useEffect(() => {
    const loadPOSAccounts = async () => {
      if (!companyId || !branchId) {
        setPosAccounts([]);
        return;
      }

      try {
        const accounts = await getPOSAccounts(companyId, branchId);
        console.log('Loaded POS accounts:', accounts);
        setPosAccounts(accounts);
      } catch (error) {
        console.error('Error loading POS accounts:', error);
        setPosAccounts([]);
      }
    };

    loadPOSAccounts();
  }, [companyId, branchId]);

  // Load held sales when companyId and branchId are available
  useEffect(() => {
    const loadHeldSales = async () => {
      if (!companyId || !branchId) return;

      try {
        const sales = await getHeldSales(companyId, branchId);
        setHeldSales(sales);
      } catch (error) {
        console.error('Error loading held sales:', error);
      }
    };

    loadHeldSales();
  }, [companyId, branchId]);


  // Poll for eTIMS fiscalization completion if we have a pending transaction
  useEffect(() => {
    if (!transactionId || !companyId || !branchId) {
      return;
    }

    // Only poll if transaction exists and is not yet fiscalized
    const pollForFiscalization = async () => {
      try {
        const { getTransaction } = await import('@/lib/services/pos');
        const transaction = await getTransaction(transactionId);
        
        // If transaction is already fiscalized, update receipt data
        if (transaction && transaction.isFiscalized && (!receiptTransaction || !receiptTransaction.isFiscalized)) {
          const { getBranch } = await import('@/lib/services/branches');
          const { getCompany } = await import('@/lib/services/companies');
          
          const [branch, company] = await Promise.all([
            getBranch(branchId),
            getCompany(companyId)
          ]);
          
          setReceiptTransaction(transaction);
          setReceiptBranch(branch);
          setReceiptCompany(company);
          setFiscalizedTransactionId(transactionId);
          setShowReprintNotification(true);
          return; // Stop polling
        }
      } catch (error) {
        console.error('Error polling for fiscalization:', error);
      }
    };

    // Poll every 3 seconds for up to 60 seconds (20 attempts)
    const pollInterval = setInterval(pollForFiscalization, 3000);
    
    // Stop polling after 60 seconds
    const timeoutId = setTimeout(() => {
      clearInterval(pollInterval);
    }, 60000);

    return () => {
      clearInterval(pollInterval);
      clearTimeout(timeoutId);
    };
  }, [transactionId, companyId, branchId, receiptTransaction?.isFiscalized]);

  // Poll for BUNI payment status if we have a pending payment
  useEffect(() => {
    if (!buniCheckoutRequestID || !companyId || !branchId) {
      return;
    }

    // Don't poll if payment is already completed or failed
    if (paymentDetails.buniStatus === 'completed' || paymentDetails.buniStatus === 'failed') {
      return;
    }

    let pollCount = 0;
    const maxPolls = 20; // Poll for up to 60 seconds (20 * 3 seconds)

    const pollPaymentStatus = async () => {
      try {
        pollCount++;
        
        // Query transaction by checkoutRequestID
        const { collection, query, where, getDocs, orderBy, limit } = await import('firebase/firestore');
        const { db } = await import('@/lib/firebase/config');
        
        const transactionsRef = collection(db, 'transactions');
        const q = query(
          transactionsRef,
          where('paymentDetails.buniCheckoutRequestID', '==', buniCheckoutRequestID),
          orderBy('createdAt', 'desc'),
          limit(1)
        );

        const snapshot = await getDocs(q);
        
        if (!snapshot.empty) {
          const transactionDoc = snapshot.docs[0];
          const transaction = { id: transactionDoc.id, ...transactionDoc.data() } as any;
          
          const currentStatus = transaction.paymentDetails?.buniStatus;
          
          // Update payment details if status changed
          if (currentStatus && currentStatus !== paymentDetails.buniStatus) {
            setPaymentDetails({
              ...paymentDetails,
              buniStatus: currentStatus,
              buniReceiptNumber: transaction.paymentDetails?.buniReceiptNumber,
              buniTransactionDate: transaction.paymentDetails?.buniTransactionDate,
              buniError: transaction.paymentDetails?.buniError,
            });

            // If payment completed, show success message
            if (currentStatus === 'completed') {
              alert(`Payment successful! Receipt: ${transaction.paymentDetails?.buniReceiptNumber || 'N/A'}`);
            } else if (currentStatus === 'failed') {
              alert(`Payment failed: ${transaction.paymentDetails?.buniError || 'Unknown error'}`);
            }
          }
        }
      } catch (error) {
        console.error('Error polling BUNI payment status:', error);
      }
    };

    // Poll every 3 seconds
    const pollInterval = setInterval(() => {
      if (pollCount >= maxPolls) {
        clearInterval(pollInterval);
        // Show timeout message if still pending
        if (paymentDetails.buniStatus === 'pending') {
          alert('Payment status check timed out. Please verify payment manually or check transaction history.');
        }
        return;
      }
      pollPaymentStatus();
    }, 3000);

    // Initial poll
    pollPaymentStatus();

    return () => {
      clearInterval(pollInterval);
    };
  }, [buniCheckoutRequestID, companyId, branchId, paymentDetails.buniStatus]);

  // Poll for Lipana payment status if we have a pending payment
  useEffect(() => {
    if (!lipanaCheckoutRequestID || !companyId || !branchId) {
      return;
    }

    // Don't poll if payment is already completed or failed
    if (paymentDetails.lipanaStatus === 'completed' || paymentDetails.lipanaStatus === 'failed') {
      return;
    }

    let pollCount = 0;
    const maxPolls = 20; // Poll for up to 60 seconds (20 * 3 seconds)

    const pollPaymentStatus = async () => {
      try {
        pollCount++;
        
        // Query transaction by checkoutRequestID
        const { collection, query, where, getDocs, orderBy, limit } = await import('firebase/firestore');
        const { db } = await import('@/lib/firebase/config');
        
        const transactionsRef = collection(db, 'transactions');
        const q = query(
          transactionsRef,
          where('paymentDetails.lipanaCheckoutRequestID', '==', lipanaCheckoutRequestID),
          orderBy('createdAt', 'desc'),
          limit(1)
        );

        const snapshot = await getDocs(q);
        
        if (!snapshot.empty) {
          const transactionDoc = snapshot.docs[0];
          const transaction = { id: transactionDoc.id, ...transactionDoc.data() } as any;
          
          const currentStatus = transaction.paymentDetails?.lipanaStatus;
          
          // Update payment details if status changed
          if (currentStatus && currentStatus !== paymentDetails.lipanaStatus) {
            setPaymentDetails({
              ...paymentDetails,
              lipanaStatus: currentStatus,
              lipanaReceiptNumber: transaction.paymentDetails?.lipanaReceiptNumber,
              lipanaTransactionDate: transaction.paymentDetails?.lipanaTransactionDate,
              lipanaError: transaction.paymentDetails?.lipanaError,
            });

            // If payment completed, show success message
            if (currentStatus === 'completed') {
              alert(`Lipana M-Pesa Payment confirmed! Receipt: ${transaction.paymentDetails?.lipanaReceiptNumber || 'N/A'}`);
              setLipanaCheckoutRequestID(null); // Stop polling
            } else if (currentStatus === 'failed') {
              alert(`Lipana M-Pesa Payment failed: ${transaction.paymentDetails?.lipanaError || 'Unknown error'}`);
              setLipanaCheckoutRequestID(null); // Stop polling
            }
          }
        }
      } catch (error) {
        console.error('Error polling Lipana payment status:', error);
      }
    };

    // Poll every 3 seconds
    const pollInterval = setInterval(() => {
      if (pollCount >= maxPolls) {
        clearInterval(pollInterval);
        // Show timeout message if still pending
        if (paymentDetails.lipanaStatus === 'pending') {
          alert('Lipana payment status check timed out. Please verify payment manually or check transaction history.');
        }
        return;
      }
      pollPaymentStatus();
    }, 3000);

    // Initial poll
    pollPaymentStatus();

    return () => {
      clearInterval(pollInterval);
    };
  }, [lipanaCheckoutRequestID, companyId, branchId, paymentDetails.lipanaStatus]);

  // M-Pesa payment status checking removed - will be re-implemented with Daraja
  // useEffect(() => {
  //   if (!mpesaCheckoutRequestID || !companyId || paymentDetails.mpesaStatus === 'completed' || paymentDetails.mpesaStatus === 'failed') {
  //     return;
  //   }
  //
  //   const eventSource = new EventSource(
  //     `/api/daraja/payment-status?checkoutRequestID=${mpesaCheckoutRequestID}&companyId=${companyId}`
  //   );
  //
  //   eventSource.onmessage = (event) => {
  //     try {
  //       const data = JSON.parse(event.data);
  //       if (data.status) {
  //         setPaymentDetails(prev => ({
  //           ...prev,
  //           mpesaStatus: data.status,
  //           mpesaReceiptNumber: data.receiptNumber,
  //           mpesaTransactionDate: data.transactionDate,
  //           mpesaError: data.error,
  //         }));
  //
  //         if (data.status === 'completed' && data.receiptNumber) {
  //           alert(`Payment confirmed! Receipt: ${data.receiptNumber}`);
  //         } else if (data.status === 'failed') {
  //           alert(`Payment failed: ${data.error || 'Unknown error'}`);
  //         }
  //       }
  //     } catch (error) {
  //       console.error('Error parsing SSE message:', error);
  //     }
  //   };
  //
  //   eventSource.addEventListener('status', (event: any) => {
  //     try {
  //       const data = JSON.parse(event.data);
  //       setPaymentDetails(prev => ({
  //         ...prev,
  //         mpesaStatus: data.status,
  //         mpesaReceiptNumber: data.receiptNumber,
  //         mpesaTransactionDate: data.transactionDate,
  //         mpesaError: data.error,
  //       }));
  //     } catch (error) {
  //       console.error('Error parsing SSE status event:', error);
  //     }
  //   });
  //
  //   eventSource.addEventListener('complete', () => {
  //     eventSource.close();
  //   });
  //
  //   eventSource.addEventListener('error', (event: any) => {
  //     console.error('SSE error:', event);
  //     eventSource.close();
  //   });
  //
  //   return () => {
  //     eventSource.close();
  //   };
  // }, [mpesaCheckoutRequestID, companyId, paymentDetails.mpesaStatus]);

  // M-Pesa polling removed - will be re-implemented with Daraja
  // useEffect(() => {
  //   if (!mpesaCheckoutRequestID || !companyId || paymentDetails.mpesaStatus === 'completed' || paymentDetails.mpesaStatus === 'failed') {
  //     if (mpesaPollingInterval) {
  //       clearInterval(mpesaPollingInterval);
  //       setMpesaPollingInterval(null);
  //     }
  //     return;
  //   }
  //
  //   const pollingTimeout = setTimeout(() => {
  //     const pollPaymentStatus = async () => {
  //       try {
  //         const company = await getCompany(companyId);
  //         if (!company?.settings?.daraja?.isActive) {
  //           return;
  //         }
  //
  //         const response = await fetch('/api/daraja/query-status', {
  //           method: 'POST',
  //           headers: {
  //             'Content-Type': 'application/json',
  //           },
  //           body: JSON.stringify({
  //             config: company.settings.daraja,
  //             checkoutRequestID: mpesaCheckoutRequestID,
  //           }),
  //         });
  //
  //         if (response.ok) {
  //           const statusData = await response.json();
  //           if (statusData.success && statusData.status) {
  //             const status = statusData.status;
  //             
  //             setPaymentDetails(prev => ({
  //               ...prev,
  //               mpesaStatus: status.resultCode === 0 ? 'completed' : 'failed',
  //               mpesaReceiptNumber: status.mpesaReceiptNumber,
  //               mpesaTransactionDate: status.transactionDate,
  //               mpesaError: status.resultCode !== 0 ? status.resultDesc : undefined,
  //             }));
  //
  //             if (status.resultCode === 0) {
  //               if (mpesaPollingInterval) {
  //                 clearInterval(mpesaPollingInterval);
  //                 setMpesaPollingInterval(null);
  //               }
  //               if (status.mpesaReceiptNumber) {
  //                 alert(`Payment confirmed! Receipt: ${status.mpesaReceiptNumber}`);
  //               }
  //             } else if (status.resultCode && status.resultCode !== 1032) {
  //               if (mpesaPollingInterval) {
  //                 clearInterval(mpesaPollingInterval);
  //                 setMpesaPollingInterval(null);
  //               }
  //             }
  //           }
  //         }
  //       } catch (error) {
  //         console.error('Error polling M-Pesa payment status:', error);
  //       }
  //     };
  //
  //     const interval = setInterval(pollPaymentStatus, 3000);
  //     setMpesaPollingInterval(interval);
  //     
  //     setTimeout(() => {
  //       clearInterval(interval);
  //       setMpesaPollingInterval(null);
  //     }, 120000);
  //   }, 5000);
  //
  //   return () => {
  //     clearTimeout(pollingTimeout);
  //     if (mpesaPollingInterval) {
  //       clearInterval(mpesaPollingInterval);
  //     }
  //   };
  // }, [mpesaCheckoutRequestID, companyId, paymentDetails.mpesaStatus]);

  // Fast client-side fuzzy search on cached products
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    // Perform instant fuzzy search on cached products
    const results = fuzzySearchProducts(cachedProducts, searchQuery, {
      threshold: 0.2, // Lower threshold for more lenient matching
      maxResults: 20,
    });

    setSearchResults(results);
    setShowSearchResults(results.length > 0);
    // Reset focused index when search results change
    setFocusedResultIndex(-1);
  }, [searchQuery, cachedProducts]);

  // Auto-focus first search result when results appear
  useEffect(() => {
    if (showSearchResults && searchResults.length > 0 && focusedResultIndex === -1) {
      // Small delay to ensure DOM is updated
      const timer = setTimeout(() => {
        const firstAvailableIndex = searchResults.findIndex(p => {
          const qty = productInventory[p.id] ?? null;
          return qty === null || qty > 0;
        });
        if (firstAvailableIndex >= 0) {
          setFocusedResultIndex(firstAvailableIndex);
          searchResultRefs.current[firstAvailableIndex]?.focus();
        } else if (searchResultRefs.current[0]) {
          // If all are out of stock, still focus first for navigation
          setFocusedResultIndex(0);
          searchResultRefs.current[0]?.focus();
        }
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [showSearchResults, searchResults.length, focusedResultIndex, productInventory]);

  // Global keyboard handler for Enter key when search results are visible
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Only handle if search results are visible
      if (showSearchResults && searchResults.length > 0 && e.key === 'Enter') {
        const target = e.target as HTMLElement;
        const isInInput = target.tagName === 'INPUT' && target !== searchInputRef.current;
        const isInTextarea = target.tagName === 'TEXTAREA';
        const isInButton = target.tagName === 'BUTTON' && target.closest('.search-results-dropdown');
        
        // If we're in a search result button, let it handle its own Enter key
        if (isInButton) {
          return; // Let the button's onKeyDown handle it
        }
        
        // If we're in search input or anywhere else, use focused item
        if (!isInInput && !isInTextarea) {
          // If a result item is focused, add it
          if (focusedResultIndex >= 0 && focusedResultIndex < searchResults.length) {
            const focusedProduct = searchResults[focusedResultIndex];
            const qty = productInventory[focusedProduct.id] ?? null;
            if (qty === null || qty > 0) {
              e.preventDefault();
              e.stopPropagation();
              handleAddProduct(focusedProduct);
            }
          }
        }
      }
    };

    if (showSearchResults && searchResults.length > 0) {
      window.addEventListener('keydown', handleGlobalKeyDown, true);
      return () => {
        window.removeEventListener('keydown', handleGlobalKeyDown, true);
      };
    }
  }, [showSearchResults, searchResults, focusedResultIndex, productInventory]);

  // Fetch inventory quantities for search results
  useEffect(() => {
    const fetchInventoryForResults = async () => {
      if (!companyId || !branchId || searchResults.length === 0) {
        setProductInventory({});
        return;
      }

      try {
        const { getInventory } = await import('@/lib/services/inventory');
        const inventoryPromises = searchResults.map(async (product) => {
          const inventory = await getInventory(companyId, branchId, product.id);
          return {
            productId: product.id,
            quantity: inventory?.quantity || 0,
          };
        });

        const inventoryResults = await Promise.all(inventoryPromises);
        const inventoryMap: Record<string, number> = {};
        inventoryResults.forEach(({ productId, quantity }) => {
          inventoryMap[productId] = quantity;
        });
        setProductInventory(inventoryMap);
      } catch (error) {
        console.error('Error fetching inventory for search results:', error);
        // Don't fail silently - set empty map on error
        setProductInventory({});
      }
    };

    fetchInventoryForResults();
  }, [searchResults, companyId, branchId]);

  // Track previous wholesale state to only update when it changes
  const prevWholesaleRef = useRef(isWholesale);

  // Update cart prices when wholesale toggle changes
  useEffect(() => {
    // Only update if wholesale state actually changed
    if (prevWholesaleRef.current === isWholesale) return;
    prevWholesaleRef.current = isWholesale;

    const updateCartPrices = async () => {
      if (!companyId || !branchId || cart.length === 0) return;

      try {
        for (const item of cart) {
          const { effectivePrice, effectiveWholesalePrice } = await getProductWithPricing(
            companyId,
            branchId,
            item.productId
          );

          const newUnitPrice = isWholesale && effectiveWholesalePrice 
            ? effectiveWholesalePrice 
            : effectivePrice;

          if (item.unitPrice !== newUnitPrice) {
            updateCartItem(item.productId, { unitPrice: newUnitPrice });
          }
        }
      } catch (error) {
        console.error('Error updating cart prices:', error);
      }
    };

    updateCartPrices();
  }, [isWholesale, companyId, branchId]); // Only depend on isWholesale and required IDs

  // Customer search
  useEffect(() => {
    const performCustomerSearch = async () => {
      if (!companyId || !customerSearch.trim()) {
        setCustomerResults([]);
        setShowCustomerResults(false);
        return;
      }

      try {
        const results = await searchCustomers(companyId, customerSearch, branchId || undefined, 10);
        setCustomerResults(results);
        setShowCustomerResults(results.length > 0);
      } catch (error) {
        console.error('Error searching customers:', error);
        setCustomerResults([]);
        setShowCustomerResults(false);
      }
    };

    const timeoutId = setTimeout(performCustomerSearch, 300);
    return () => clearTimeout(timeoutId);
  }, [customerSearch, companyId, branchId]);

  // Hide search results when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      // Don't close if clicking inside search results or customer results
      if (
        target.closest('.search-results-dropdown') ||
        target.closest('.customer-results-dropdown') ||
        target.closest('input[type="text"]')
      ) {
        return;
      }
      setShowSearchResults(false);
      setShowCustomerResults(false);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Validate customer selection for credit sales
  const isCustomerRequired = isCredit;
  const canCompleteSale = cart.length > 0 && totals.total > 0 && (!isCustomerRequired || selectedCustomer !== null) && companyId && branchId;
  
  // Show warning if branch is not selected and user hasn't dismissed it
  const showBranchWarning = !branchId && companyId && !branchWarningDismissed;
  
  // Reset dismissed state when branch is selected
  useEffect(() => {
    if (branchId) {
      setBranchWarningDismissed(false);
    }
  }, [branchId]);
  
  // Automatically show warning again after 5 seconds if branch is still not selected
  useEffect(() => {
    if (branchWarningDismissed && !branchId && companyId) {
      const timer = setTimeout(() => {
        setBranchWarningDismissed(false);
      }, 5000); // 5 seconds
      
      return () => clearTimeout(timer);
    }
  }, [branchWarningDismissed, branchId, companyId]);

  // Handle quick add item - add new product and add to cart
  const handleQuickAddItem = async (newProduct: Product) => {
    // Refresh product cache
    if (companyId) {
      try {
        const products = await getCompanyProducts(companyId, false, 1000);
        setCachedProducts(products);
      } catch (error) {
        console.error('Error refreshing products:', error);
      }
    }
    
    // Add the new product to cart
    await handleAddProduct(newProduct);
  };

  // Handle quick add customer - create customer and select it
  const handleQuickAddCustomer = async (newCustomer: any) => {
    // Select the new customer
    setSelectedCustomer(newCustomer);
    setCustomerSearch(newCustomer.name);
    setShowCustomerResults(false);
  };

  // Add product to cart and reset search
  const handleAddProduct = async (product: Product) => {
    if (!companyId || !branchId) {
      alert('Company or branch not selected. Please select a branch from the header.');
      return;
    }
    
    // Close search results and reset focus
    setShowSearchResults(false);
    setFocusedResultIndex(-1);
    setSearchQuery('');
    
    // Return focus to search input after a brief delay
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 100);

    try {
      console.log('Adding product to cart:', product.id, { companyId, branchId });
      
      const { product: fullProduct, effectivePrice, effectiveWholesalePrice } = await getProductWithPricing(
        companyId,
        branchId,
        product.id
      );

      // Determine price based on wholesale toggle
      let unitPrice = effectivePrice;
      if (isWholesale && effectiveWholesalePrice) {
        unitPrice = effectiveWholesalePrice;
      }

      console.log('Product pricing:', { effectivePrice, effectiveWholesalePrice, unitPrice, isWholesale });

      // Get tax rate based on tax type
      const getTaxRate = (taxType: string): number => {
        switch (taxType) {
          case 'vat_16': return 16;
          case 'vat_8': return 8;
          case 'vat_0': return 0;
          case 'exempt': return 0;
          default: return 16;
        }
      };

      addToCart({
        productId: product.id,
        productName: product.name,
        unit: product.unit || 'pcs',
        quantity: 1,
        unitPrice,
        taxRate: getTaxRate(product.taxType || 'vat_16'),
        taxType: product.taxType || 'vat_16',
        pricingType: product.pricingType || 'tax_exclusive',
      });

      console.log('Product added to cart successfully');
      // Search query and results are already cleared at the start of the function
    } catch (error: any) {
      console.error('Error adding product to cart:', error);
      const errorMessage = error.message || 'Failed to add product to cart';
      alert(errorMessage);
    }
  };

  const handlePaymentMethodChange = (method: PaymentMethod) => {
    setPaymentMethod(method);
    setPaymentDetails({});
  };

  const handleCashAmountChange = (amount: string) => {
    setCashAmount(amount);
    const cash = parseFloat(amount) || 0;
    const change = cash - totals.total;
    setPaymentDetails({
      cashAmount: cash,
      change: change > 0 ? change : 0,
    });
  };

  const handleQuantityChange = (productId: string, newQuantity: number) => {
    if (newQuantity <= 0 || isNaN(newQuantity)) {
      removeFromCart(productId);
    } else {
      // Round to 2 decimal places to avoid floating point issues
      const roundedQuantity = Math.round(newQuantity * 100) / 100;
      updateCartItem(productId, { quantity: roundedQuantity });
    }
  };

  const handleAddSplitPayment = () => {
    const amount = parseFloat(newPaymentAmount) || 0;
    if (amount <= 0) return;

    const payment: SplitPayment = {
      method: newPaymentMethod,
      amount,
      details: Object.keys(newPaymentDetails).length > 0 ? newPaymentDetails : undefined,
    };

    addSplitPayment(payment);
    setNewPaymentAmount('');
    setNewPaymentDetails({});
    setShowAddPayment(false);
  };

  // Handle KCB Buni STK Push Payment
  const handleBuniPushPayment = async () => {
    if (!companyId || !buniPhoneNumber || totals.total <= 0) {
      alert('Please enter customer phone number');
      return;
    }

    try {
      setIsPushingBuniPayment(true);

      // Get company to access Buni config
      const company = await getCompany(companyId);
      if (!company) {
        alert('Company not found. Please try again.');
        setIsPushingBuniPayment(false);
        return;
      }

      // Get BUNI config for this branch (checks branchConfigs array, then legacy branchId, then company-wide)
      const { getBuniConfigForBranch } = await import('@/lib/services/buni');
      const buniConfig = getBuniConfigForBranch(company.settings.buni, branchId);

      // Validate Buni configuration is active and complete
      if (!buniConfig?.isActive) {
        alert('KCB Buni API is not enabled. Please enable it in Admin > KCB Buni settings.');
        setIsPushingBuniPayment(false);
        return;
      }

      // Import credential validation function
      const { isBuniCredentialsComplete } = await import('@/lib/services/buni');
      
      // Validate that all credentials are complete
      if (!isBuniCredentialsComplete(buniConfig)) {
        alert('KCB Buni API credentials are incomplete. Please configure all required credentials (Consumer Key, Consumer Secret, Short Code, and Pass Key) in Admin > KCB Buni settings.');
        setIsPushingBuniPayment(false);
        return;
      }

      // Format phone number (same format as M-Pesa)
      let formattedPhone: string;
      try {
        formattedPhone = formatPhoneNumber(buniPhoneNumber);
      } catch (error: any) {
        alert(`Invalid phone number: ${error.message}`);
        setIsPushingBuniPayment(false);
        return;
      }

      // Call server-side API route to avoid CORS issues
      const response = await fetch('/api/buni/stk-push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          config: buniConfig,
          phoneNumber: formattedPhone,
          amount: totals.total,
          accountReference: buniConfig.accountReference || `POS-${Date.now()}`,
          transactionDesc: buniConfig.transactionDesc || 'POS Payment',
          callbackUrl: buniConfig.callbackUrl,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        alert(`Failed to push payment: ${errorData.errorMessage || 'Unknown error'}`);
        setIsPushingBuniPayment(false);
        return;
      }

      const stkResponse = await response.json();

      if (stkResponse.success && stkResponse.checkoutRequestID) {
        setBuniCheckoutRequestID(stkResponse.checkoutRequestID);
        setPaymentDetails({
          ...paymentDetails,
          buniCheckoutRequestID: stkResponse.checkoutRequestID,
          buniMerchantRequestID: stkResponse.merchantRequestID,
          buniStatus: 'pending',
          buniPhoneNumber: formattedPhone,
        });
        
        // Automatically set the payment amount for the bank account
        const bankAccount = posAccounts.find(a => a.type === 'bank' && a.bankName?.toLowerCase().includes('kcb'));
        if (bankAccount) {
          setAccountPayments(prev => ({
            ...prev,
            [bankAccount.id]: totals.total.toString()
          }));
        }
        
        alert(`Payment request sent! ${stkResponse.customerMessage || 'Please check your phone to complete payment.'}`);
      } else {
        alert(`Failed to push payment: ${stkResponse.errorMessage || 'Unknown error'}`);
      }
    } catch (error: any) {
      console.error('Error pushing Buni payment:', error);
      alert(`Error: ${error.message || 'Failed to push payment'}`);
    } finally {
      setIsPushingBuniPayment(false);
    }
  };

  // Handle Lipana M-Pesa Send Money STK Push Payment
  const handleLipanaPushPayment = async () => {
    if (!companyId || !lipanaPhoneNumber || totals.total <= 0) {
      alert('Please enter customer phone number');
      return;
    }

    // Validate minimum amount
    if (totals.total < 10) {
      alert('Minimum transaction amount is Ksh 10');
      return;
    }

    try {
      setIsPushingLipanaPayment(true);

      // Get company to access Lipana config
      const company = await getCompany(companyId);
      if (!company) {
        alert('Company not found. Please try again.');
        setIsPushingLipanaPayment(false);
        return;
      }

      // Get Lipana config (company-wide for now)
      const { getLipanaConfigForBranch } = await import('@/lib/services/lipana');
      const lipanaConfig = getLipanaConfigForBranch(company.settings.lipana, branchId);

      // Validate Lipana configuration is active
      if (!lipanaConfig || !lipanaConfig.isActive) {
        alert('Lipana M-Pesa Send Money is not enabled. Please enable it in Admin > Lipana M-Pesa settings.');
        setIsPushingLipanaPayment(false);
        return;
      }

      // Validate credentials
      const { isLipanaCredentialsComplete } = await import('@/lib/services/lipana');
      if (!isLipanaCredentialsComplete(lipanaConfig)) {
        alert('Lipana API key is not configured. Please configure it in Admin > Lipana M-Pesa settings.');
        setIsPushingLipanaPayment(false);
        return;
      }

      // Format phone number
      let formattedPhone: string;
      try {
        formattedPhone = formatPhoneNumber(lipanaPhoneNumber);
      } catch (error: any) {
        alert(`Invalid phone number: ${error.message}`);
        setIsPushingLipanaPayment(false);
        return;
      }

      // Call server-side API route
      const response = await fetch('/api/lipana/stk-push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: formattedPhone,
          amount: totals.total,
          companyId,
          branchId,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        alert(`Failed to push payment: ${errorData.error || 'Unknown error'}`);
        setIsPushingLipanaPayment(false);
        return;
      }

      const stkResponse = await response.json();

      if (stkResponse.success && stkResponse.checkoutRequestID) {
        setLipanaCheckoutRequestID(stkResponse.checkoutRequestID);
        setPaymentDetails({
          ...paymentDetails,
          lipanaTransactionId: stkResponse.transactionId,
          lipanaCheckoutRequestID: stkResponse.checkoutRequestID,
          lipanaStatus: 'pending',
          lipanaPhoneNumber: formattedPhone,
          lipanaAmount: totals.total,
        });
        
        alert(`Payment request sent! Please check your phone to complete payment.`);
      } else {
        alert(`Failed to push payment: ${stkResponse.error || 'Unknown error'}`);
      }
    } catch (error: any) {
      console.error('Error pushing Lipana payment:', error);
      alert(`Error: ${error.message || 'Failed to push payment'}`);
    } finally {
      setIsPushingLipanaPayment(false);
    }
  };

  // M-Pesa payment removed - will be re-implemented later
  const handleMpesaPushPayment = async () => {
    alert('M-Pesa payment is temporarily disabled. Will be re-implemented soon.');
    return;
    /* Removed M-Pesa payment code - will be re-implemented
    if (!companyId || !mpesaPhoneNumber || totals.total <= 0) {
      alert('Please enter customer phone number');
      return;
    }

    try {
      setIsPushingPayment(true);

      // Get company to access Daraja config
      const company = await getCompany(companyId);
      if (!company) {
        alert('Company not found. Please try again.');
        setIsPushingPayment(false);
        return;
      }

      const darajaConfig = company.settings.daraja;
      
      // Validate Daraja configuration is active and complete
      if (!darajaConfig?.isActive) {
        alert('M-Pesa Daraja API is not enabled. Please enable it in Admin > M-Pesa Daraja settings.');
        setIsPushingPayment(false);
        return;
      }

      // Import credential validation function
      const { isDarajaCredentialsComplete } = await import('@/lib/services/daraja');
      
      // Validate that all credentials are complete
      if (!isDarajaCredentialsComplete(darajaConfig)) {
        alert('M-Pesa Daraja API credentials are incomplete. Please configure all required credentials (Consumer Key, Consumer Secret, Short Code, and Pass Key) in Admin > M-Pesa Daraja settings.');
        setIsPushingPayment(false);
        return;
      }

      // Format phone number
      let formattedPhone: string;
      try {
        formattedPhone = formatPhoneNumberForMpesa(mpesaPhoneNumber);
      } catch (error: any) {
        alert(`Invalid phone number: ${error.message}`);
        setIsPushingPayment(false);
        return;
      }

      // Call server-side API route to avoid CORS issues
      const response = await fetch('/api/daraja/stk-push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          config: darajaConfig,
          phoneNumber: formattedPhone,
          amount: totals.total,
          accountReference: darajaConfig.accountReference || `POS-${Date.now()}`,
          transactionDesc: darajaConfig.transactionDesc || 'POS Payment',
          callbackUrl: darajaConfig.callbackUrl,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        let errorMessage = errorData.errorMessage || 'Unknown error';
        
        // Provide helpful guidance for localhost errors
        if (errorData.errorCode === 'CALLBACK_URL_ERROR' || errorMessage.includes('localhost')) {
          errorMessage = `❌ Localhost Error: Safaricom cannot reach localhost URLs.\n\n` +
            `To test M-Pesa payments on localhost:\n` +
            `1. Install ngrok: https://ngrok.com/\n` +
            `2. Run: ngrok http 3000\n` +
            `3. Copy the HTTPS URL (e.g., https://abc123.ngrok.io)\n` +
            `4. Update Callback URL in Admin > M-Pesa Daraja settings:\n` +
            `   ${errorData.suggestedUrl || 'https://your-ngrok-url.ngrok.io/api/daraja/callback'}\n\n` +
            `Or deploy to production for testing.`;
        }
        
        alert(`Failed to push payment:\n\n${errorMessage}`);
        setIsPushingPayment(false);
        return;
      }

      const stkResponse = await response.json();

      if (stkResponse.success && stkResponse.checkoutRequestID) {
        setMpesaCheckoutRequestID(stkResponse.checkoutRequestID);
        setMpesaRetryCount(0); // Reset retry count on success
        setPaymentDetails({
          ...paymentDetails,
          mpesaCheckoutRequestID: stkResponse.checkoutRequestID,
          mpesaMerchantRequestID: stkResponse.merchantRequestID,
          mpesaStatus: 'pending',
          mpesaPhoneNumber: formattedPhone,
        });
        
        // Automatically set the payment amount for the M-Pesa account
        const mpesaAccount = posAccounts.find(a => a.type === 'mpesa');
        if (mpesaAccount) {
          setAccountPayments(prev => ({
            ...prev,
            [mpesaAccount.id]: totals.total.toString()
          }));
        }
        
        alert(`Payment request sent! ${stkResponse.customerMessage || 'Please check your phone to complete payment.'}`);
      } else {
        // Check if we should retry (max 3 retries)
        const shouldRetry = mpesaRetryCount < 3 && 
          (stkResponse.errorCode === 'NETWORK_ERROR' || 
           stkResponse.errorCode === 'TIMEOUT' ||
           stkResponse.responseCode === '500');
        
        if (shouldRetry) {
          const retryDelay = Math.min(1000 * Math.pow(2, mpesaRetryCount), 10000); // Exponential backoff, max 10s
          setMpesaRetryCount(prev => prev + 1);
          
          alert(`Payment request failed. Retrying in ${retryDelay / 1000} seconds... (Attempt ${mpesaRetryCount + 1}/3)`);
          
          const timeoutId = setTimeout(() => {
            handleMpesaPushPayment(); // Retry
          }, retryDelay);
          
          setMpesaRetryTimeout(timeoutId);
        } else {
          alert(`Failed to push payment: ${stkResponse.errorMessage || 'Unknown error'}`);
          setMpesaRetryCount(0); // Reset retry count
        }
      }
    } catch (error: any) {
      console.error('Error pushing M-Pesa payment:', error);
      
      // Check if we should retry on network errors
      const shouldRetry = mpesaRetryCount < 3 && 
        (error.message?.includes('network') || 
         error.message?.includes('timeout') ||
         error.message?.includes('fetch'));
      
      if (shouldRetry) {
        const retryDelay = Math.min(1000 * Math.pow(2, mpesaRetryCount), 10000);
        setMpesaRetryCount(prev => prev + 1);
        
        alert(`Network error. Retrying in ${retryDelay / 1000} seconds... (Attempt ${mpesaRetryCount + 1}/3)`);
        
        const timeoutId = setTimeout(() => {
          handleMpesaPushPayment(); // Retry
        }, retryDelay);
        
        setMpesaRetryTimeout(timeoutId);
      } else {
        alert(`Error: ${error.message || 'Failed to push payment'}`);
        setMpesaRetryCount(0);
        setIsPushingPayment(false);
      }
    }
    */
  };

  const handleCompleteSale = async (action: 'save' | 'save-print' | 'save-print-share' | 'print' | 'share') => {
    if (!companyId || !branchId || !userProfile?.id) {
      alert('Missing required information. Please refresh the page.');
      return;
    }

    // Validate customer for credit sales
    if (isCustomerRequired && !selectedCustomer) {
      alert('Please select a customer for credit sales');
      return;
    }

    // Determine payment method and details
    let finalPaymentMethod: PaymentMethod = paymentMethod;
    let finalPaymentDetails: any = { ...paymentDetails };
    const accountPaymentsList: Array<{ accountId: string; amount: number; accountName: string }> = [];

    // For credit sales, remaining balance should be > 0
    if (isCredit) {
      if (remainingBalance <= 0) {
        alert('Credit sales must have a remaining balance. Please adjust payment amounts.');
        return;
      }
      // For credit sales, we'll use MIXED or handle it differently
      finalPaymentMethod = PaymentMethod.MIXED;
    } else {
      // Calculate total from account payments
      let totalAccountPayments = 0;
      Object.entries(accountPayments).forEach(([accountId, amount]) => {
        const paymentAmount = parseFloat(amount) || 0;
        if (paymentAmount > 0) {
          const account = posAccounts.find(a => a.id === accountId);
          if (account) {
            accountPaymentsList.push({
              accountId,
              amount: paymentAmount,
              accountName: account.name,
            });
            totalAccountPayments += paymentAmount;
          }
        }
      });

      // If using account-based payments
      if (accountPaymentsList.length > 0) {
        // Validate payment is sufficient (allow overpayment for change)
        if (totalAccountPayments < totals.total - 0.01) {
          alert(`Payment incomplete. Total: ${formatCurrency(totals.total)}, Paid: ${formatCurrency(totalAccountPayments)}`);
          return;
        }
        // If overpaid, calculate change and update payment details
        if (totalAccountPayments > totals.total) {
          const change = totalAccountPayments - totals.total;
          // Find cash account to set change
          const cashAccount = posAccounts.find(a => a.type === 'cash' && accountPayments[a.id]);
          if (cashAccount) {
            finalPaymentDetails.change = change;
            finalPaymentDetails.cashAmount = parseFloat(accountPayments[cashAccount.id] || '0');
          }
        }
        // Use the first account's type to determine payment method
        const firstAccount = posAccounts.find(a => a.id === accountPaymentsList[0].accountId);
        if (firstAccount) {
          finalPaymentMethod = firstAccount.type === 'cash' ? PaymentMethod.CASH :
                              firstAccount.type === 'mpesa' ? PaymentMethod.MPESA :
                              firstAccount.type === 'card' ? PaymentMethod.CARD :
                              firstAccount.type === 'bank' ? PaymentMethod.BANK_TRANSFER :
                              PaymentMethod.MIXED;
        }
      } else {
        // Fallback to old payment method system
        if (splitPayments.length > 0) {
          finalPaymentMethod = splitPayments[0].method;
          finalPaymentDetails = splitPayments[0].details || {};
        } else if (paymentMethod) {
          finalPaymentMethod = paymentMethod;
        }

        // Validate payment is complete (allow small rounding differences)
        if (remainingBalance > 0.01) {
          alert(`Payment incomplete. Remaining balance: ${formatCurrency(remainingBalance)}`);
          return;
        }
      }
    }

    setIsProcessing(true);
    setSuccessMessage(null);
    setTransactionId(null);

    try {
      // Get product SKUs, cost prices, and inventory quantities
      const productData = await Promise.all(
        cart.map(async (item) => {
          try {
            const { getProduct } = await import('@/lib/services/products');
            const { getInventory } = await import('@/lib/services/inventory');
            const product = await getProduct(item.productId);
            const inventory = await getInventory(companyId, branchId, item.productId);
            const currentQuantity = inventory?.quantity || 0;
            
            return { 
              productId: item.productId, 
              sku: product?.sku || item.productId.substring(0, 20),
              costPrice: product?.costPrice || 0,
              inventoryQuantity: currentQuantity
            };
          } catch {
            return { 
              productId: item.productId, 
              sku: item.productId.substring(0, 20),
              costPrice: 0,
              inventoryQuantity: 0
            };
          }
        })
      );
      const skuMap = new Map(productData.map(p => [p.productId, p.sku]));
      const costPriceMap = new Map(productData.map(p => [p.productId, p.costPrice]));
      const inventoryMap = new Map(productData.map(p => [p.productId, p.inventoryQuantity]));

      // Convert cart items to transaction items with profit calculation
      const transactionItems = cart.map(item => {
        // Calculate tax rate from tax type
        let taxRate = 0;
        if (item.taxType === 'vat_16') {
          taxRate = 0.16;
        }
        
        // Check inventory - if 0 or negative, mark as OOS
        const inventoryQuantity = inventoryMap.get(item.productId) || 0;
        const isOOS = inventoryQuantity <= 0 || inventoryQuantity < item.quantity;
        
        // Get cost price - if OOS, set to 0 (will be updated when purchase is entered)
        const costPrice = isOOS ? 0 : (costPriceMap.get(item.productId) || 0);
        
        // Calculate profit per item: (unitPrice - costPrice) * quantity - discountAmount
        // Note: profit is calculated before tax, as tax is not part of profit
        // If OOS, profit will be recalculated when purchase is entered
        const itemProfit = (item.unitPrice - costPrice) * item.quantity - (item.discountAmount || 0);
        
        return {
          productId: item.productId,
          productName: item.productName,
          sku: skuMap.get(item.productId), // Add SKU for eTIMS compliance
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          costPrice, // Store cost price (0 if OOS, will be updated when purchase is entered)
          oos: isOOS, // Mark as OOS if inventory is 0 or negative
          taxRate,
          taxAmount: item.taxAmount,
          discountAmount: item.discountAmount || 0,
          total: item.total,
          profit: itemProfit, // Store profit per item (will be recalculated if OOS)
        };
      });

      // Determine invoice type
      let invoiceType: 'sale' | 'credit' | 'refund' | 'credit_note' = 'sale';
      if (isCredit) {
        invoiceType = 'credit';
      }

      // M-Pesa payment details removed - will be re-implemented with Daraja
      // if (mpesaCheckoutRequestID || paymentDetails.mpesaCheckoutRequestID) {
      //   finalPaymentDetails.mpesaCheckoutRequestID = mpesaCheckoutRequestID || paymentDetails.mpesaCheckoutRequestID;
      //   finalPaymentDetails.mpesaMerchantRequestID = paymentDetails.mpesaMerchantRequestID;
      //   finalPaymentDetails.mpesaStatus = paymentDetails.mpesaStatus || 'pending';
      //   finalPaymentDetails.mpesaPhoneNumber = paymentDetails.mpesaPhoneNumber;
      // }

      // Create transaction
      // Build transaction data, only including customerId if customer is selected
      const transactionData: any = {
        companyId,
        branchId,
        items: transactionItems,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        total: totals.total,
        paymentMethod: finalPaymentMethod,
        paymentDetails: finalPaymentDetails,
        invoiceType, // Add invoice type for eTIMS
        status: TransactionStatus.COMPLETED,
        cashierId: userProfile.id,
      };

      // Only include customerId if customer is selected
      if (selectedCustomer?.id) {
        transactionData.customerId = selectedCustomer.id;
      }

      // Only include notes if provided
      if (notes && notes.trim()) {
        transactionData.notes = notes.trim();
      }

      // Check if SMS should be sent (always send if enabled in settings - controlled by company SMS config)
      const sendSMS = true; // Always send automatic SMS if enabled in company settings
      
      const transactionId = await createSaleTransaction(transactionData, { sendSMS });

      // Create accounting entry (pay-in) for non-credit sales
      if (!isCredit && totals.total > 0) {
        try {
          // Get default cash account or first available account (fallback only)
          const { getAccounts } = await import('@/lib/services/accounts');
          const accounts = await getAccounts(companyId, branchId);
          const cashAccount = accounts.find(a => a.type === 'cash') || accounts[0];
          
          if (cashAccount) {
            // For split payments, create multiple pay-ins
            if (splitPayments.length > 0) {
              for (const payment of splitPayments) {
                const account = accounts.find(a => {
                  if (payment.method === PaymentMethod.CASH) return a.type === 'cash';
                  if (payment.method === PaymentMethod.MPESA) return a.type === 'mpesa';
                  if (payment.method === PaymentMethod.CARD) return a.type === 'card';
                  return false;
                }) || cashAccount;

                await createPayInFromSale(
                  transactionId,
                  companyId,
                  branchId,
                  account.id,
                  payment.amount,
                  payment.method,
                  userProfile.id
                );
              }
            } else {
              // Single payment
              await createPayInFromSale(
                transactionId,
                companyId,
                branchId,
                cashAccount.id,
                totals.total,
                finalPaymentMethod,
                userProfile.id
              );
            }
          }
        } catch (accountingError) {
          console.error('Error creating accounting entry:', accountingError);
          // Don't fail the transaction if accounting fails
        }
      }

      // Update customer balance for credit sales
      if (isCredit && selectedCustomer) {
        try {
          const { updateCustomerBalance } = await import('@/lib/services/customers');
          await updateCustomerBalance(selectedCustomer.id, totals.total);
        } catch (error) {
          console.error('Error updating customer balance:', error);
          // Don't fail the transaction
        }
      }

      setTransactionId(transactionId);
      setSuccessMessage(`Transaction completed successfully! Transaction #${transactionId.substring(0, 8)}`);

      // Clear cart after a delay
      setTimeout(() => {
        clearCart();
        setSuccessMessage(null);
        setTransactionId(null);
        setCashAmount('');
        setNotes('');
        // Clear account payments
        const clearedPayments: Record<string, string> = {};
        posAccounts.forEach(account => {
          clearedPayments[account.id] = '';
        });
        setAccountPayments(clearedPayments);
      }, 3000);

      // Handle action-specific tasks
      // Always fetch transaction data for potential use
      try {
        const [transaction, branch, company] = await Promise.all([
          getTransaction(transactionId),
          branchId ? getBranch(branchId) : Promise.resolve(null),
          companyId ? getCompany(companyId) : Promise.resolve(null)
        ]);
        
        if (transaction) {
          setReceiptTransaction(transaction);
          setReceiptBranch(branch);
          setReceiptCompany(company);
          
          // Handle SMS sending for save-print-share action
          if (action === 'save-print-share' && selectedCustomer?.phone) {
            try {
              // Calculate total paid from transaction payment details
              let calculatedTotalPaid = transaction.total;
              if (transaction.paymentDetails) {
                // Calculate from payment details (sum of all payment amounts)
                calculatedTotalPaid = 
                  (transaction.paymentDetails.cashAmount || 0) +
                  (transaction.paymentDetails.mpesaAmount || 0) +
                  (transaction.paymentDetails.buniAmount || 0) +
                  (transaction.paymentDetails.lipanaAmount || 0) +
                  (transaction.paymentDetails.cardAmount || 0) +
                  (transaction.paymentDetails.bankTransferAmount || 0);
                
                // If no payment details found or calculated amount is 0, 
                // assume fully paid for non-credit sales (cash payment may not store amount in paymentDetails)
                if (calculatedTotalPaid === 0 && transaction.invoiceType !== 'credit') {
                  calculatedTotalPaid = transaction.total;
                }
              }
              
              await handleSendSaleSMS(transactionId, transaction.total, calculatedTotalPaid);
            } catch (error) {
              console.error('Error sending sale SMS:', error);
              // Don't show alert to user - SMS failure shouldn't block the sale
            }
          }
          
          if (action === 'save-print' || action === 'save-print-share') {
            // Save & Print: Save transaction AND automatically open print dialog
            setShowReceipt(true);
            setShowPDFDownload(true);
            // Automatically trigger print dialog after a short delay
            setTimeout(() => {
              window.print();
            }, 500);
          } else if (action === 'save') {
            setShowPDFDownload(true);
          } else if (action === 'print') {
            // Print: Only print (for reprinting already-saved transactions)
            // If transaction is already saved, just print it
            // If not saved yet, it will be saved first by handleCompleteSale
            setShowReceipt(true);
            setShowPDFDownload(true);
            // Trigger print after a short delay
            setTimeout(() => {
              window.print();
            }, 500);
          } else if (action === 'share') {
            // Share functionality - trigger after transaction is loaded
            setShowPDFDownload(true);
            setTimeout(async () => {
              await handleShareReceipt(transactionId);
            }, 500);
          }
        }
      } catch (error) {
        console.error('Error loading transaction:', error);
      }


    } catch (error: any) {
      console.error('Error completing sale:', error);
      alert(error.message || 'Failed to complete sale. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (actionDropdownRef.current && !actionDropdownRef.current.contains(event.target as Node)) {
        setShowActionDropdown(false);
      }
    };

    if (showActionDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showActionDropdown]);

  // Handle sending sale SMS to customer
  const handleSendSaleSMS = async (transactionId: string, total: number, amountPaid: number) => {
    if (!selectedCustomer?.phone || !companyId) {
      return;
    }

    try {
      // Get transaction details
      const transaction = await getTransaction(transactionId);
      if (!transaction) {
        console.error('Transaction not found for SMS');
        return;
      }

      // Get SMS configuration (uses platform ballistics credentials)
      const { getSMSConfigForSending } = await import('@/lib/services/sms-config');
      const smsConfigResult = await getSMSConfigForSending(companyId);
      
      if (!smsConfigResult.canSend || !smsConfigResult.config) {
        console.warn('SMS service not available:', smsConfigResult.error);
        return;
      }

      // Determine payment status
      let paymentStatus: string;
      if (amountPaid >= total) {
        paymentStatus = 'Fully Paid';
      } else if (amountPaid > 0) {
        paymentStatus = 'Partially Paid';
      } else {
        paymentStatus = 'Unpaid';
      }

      // Format SMS message
      const message = `Sale Receipt\nID: ${transaction.transactionNumber}\nTotal: ${formatCurrency(total)}\nPaid: ${formatCurrency(amountPaid)}\nStatus: ${paymentStatus}\nThank you for your business!`;

      // Send SMS using platform ballistics credentials
      const { sendSMS } = await import('@/lib/services/sms');
      const result = await sendSMS(smsConfigResult.config, {
        to: selectedCustomer.phone,
        message: message,
      });

      if (result.success) {
        console.log('Sale SMS sent successfully to', selectedCustomer.phone);
      } else {
        console.error('Failed to send sale SMS:', result.errorMessage);
      }
    } catch (error) {
      console.error('Error sending sale SMS:', error);
    }
  };

  // Handle share functionality
  const handleShareReceipt = async (transactionIdToShare?: string) => {
    // Wait a bit for transaction data to be available
    let transaction = receiptTransaction;
    if (!transaction && transactionIdToShare) {
      try {
        transaction = await getTransaction(transactionIdToShare);
        if (transaction) {
          setReceiptTransaction(transaction);
        }
      } catch (error) {
        console.error('Error loading transaction for share:', error);
      }
    }

    if (!transaction) {
      alert('Transaction not found. Please try again.');
      return;
    }

    if (!selectedCustomer) {
      alert('Customer information is required for sharing. Please select a customer.');
      return;
    }

    try {
      // Generate receipt text content
      const receiptText = `Receipt #${transaction.transactionNumber}\n` +
        `Date: ${new Date(transaction.createdAt?.toDate?.() || transaction.createdAt).toLocaleString()}\n` +
        `Customer: ${selectedCustomer.name}\n` +
        `Total: ${formatCurrency(transaction.total)}\n` +
        `Items:\n${transaction.items.map((item: any, idx: number) => 
          `${idx + 1}. ${item.productName} x${item.quantity} @ ${formatCurrency(item.unitPrice)} = ${formatCurrency(item.total)}`
        ).join('\n')}\n` +
        `\nThank you for your purchase!`;

      const customerPhone = selectedCustomer.phone;
      const customerEmail = selectedCustomer.email;

      if (customerPhone) {
        // Share via WhatsApp using UMSComms API
        const { shareViaWhatsApp } = await import('@/lib/utils/share');
        await shareViaWhatsApp(receiptText, customerPhone, companyId, userProfile?.id);
      } else if (customerEmail) {
        // Share via Email
        const subject = encodeURIComponent(`Receipt #${transaction.transactionNumber}`);
        const body = encodeURIComponent(receiptText);
        window.location.href = `mailto:${customerEmail}?subject=${subject}&body=${body}`;
      } else {
        // Copy to clipboard as fallback
        await navigator.clipboard.writeText(receiptText);
        alert('Receipt details copied to clipboard!');
      }
    } catch (error) {
      console.error('Error sharing receipt:', error);
      alert('Failed to share receipt. Please try again.');
    }
  };

  // Handle action selection from dropdown
  const handleActionSelect = (action: 'save' | 'save-print' | 'save-print-share' | 'print' | 'share') => {
    setSelectedAction(action);
    setShowActionDropdown(false);
    // The actual execution happens when the button is clicked, not when selecting from dropdown
  };

  // Handle executing the selected action
  const handleExecuteSelectedAction = async () => {
    if (!canCompleteSale || isProcessing) return;
    
    // Complete the sale with the selected action
    // The action will be handled in handleCompleteSale after saving
    await handleCompleteSale(selectedAction);
  };

  const handleHoldSale = async () => {
    if (!companyId || !branchId || !userProfile?.id) {
      alert('Missing required information. Please refresh the page.');
      return;
    }

    if (cart.length === 0) {
      alert('Cart is empty. Nothing to hold.');
      return;
    }

    try {
      setIsHolding(true);
      await holdSale(
        companyId,
        branchId,
        cart,
        selectedCustomer,
        isCredit,
        isWholesale,
        notes,
        accountPayments,
        totals,
        userProfile.id
      );

      // Reload held sales
      const sales = await getHeldSales(companyId, branchId);
      setHeldSales(sales);

      // Clear cart after holding
      clearCart();
      setAccountPayments({});
      setSelectedCustomer(null);
      setNotes('');
      setIsCredit(false);
      setIsWholesale(false);

      alert('Sale held successfully!');
    } catch (error: any) {
      console.error('Error holding sale:', error);
      alert(`Failed to hold sale: ${error.message || 'Unknown error'}`);
    } finally {
      setIsHolding(false);
    }
  };

  const handleRestoreHeldSale = async (heldSale: HeldSale) => {
    try {
      // Restore cart items
      heldSale.cart.forEach((item: any) => {
        addToCart({
          productId: item.productId,
          productName: item.productName,
          unit: item.unit,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
          taxType: item.taxType,
          pricingType: item.pricingType,
        });
      });

      // Restore other state
      if (heldSale.selectedCustomer) {
        setSelectedCustomer(heldSale.selectedCustomer);
      }
      setIsCredit(heldSale.isCredit);
      setIsWholesale(heldSale.isWholesale);
      setNotes(heldSale.notes);
      setAccountPayments(heldSale.accountPayments);

      // Delete the held sale
      await deleteHeldSale(heldSale.id);
      
      // Reload held sales
      const sales = await getHeldSales(companyId!, branchId!);
      setHeldSales(sales);
      setShowHeldSales(false);

      alert('Held sale restored successfully!');
    } catch (error: any) {
      console.error('Error restoring held sale:', error);
      alert(`Failed to restore held sale: ${error.message || 'Unknown error'}`);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent shortcuts when typing in inputs/textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        // Allow Tab shortcut even in inputs
        if (e.key === 'Tab' && lastAddedProductId && !e.shiftKey) {
          e.preventDefault();
          const quantityInput = quantityInputRefs.current[lastAddedProductId];
          if (quantityInput) {
            quantityInput.focus();
            quantityInput.select();
          }
          return;
        }
        // Don't handle other shortcuts when in input fields
        return;
      }

      // F1 - Focus on item search
      if (e.key === 'F1') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      
      // F2 - Focus on first payment account
      if (e.key === 'F2') {
        e.preventDefault();
        if (posAccounts.length > 0 && !isCredit) {
          firstPaymentAccountRef.current?.focus();
        }
      }
      
      // F3 - Save sale
      if (e.key === 'F3') {
        e.preventDefault();
        const canComplete = cart.length > 0 && totals.total > 0 && (!isCredit || selectedCustomer !== null) && companyId && branchId;
        if (canComplete) {
          handleCompleteSale('save');
        }
      }
      
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart.length, totals.total, isCredit, selectedCustomer, companyId, branchId, posAccounts.length, lastAddedProductId, handleCompleteSale]);

  return (
    <React.Fragment>
      {/* Receipt Print Component (Browser Print) */}
      {showReceipt && receiptTransaction && (
        <ReceiptPrint
          transaction={receiptTransaction}
          branch={receiptBranch}
          printMode={receiptBranch?.settings?.receiptPrintingDetails?.printMode || 'thermal'}
          onPrintComplete={() => {
            setShowReceipt(false);
            // Don't clear transaction data yet - keep for PDF download
          }}
        />
      )}

      {/* eTIMS Fiscalization Notification - Reprint Receipt */}
      {showReprintNotification && fiscalizedTransactionId && (
        <div className="fixed top-4 right-4 z-50 bg-green-50 border border-green-200 rounded-lg shadow-lg p-4 max-w-md">
          <div className="flex items-start gap-3">
            <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-green-900 mb-1">Receipt Fiscalized</h3>
              <p className="text-sm text-green-700 mb-3">
                Your receipt has been fiscalized with eTIMS. You can now reprint it with fiscal data.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Printer className="w-4 h-4" />}
                  onClick={async () => {
                    try {
                      const { getTransaction } = await import('@/lib/services/pos');
                      const { getBranch } = await import('@/lib/services/branches');
                      const { getCompany } = await import('@/lib/services/companies');
                      
                      const [transaction, branch, company] = await Promise.all([
                        fiscalizedTransactionId ? getTransaction(fiscalizedTransactionId) : Promise.resolve(null),
                        branchId ? getBranch(branchId) : Promise.resolve(null),
                        companyId ? getCompany(companyId) : Promise.resolve(null)
                      ]);
                      
                      if (transaction) {
                        setReceiptTransaction(transaction);
                        setReceiptBranch(branch);
                        setReceiptCompany(company);
                        setShowReceipt(true);
                        setShowPDFDownload(true);
                        setShowReprintNotification(false);
                      }
                    } catch (error) {
                      console.error('Error loading transaction for reprint:', error);
                      alert('Failed to load transaction for reprint');
                    }
                  }}
                >
                  Reprint Receipt
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowReprintNotification(false);
                    setFiscalizedTransactionId(null);
                  }}
                >
                  Dismiss
                </Button>
              </div>
            </div>
            <button
              onClick={() => {
                setShowReprintNotification(false);
                setFiscalizedTransactionId(null);
              }}
              className="text-green-600 hover:text-green-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* PDF Download Component - Floating Button */}
      {showPDFDownload && receiptTransaction && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
          <ReceiptPDF
            transaction={receiptTransaction}
            branch={receiptBranch}
            company={receiptCompany}
            onDownloadComplete={() => {
              // PDF downloaded successfully
            }}
          >
            <Button
              variant="gradient"
              size="lg"
              icon={<Printer className="w-5 h-5" />}
              className="shadow-lg"
            >
              Download PDF Receipt
            </Button>
          </ReceiptPDF>
          {receiptTransaction.isFiscalized && (
            <Button
              variant="primary"
              size="sm"
              icon={<Printer className="w-4 h-4" />}
              onClick={() => {
                setShowReceipt(true);
              }}
            >
              Print Receipt
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setShowPDFDownload(false);
              setShowReceipt(false);
              setReceiptTransaction(null);
              setReceiptBranch(null);
              setReceiptCompany(null);
            }}
            className="w-full"
          >
            Close
          </Button>
        </div>
      )}

      {/* Branch Selection Error Dialog */}
      {showBranchWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0">
                <AlertCircle className="w-8 h-8 text-amber-500" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  Branch Selection Required
                </h3>
                <p className="text-sm text-gray-600 mb-4">
                  Please select a branch from the header to use the POS system.
                </p>
                <div className="flex justify-end">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setBranchWarningDismissed(true);
                    }}
                  >
                    OK
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row h-full w-full bg-gray-50">
      
      {/* Left Side - Product Search & Cart */}
      <div className="w-full lg:w-[60%] flex flex-col border-r-0 lg:border-r border-gray-200 flex-1 min-h-0">
        {/* Item Search */}
        <div className="relative p-3 sm:p-4 border-b border-gray-200 bg-white flex-shrink-0 safe-area-top">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-gray-400" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search products or scan barcode..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchResults(true);
                  setFocusedResultIndex(-1);
                }}
                onFocus={() => searchQuery && setShowSearchResults(true)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && showSearchResults && searchResults.length > 0) {
                    e.preventDefault();
                    setFocusedResultIndex(0);
                    searchResultRefs.current[0]?.focus();
                  } else if (e.key === 'Enter' && showSearchResults && searchResults.length > 0) {
                    e.preventDefault();
                    // Add the focused item, or first available if none focused
                    if (focusedResultIndex >= 0 && focusedResultIndex < searchResults.length) {
                      const focusedProduct = searchResults[focusedResultIndex];
                      const qty = productInventory[focusedProduct.id] ?? null;
                      if (qty === null || qty > 0) {
                        handleAddProduct(focusedProduct);
                      }
                    } else {
                      // Add first available (non-out-of-stock) product
                      const firstAvailable = searchResults.find(p => {
                        const qty = productInventory[p.id] ?? null;
                        return qty === null || qty > 0;
                      });
                      if (firstAvailable) {
                        handleAddProduct(firstAvailable);
                      }
                    }
                  } else if (e.key === 'Escape') {
                    setShowSearchResults(false);
                    setFocusedResultIndex(-1);
                  }
                }}
                className="w-full pl-9 sm:pl-10 pr-4 py-2.5 sm:py-3 text-sm sm:text-base border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] touch-manipulation transition-all"
                autoFocus
                aria-label="Search products or scan barcode"
              />
            </div>
            {/* Quick Add Item Button - Only show if feature is enabled */}
            {companySettings?.posQuickAddItems && branchId && (
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="w-4 h-4" />}
                onClick={() => setShowQuickAddModal(true)}
                className="flex-shrink-0"
              >
                <span className="hidden sm:inline">Add Item</span>
                <span className="sm:hidden">Add</span>
              </Button>
            )}
          </div>
            
            {/* Search Results Dropdown */}
            {showSearchResults && searchResults.length > 0 && (
              <div className="search-results-dropdown absolute z-50 left-3 sm:left-4 right-3 sm:right-4 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-[60vh] sm:max-h-96 overflow-y-auto mobile-scroll">
                {searchResults.map((product, index) => {
                  const quantity = productInventory[product.id] ?? null;
                  const isOutOfStock = quantity !== null && quantity <= 0;
                  const isLowStock = quantity !== null && quantity > 0 && quantity <= 10;
                  const isInStock = quantity !== null && quantity > 10;
                  
                  // Determine stock indicator color and text
                  let stockColor = 'text-gray-500';
                  let stockBgColor = 'bg-gray-100';
                  let stockText = 'Loading...';
                  let stockIcon = null;

                  if (quantity !== null) {
                    if (isOutOfStock) {
                      stockColor = 'text-red-600';
                      stockBgColor = 'bg-red-50';
                      stockText = 'Out of Stock';
                      stockIcon = <AlertCircle className="w-3.5 h-3.5" />;
                    } else if (isLowStock) {
                      stockColor = 'text-orange-600';
                      stockBgColor = 'bg-orange-50';
                      stockText = `Low Stock (${quantity})`;
                      stockIcon = <AlertTriangle className="w-3.5 h-3.5" />;
                    } else {
                      stockColor = 'text-green-600';
                      stockBgColor = 'bg-green-50';
                      stockText = `In Stock (${quantity})`;
                      stockIcon = <CheckCircle className="w-3.5 h-3.5" />;
                    }
                  }

                  const isFocused = focusedResultIndex === index;
                  
                  return (
                    <button
                      key={product.id}
                      ref={(el) => {
                        searchResultRefs.current[index] = el;
                      }}
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        console.log('Product clicked:', product.name);
                        handleAddProduct(product);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          console.log('Enter pressed on product:', product.name, 'isOutOfStock:', isOutOfStock);
                          if (!isOutOfStock) {
                            handleAddProduct(product);
                          } else {
                            console.log('Product is out of stock, cannot add');
                          }
                        } else if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          const nextIndex = Math.min(index + 1, searchResults.length - 1);
                          setFocusedResultIndex(nextIndex);
                          searchResultRefs.current[nextIndex]?.focus();
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          if (index === 0) {
                            // Return focus to search input
                            searchInputRef.current?.focus();
                            setFocusedResultIndex(-1);
                          } else {
                            const prevIndex = index - 1;
                            setFocusedResultIndex(prevIndex);
                            searchResultRefs.current[prevIndex]?.focus();
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setShowSearchResults(false);
                          setFocusedResultIndex(-1);
                          searchInputRef.current?.focus();
                        }
                      }}
                      className={`w-full px-3 sm:px-4 py-2.5 sm:py-3 text-left active:bg-gray-50 lg:hover:bg-gray-50 border-b border-gray-100 last:border-b-0 flex items-center gap-2 sm:gap-3 cursor-pointer touch-manipulation transition-colors ${
                        isOutOfStock ? 'opacity-60' : ''
                      } ${
                        isFocused ? 'bg-blue-50 ring-2 ring-blue-500' : ''
                      }`}
                      style={{ minHeight: '56px' }}
                      disabled={isOutOfStock}
                      title={isOutOfStock ? 'This product is out of stock' : undefined}
                      tabIndex={0}
                    >
                      <Package className={`w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 ${isOutOfStock ? 'text-gray-300' : 'text-gray-400'}`} />
                      <div className="flex-1 min-w-0">
                        <p className={`font-medium truncate ${isOutOfStock ? 'text-gray-400' : 'text-gray-900'}`}>
                          {product.name}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <p className="text-sm text-gray-500">
                            {product.sku} • {formatCurrency(product.sellingPrice)}
                          </p>
                          {quantity !== null && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${stockColor} ${stockBgColor}`}>
                              {stockIcon}
                              {stockText}
                            </span>
                          )}
                        </div>
                      </div>
                      {!isOutOfStock && (
                        <Plus className="w-5 h-5 text-blue-600 flex-shrink-0" />
                      )}
                      {isOutOfStock && (
                        <X className="w-5 h-5 text-gray-300 flex-shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
        </div>

        {/* Cart List Area - Immediately below search input, takes remaining height */}
        <div 
          ref={cartListRef}
          className="flex-1 overflow-y-auto bg-white mobile-scroll min-h-0"
        >
          {cart.length === 0 ? (
            <div className="flex items-center justify-center h-full p-4">
              <div className="text-center">
                <p className="text-gray-400 text-base sm:text-lg mb-2">Cart is empty</p>
                <p className="text-gray-400 text-xs sm:text-sm">Add products to get started</p>
              </div>
            </div>
          ) : (
            <div className="p-2 sm:p-4">
              <div className="overflow-x-auto mobile-table-container">
                <table className="w-full border-collapse min-w-[600px] sm:min-w-0">
                  <thead className="hidden sm:table-header-group">
                    <tr className="border-b border-gray-300 bg-gray-50">
                      <th className="text-left py-2 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm font-semibold text-gray-700">Item Name</th>
                      <th className="text-center py-2 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm font-semibold text-gray-700">Quantity</th>
                      <th className="text-right py-2 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm font-semibold text-gray-700">Unit Price</th>
                      <th className="text-right py-2 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm font-semibold text-gray-700 hidden md:table-cell">Tax</th>
                      <th className="text-right py-2 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm font-semibold text-gray-700">Total</th>
                      <th className="text-center py-2 sm:py-3 px-2 sm:px-4 text-xs sm:text-sm font-semibold text-gray-700 w-16 sm:w-20">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map((item, index) => (
                      <tr
                        key={item.productId}
                        className="border-b border-gray-200 hover:bg-gray-50 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">{item.productName}</span>
                            <span className="text-xs text-gray-500 mt-0.5">{item.unit}</span>
                          </div>
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4">
                          <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                            <button
                              onClick={() => {
                                const newQuantity = Math.max(0.01, item.quantity - 0.1);
                                handleQuantityChange(item.productId, newQuantity);
                              }}
                              className="p-1.5 sm:p-1 bg-white border border-gray-300 rounded active:bg-gray-100 lg:hover:bg-gray-100 transition-colors touch-manipulation"
                              style={{ minWidth: '36px', minHeight: '36px' }}
                              title="Decrease quantity by 0.1"
                              type="button"
                              tabIndex={-1}
                            >
                              <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <input
                              ref={(el) => {
                                quantityInputRefs.current[item.productId] = el;
                              }}
                              type="number"
                              inputMode="numeric"
                              step="0.01"
                              min="0.01"
                              value={item.quantity}
                              onChange={(e) => {
                                const newQuantity = parseFloat(e.target.value) || 0.01;
                                handleQuantityChange(item.productId, newQuantity);
                              }}
                              onBlur={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!e.target.value || isNaN(value) || value < 0.01) {
                                  handleQuantityChange(item.productId, 0.01);
                                }
                              }}
                              className="w-16 sm:w-20 text-center font-medium text-gray-900 border border-gray-300 rounded-lg px-2 py-2 sm:py-1.5 text-sm sm:text-base focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] touch-manipulation transition-all"
                              title="Quantity (Tab to focus last added, supports decimals like 0.5)"
                              tabIndex={0}
                            />
                            <button
                              onClick={() => {
                                const newQuantity = item.quantity + 0.1;
                                handleQuantityChange(item.productId, newQuantity);
                              }}
                              className="p-1.5 sm:p-1 bg-white border border-gray-300 rounded active:bg-gray-100 lg:hover:bg-gray-100 transition-colors touch-manipulation"
                              style={{ minWidth: '36px', minHeight: '36px' }}
                              title="Increase quantity by 0.1"
                              type="button"
                              tabIndex={-1}
                            >
                              <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 text-right">
                          <span className="text-xs sm:text-sm text-gray-900">{formatCurrency(item.unitPrice)}</span>
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 text-right hidden md:table-cell">
                          <span className="text-xs sm:text-sm text-gray-700">{formatCurrency(item.taxAmount)}</span>
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 text-right">
                          <span className="text-sm sm:text-base font-semibold text-gray-900">{formatCurrency(item.total)}</span>
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 text-center">
                          <button
                            onClick={() => removeFromCart(item.productId)}
                            className="p-2 sm:p-1.5 text-red-600 active:text-red-700 active:bg-red-50 lg:hover:text-red-700 lg:hover:bg-red-50 rounded transition-colors touch-manipulation"
                            style={{ minWidth: '40px', minHeight: '40px' }}
                            title="Remove item"
                          >
                            <Trash2 className="w-4 h-4 sm:w-4 sm:h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Side - Checkout Panel */}
      <div className="w-full lg:w-[40%] flex flex-col bg-white border-t lg:border-t-0 border-gray-200 lg:border-l">
        {/* Checkout Header */}
        <div className="p-3 sm:p-4 border-b border-gray-200 flex-shrink-0 safe-area-top">
          <h2 className="text-base sm:text-lg font-bold text-gray-900">Checkout</h2>
        </div>

        {/* Checkout Content - Scrollable */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 sm:space-y-4 mobile-scroll safe-area-bottom">
          {/* Customer Search */}
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-2">
              Customer {isCustomerRequired && <span className="text-red-500">*</span>}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search customer..."
                  value={customerSearch}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    setShowCustomerResults(true);
                  }}
                  onFocus={() => customerSearch && setShowCustomerResults(true)}
                  className={`w-full pl-9 pr-4 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all ${
                    isCustomerRequired && !selectedCustomer ? 'border-red-300' : 'border-gray-300'
                  }`}
                  aria-label="Search customer"
                  aria-required={isCustomerRequired}
                  aria-invalid={isCustomerRequired && !selectedCustomer}
                />
                {selectedCustomer && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCustomer(null);
                      setCustomerSearch('');
                    }}
                    className="absolute right-2 top-1/2 transform -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              
              {/* Customer Search Results */}
              {showCustomerResults && customerResults.length > 0 && (
                <div className="customer-results-dropdown absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {customerResults.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedCustomer(customer);
                        setCustomerSearch(customer.name);
                        setShowCustomerResults(false);
                      }}
                      className="w-full px-4 py-2 text-left hover:bg-gray-50 border-b border-gray-100 last:border-b-0 cursor-pointer"
                    >
                      <p className="font-medium text-gray-900">{customer.name}</p>
                      {customer.phone && (
                        <p className="text-xs text-gray-500">{customer.phone}</p>
                      )}
                    </button>
                  ))}
                </div>
              )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowQuickAddCustomerModal(true)}
                title="Add new customer"
                className="flex-shrink-0 px-3"
              >
                <UserPlus className="w-4 h-4" />
              </Button>
            </div>
            {selectedCustomer && (
              <p className="mt-2 text-sm text-gray-600">
                Selected: {selectedCustomer.name}
              </p>
            )}
            {isCustomerRequired && !selectedCustomer && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                Customer required for credit sales
              </p>
            )}
          </div>

          {/* Credit and Wholesale Toggles */}
          <div className="flex gap-2">
            {/* Credit Toggle */}
            <div className="flex items-center justify-between flex-1 p-1.5 bg-gray-50 rounded-lg border border-gray-200">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-medium text-gray-900">
                  Credit Sale
                </label>
              </div>
              <button
                type="button"
                onClick={() => setIsCredit(!isCredit)}
                className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#00a651] focus:ring-offset-1 ${
                  isCredit ? 'bg-[#00a651]' : 'bg-gray-200'
                }`}
                role="switch"
                aria-checked={isCredit}
                aria-label="Credit Sale toggle"
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    isCredit ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Wholesale Toggle */}
            <div className="flex items-center justify-between flex-1 p-1.5 bg-gray-50 rounded-lg border border-gray-200">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-medium text-gray-900">
                  Wholesale
                </label>
              </div>
              <button
                type="button"
                onClick={() => setIsWholesale(!isWholesale)}
                className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#00a651] focus:ring-offset-1 ${
                  isWholesale ? 'bg-[#00a651]' : 'bg-gray-200'
                }`}
                role="switch"
                aria-checked={isWholesale}
                aria-label="Wholesale Pricing toggle"
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    isWholesale ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Account-Based Payment Fields - Always shown when not credit */}
          {!isCredit && (
            <div>
                <label className="block text-sm font-medium text-gray-900 mb-2">
                  Payment Accounts
                </label>
                {posAccounts.length === 0 ? (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-800">
                    <AlertCircle className="w-4 h-4 inline mr-2" />
                    No payment accounts configured. Please enable accounts for POS use in Accounting.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {posAccounts.map((account, index) => {
                      const getAccountIcon = (type: string) => {
                        switch (type) {
                          case 'cash': return '💵';
                          case 'bank': return '🏦';
                          case 'mpesa': return '📱';
                          case 'card': return '💳';
                          default: return '💰';
                        }
                      };

                      // M-Pesa account removed - will be re-implemented
                      // const isMpesaAccount = account.type === 'mpesa';
                      const isKcbBankAccount = account.type === 'bank' && account.bankName?.toLowerCase().includes('kcb');
                      const isLipanaAccount = account.type === 'mpesa' && account.name?.toLowerCase().includes('lipana');
                      // const mpesaAmount = isMpesaAccount ? (parseFloat(accountPayments[account.id] || '0') || 0) : 0;
                      // const hasMpesaPayment = isMpesaAccount && mpesaAmount > 0;
                      // const mpesaAccountSelected = isMpesaAccount && (accountPayments[account.id] || '').trim() !== '';
                      const buniAccountSelected = isKcbBankAccount && (accountPayments[account.id] || '').trim() !== '';
                      const lipanaAccountSelected = isLipanaAccount && (accountPayments[account.id] || '').trim() !== '';

                      return (
                        <div key={account.id} className="space-y-2">
                          <div className="flex items-center gap-3">
                            <label className="flex-1 text-sm font-medium text-gray-900 min-w-[120px]">
                              {getAccountIcon(account.type)} {account.name}
                            </label>
                            <input
                              ref={index === 0 ? firstPaymentAccountRef : undefined}
                              type="number"
                              inputMode="numeric"
                              step="0.01"
                              min="0"
                              value={accountPayments[account.id] || ''}
                              placeholder={index === 0 ? "Amount (F2)" : "Amount"}
                              onChange={(e) => {
                                const value = e.target.value;
                                setAccountPayments(prev => ({
                                  ...prev,
                                  [account.id]: value
                                }));
                                // Calculate change for cash accounts
                                if (account.type === 'cash' && value) {
                                  const cash = parseFloat(value) || 0;
                                  const change = cash - totals.total;
                                  setPaymentDetails({
                                    cashAmount: cash,
                                    change: change > 0 ? change : 0,
                                  });
                                }
                                // M-Pesa payment removed - will be re-implemented
                                // if (account.type === 'mpesa' && (!value || value.trim() === '')) {
                                //   setMpesaPhoneNumber('');
                                //   setMpesaCheckoutRequestID(null);
                                // }
                                // Clear Buni phone and checkout ID when amount is cleared
                                if (isKcbBankAccount && (!value || value.trim() === '')) {
                                  setBuniPhoneNumber('');
                                  setBuniCheckoutRequestID(null);
                                  setPaymentDetails({
                                    ...paymentDetails,
                                    buniCheckoutRequestID: undefined,
                                    buniMerchantRequestID: undefined,
                                    buniStatus: undefined,
                                    buniPhoneNumber: undefined,
                                  });
                                }
                                // Clear Lipana phone and checkout ID when amount is cleared
                                if (isLipanaAccount && (!value || value.trim() === '')) {
                                  setLipanaPhoneNumber('');
                                  setLipanaCheckoutRequestID(null);
                                  setPaymentDetails({
                                    ...paymentDetails,
                                    lipanaCheckoutRequestID: undefined,
                                    lipanaTransactionId: undefined,
                                    lipanaStatus: undefined,
                                    lipanaPhoneNumber: undefined,
                                  });
                                }
                              }}
                              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                            />
                          </div>

                          {/* M-Pesa STK Push UI - Removed (will be re-implemented later) */}

                          {/* KCB Buni STK Push UI - Show when KCB bank account is selected */}
                          {isKcbBankAccount && buniAccountSelected && (
                            <div className="ml-[140px] space-y-2 bg-green-50 border border-green-200 rounded-lg p-3">
                              <div>
                                <label className="block text-sm font-medium text-gray-900 mb-1">
                                  Customer Phone Number <span className="text-red-500">*</span>
                                </label>
                                <input
                                  type="tel"
                                  value={buniPhoneNumber}
                                  onChange={(e) => setBuniPhoneNumber(e.target.value)}
                                  placeholder="0712345678 or 254712345678"
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 text-sm"
                                />
                                <p className="mt-1 text-xs text-gray-500">
                                  Enter customer's KCB registered phone number
                                </p>
                              </div>

                              {/* Payment Status Display - Enhanced States */}
                              {buniCheckoutRequestID && (
                                <div className={`rounded-lg p-3 flex items-start gap-2 ${
                                  paymentDetails.buniStatus === 'completed' 
                                    ? 'bg-green-50 border border-green-200' 
                                    : paymentDetails.buniStatus === 'failed'
                                    ? 'bg-red-50 border border-red-200'
                                    : 'bg-yellow-50 border border-yellow-200'
                                }`}>
                                  {paymentDetails.buniStatus === 'completed' ? (
                                    <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                                  ) : paymentDetails.buniStatus === 'failed' ? (
                                    <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                                  ) : (
                                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-yellow-600 mt-0.5 flex-shrink-0"></div>
                                  )}
                                  <div className="flex-1">
                                    {paymentDetails.buniStatus === 'completed' ? (
                                      <>
                                        <p className="text-sm font-medium text-green-900">
                                          Payment Successful
                                        </p>
                                        {paymentDetails.buniReceiptNumber && (
                                          <p className="text-xs text-green-700 mt-1">
                                            Receipt: {paymentDetails.buniReceiptNumber}
                                          </p>
                                        )}
                                        {paymentDetails.buniTransactionDate && (
                                          <p className="text-xs text-green-600 mt-1">
                                            Date: {new Date(paymentDetails.buniTransactionDate).toLocaleString()}
                                          </p>
                                        )}
                                      </>
                                    ) : paymentDetails.buniStatus === 'failed' ? (
                                      <>
                                        <p className="text-sm font-medium text-red-900">
                                          Payment Failed
                                        </p>
                                        <p className="text-xs text-red-700 mt-1">
                                          {paymentDetails.buniError || 'Unknown error occurred'}
                                        </p>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={handleBuniPushPayment}
                                          className="mt-2 text-xs"
                                          disabled={isPushingBuniPayment}
                                        >
                                          Retry Payment
                                        </Button>
                                      </>
                                    ) : (
                                      <>
                                        <p className="text-sm font-medium text-yellow-900">
                                          Waiting for Customer
                                    </p>
                                    <p className="text-xs text-yellow-700 mt-1">
                                          Check phone to complete payment. Status: {paymentDetails.buniStatus || 'pending'}
                                    </p>
                                        <p className="text-xs text-yellow-600 mt-1">
                                          Payment ID: {buniCheckoutRequestID.substring(0, 20)}...
                                        </p>
                                      </>
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* Push Payment Button */}
                              <Button
                                variant="gradient"
                                size="sm"
                                onClick={handleBuniPushPayment}
                                disabled={!buniPhoneNumber || isPushingBuniPayment || totals.total <= 0}
                                className="w-full bg-[#00a651] hover:bg-[#008a43] text-white font-semibold py-2 px-4 rounded-lg transition-all"
                              >
                                {isPushingBuniPayment ? (
                                  <>
                                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                                    Sending...
                                  </>
                                ) : (
                                  <>
                                    <Send className="w-4 h-4 mr-2" />
                                    Push Payment via KCB Buni
                                  </>
                                )}
                              </Button>

                              {buniCheckoutRequestID && (
                                <p className="text-xs text-gray-500 text-center">
                                  Payment ID: {buniCheckoutRequestID.substring(0, 20)}...
                                </p>
                              )}
                            </div>
                          )}

                          {/* Lipana M-Pesa Send Money STK Push UI - Show when Lipana account is selected */}
                          {isLipanaAccount && lipanaAccountSelected && (
                            <div className="ml-[140px] space-y-2 bg-blue-50 border border-blue-200 rounded-lg p-3">
                              <div>
                                <label className="block text-sm font-medium text-gray-900 mb-1">
                                  Customer Phone Number <span className="text-red-500">*</span>
                                </label>
                                <input
                                  type="tel"
                                  value={lipanaPhoneNumber}
                                  onChange={(e) => setLipanaPhoneNumber(e.target.value)}
                                  placeholder="0712345678 or 254712345678"
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                                />
                                <p className="mt-1 text-xs text-gray-500">
                                  Enter customer's M-Pesa registered phone number
                                </p>
                              </div>

                              {/* Payment Status Display */}
                              {lipanaCheckoutRequestID && (
                                <div className={`rounded-lg p-3 flex items-start gap-2 ${
                                  paymentDetails.lipanaStatus === 'completed' 
                                    ? 'bg-green-50 border border-green-200' 
                                    : paymentDetails.lipanaStatus === 'failed'
                                    ? 'bg-red-50 border border-red-200'
                                    : 'bg-yellow-50 border border-yellow-200'
                                }`}>
                                  {paymentDetails.lipanaStatus === 'completed' ? (
                                    <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                                  ) : paymentDetails.lipanaStatus === 'failed' ? (
                                    <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                                  ) : (
                                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-yellow-600 mt-0.5 flex-shrink-0"></div>
                                  )}
                                  <div className="flex-1">
                                    {paymentDetails.lipanaStatus === 'completed' ? (
                                      <>
                                        <p className="text-sm font-medium text-green-900">
                                          Payment Successful
                                        </p>
                                        {paymentDetails.lipanaReceiptNumber && (
                                          <p className="text-xs text-green-700 mt-1">
                                            Receipt: {paymentDetails.lipanaReceiptNumber}
                                          </p>
                                        )}
                                        {paymentDetails.lipanaTransactionDate && (
                                          <p className="text-xs text-green-600 mt-1">
                                            Date: {new Date(paymentDetails.lipanaTransactionDate).toLocaleString()}
                                          </p>
                                        )}
                                      </>
                                    ) : paymentDetails.lipanaStatus === 'failed' ? (
                                      <>
                                        <p className="text-sm font-medium text-red-900">
                                          Payment Failed
                                        </p>
                                        <p className="text-xs text-red-700 mt-1">
                                          {paymentDetails.lipanaError || 'Unknown error occurred'}
                                        </p>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={handleLipanaPushPayment}
                                          className="mt-2 text-xs"
                                          disabled={isPushingLipanaPayment}
                                        >
                                          Retry Payment
                                        </Button>
                                      </>
                                    ) : (
                                      <>
                                        <p className="text-sm font-medium text-yellow-900">
                                          Waiting for Customer
                                        </p>
                                        <p className="text-xs text-yellow-700 mt-1">
                                          Check phone to complete payment. Status: {paymentDetails.lipanaStatus || 'pending'}
                                        </p>
                                        <p className="text-xs text-yellow-600 mt-1">
                                          Transaction ID: {paymentDetails.lipanaTransactionId?.substring(0, 20) || 'N/A'}...
                                        </p>
                                      </>
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* Push Payment Button */}
                              <Button
                                variant="gradient"
                                size="sm"
                                onClick={handleLipanaPushPayment}
                                disabled={!lipanaPhoneNumber || isPushingLipanaPayment || totals.total < 10}
                                className="w-full bg-blue-600 hover:bg-blue-700"
                              >
                                {isPushingLipanaPayment ? (
                                  <>
                                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                                    Sending...
                                  </>
                                ) : (
                                  <>
                                    <Send className="w-4 h-4 mr-2" />
                                    Push Payment via Lipana
                                  </>
                                )}
                              </Button>

                              {lipanaCheckoutRequestID && (
                                <p className="text-xs text-gray-500 text-center">
                                  Checkout ID: {lipanaCheckoutRequestID.substring(0, 20)}...
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {/* Payment Summary */}
                    <PaymentSummary 
                      accountPayments={accountPayments}
                      totals={totals}
                      posAccounts={posAccounts}
                    />
                  </div>
                )}
              </div>
            )}

          {/* Totals */}
          <div className="bg-gray-50 rounded-lg p-4 space-y-2 border border-gray-200">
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
            <div className="flex justify-between text-lg font-bold border-t border-gray-300 pt-2 mt-2">
              <span>Total:</span>
              <span className="text-blue-600">{formatCurrency(totals.total)}</span>
            </div>
            {splitPayments.length > 0 && (
              <>
                <div className="flex justify-between text-sm border-t border-gray-300 pt-2 mt-2">
                  <span className="text-gray-600">Paid:</span>
                  <span className="font-medium text-green-600">{formatCurrency(totalPaid)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold">
                  <span className={remainingBalance > 0 ? 'text-orange-600' : 'text-gray-900'}>
                    {isCredit ? 'Balance:' : 'Remaining:'}
                  </span>
                  <span className={remainingBalance > 0 ? 'text-orange-600' : 'text-green-600'}>
                    {formatCurrency(Math.abs(remainingBalance))}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Success Message */}
        {successMessage && (
          <div className="border-t border-green-200 bg-green-50 p-4 flex items-center gap-2 flex-shrink-0">
            <CheckCircle className="w-5 h-5 text-green-600" />
            <div className="flex-1">
              <p className="text-sm font-medium text-green-900">{successMessage}</p>
              {transactionId && (
                <button
                  onClick={() => router.push(`/dashboard/sales/invoices/${transactionId}`)}
                  className="text-xs text-green-700 hover:text-green-900 underline mt-1"
                >
                  View Transaction
                </button>
              )}
            </div>
            <button
              onClick={() => {
                setSuccessMessage(null);
                setTransactionId(null);
              }}
              className="p-1 text-green-600 hover:text-green-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Notes Input */}
        <div className="border-t border-gray-200 p-4 flex-shrink-0 bg-white">
          <label className="block text-sm font-medium text-gray-900 mb-2">
            Notes (Optional)
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add transaction notes..."
            rows={2}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
          />
        </div>

        {/* Action Buttons - Fixed at Bottom */}
        <div className="border-t border-gray-200 p-3 sm:p-4 space-y-2 flex-shrink-0 bg-gray-50 safe-area-bottom">
          <div className="grid grid-cols-3 gap-2">
            <Button
              variant="outline"
              className="w-full text-xs sm:text-sm touch-manipulation"
              style={{ minHeight: '44px' }}
              onClick={handleHoldSale}
              disabled={cart.length === 0 || isProcessing || isHolding}
            >
              {isHolding ? 'Holding...' : 'Hold Sale'}
            </Button>
            <Button
              variant="outline"
              className="w-full text-xs sm:text-sm touch-manipulation"
              style={{ minHeight: '44px' }}
              onClick={() => setShowHeldSales(!showHeldSales)}
              disabled={isProcessing}
            >
              <span className="hidden sm:inline">{showHeldSales ? 'Hide' : `Held Sales (${heldSales.length})`}</span>
              <span className="sm:hidden">{showHeldSales ? 'Hide' : `Held (${heldSales.length})`}</span>
            </Button>
            <Button
              variant="outline"
              className="w-full text-xs sm:text-sm touch-manipulation"
              style={{ minHeight: '44px' }}
              onClick={clearCart}
              disabled={cart.length === 0 || isProcessing}
            >
              Clear
            </Button>
          </div>

          {/* Held Sales List */}
          {showHeldSales && (
            <div className="mt-4 border border-gray-200 rounded-lg bg-white max-h-64 overflow-y-auto">
              {heldSales.length === 0 ? (
                <div className="p-4 text-center text-gray-500 text-sm">
                  No held sales
                </div>
              ) : (
                <div className="divide-y divide-gray-200">
                  {heldSales.map((heldSale) => (
                    <div
                      key={heldSale.id}
                      className="p-3 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-medium text-gray-900">
                              {formatCurrency(heldSale.totals.total)}
                            </span>
                            {heldSale.selectedCustomer && (
                              <span className="text-xs text-gray-500">
                                • {heldSale.selectedCustomer.name}
                              </span>
                            )}
                            {heldSale.isCredit && (
                              <span className="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">
                                Credit
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500">
                            {heldSale.cart.length} item(s) • {new Date(heldSale.heldAt.toMillis()).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleRestoreHeldSale(heldSale)}
                            disabled={isProcessing || cart.length > 0}
                          >
                            Restore
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              if (confirm('Delete this held sale?')) {
                                try {
                                  await deleteHeldSale(heldSale.id);
                                  const sales = await getHeldSales(companyId!, branchId!);
                                  setHeldSales(sales);
                                } catch (error: any) {
                                  alert(`Failed to delete: ${error.message}`);
                                }
                              }
                            }}
                            disabled={isProcessing}
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          
          {/* Buttons Container - Side by Side */}
          <div className="flex gap-2">
            {/* Save Button */}
            <Button
              className="flex-1 text-xs sm:text-sm touch-manipulation"
              style={{ minHeight: '44px' }}
              onClick={() => handleCompleteSale('save')}
              disabled={!canCompleteSale || isProcessing}
            >
              {isProcessing ? (
                <>
                  <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white mr-1"></div>
                  Processing...
                </>
              ) : (
                <>
                  <Save className="w-3 h-3 mr-1" />
                  Save
                </>
              )}
            </Button>

            {/* Action Dropdown Button - Split Button */}
            <div className="relative flex-1 flex" ref={actionDropdownRef}>
              <Button
                className="flex-1 bg-[#00a651] active:bg-[#008a43] lg:hover:bg-[#008a43] rounded-r-none text-white font-semibold text-xs sm:text-sm touch-manipulation shadow-lg hover:shadow-xl transition-all"
                style={{ minHeight: '44px' }}
                onClick={handleExecuteSelectedAction}
                disabled={!canCompleteSale || isProcessing}
              >
                {isProcessing ? (
                  <>
                    <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white mr-1"></div>
                    Processing...
                  </>
                ) : (
                  <>
                    {selectedAction === 'save-print' && <Printer className="w-3 h-3 mr-1" />}
                    {selectedAction === 'save-print-share' && <Share2 className="w-3 h-3 mr-1" />}
                    {selectedAction === 'share' && <Share2 className="w-3 h-3 mr-1" />}
                    <span className="hidden sm:inline text-xs">
                      {selectedAction === 'save-print' && 'Save & Print'}
                      {selectedAction === 'save-print-share' && 'Save, Print & Share'}
                      {selectedAction === 'share' && 'Share'}
                    </span>
                    <span className="sm:hidden text-xs">
                      {selectedAction === 'save-print' && 'Save & Print'}
                      {selectedAction === 'save-print-share' && 'Save, Print & Share'}
                      {selectedAction === 'share' && 'Share'}
                    </span>
                  </>
                )}
              </Button>
              <Button
                className="bg-[#00a651] active:bg-[#008a43] lg:hover:bg-[#008a43] rounded-l-none border-l border-[#008a43] px-1.5 sm:px-2 touch-manipulation text-white transition-all"
                style={{ minHeight: '24px', minWidth: '24px' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowActionDropdown(!showActionDropdown);
                }}
                disabled={!canCompleteSale || isProcessing}
              >
                <ChevronDown className="w-3 h-3" />
              </Button>

            {/* Dropdown Menu */}
            {showActionDropdown && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowActionDropdown(false)}
                />
                <div className="absolute bottom-full right-0 mb-2 w-full bg-white border border-gray-200 rounded-lg shadow-lg z-50">
                  <div className="py-1">
                    <button
                      onClick={() => handleActionSelect('save-print')}
                      className={`w-full text-left px-4 py-3 sm:py-2 text-sm active:bg-gray-100 lg:hover:bg-gray-100 flex items-center gap-2 touch-manipulation ${
                        selectedAction === 'save-print' ? 'bg-green-50 text-green-700' : 'text-gray-700'
                      }`}
                      style={{ minHeight: '44px' }}
                    >
                      <Printer className="w-4 h-4" />
                      Save & Print
                      {selectedAction === 'save-print' && <CheckCircle className="w-4 h-4 ml-auto" />}
                    </button>
                    <button
                      onClick={() => handleActionSelect('save-print-share')}
                      className={`w-full text-left px-4 py-3 sm:py-2 text-sm active:bg-gray-100 lg:hover:bg-gray-100 flex items-center gap-2 touch-manipulation ${
                        selectedAction === 'save-print-share' ? 'bg-green-50 text-red-700' : 'text-red-700'
                      }`}
                      style={{ minHeight: '44px' }}
                    >
                      <Send className="w-4 h-4" />
                      Save, Print & Share
                      {selectedAction === 'save-print-share' && <CheckCircle className="w-4 h-4 ml-auto" />}
                    </button>
                    <button
                      onClick={() => handleActionSelect('share')}
                      className={`w-full text-left px-4 py-3 sm:py-2 text-sm active:bg-gray-100 lg:hover:bg-gray-100 flex items-center gap-2 touch-manipulation ${
                        selectedAction === 'share' ? 'bg-green-50 text-green-700' : 'text-gray-700'
                      }`}
                      style={{ minHeight: '44px' }}
                    >
                      <Share2 className="w-4 h-4" />
                      Share
                      {selectedAction === 'share' && <CheckCircle className="w-4 h-4 ml-auto" />}
                    </button>
                  </div>
                </div>
              </>
            )}
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* Quick Add Item Modal */}
      {companySettings?.posQuickAddItems && companyId && branchId && (
        <QuickAddItemModal
          isOpen={showQuickAddModal}
          onClose={() => setShowQuickAddModal(false)}
          onItemAdded={handleQuickAddItem}
          companyId={companyId!}
          branchId={branchId!}
          defaultTaxRate={companySettings?.defaultTaxRate || 0.16}
          pricingType={(companySettings?.pricingType as any) || 'tax_inclusive'}
        />
      )}

      {/* Quick Add Customer Modal */}
      {companyId && (
        <QuickAddCustomerModal
          isOpen={showQuickAddCustomerModal}
          onClose={() => setShowQuickAddCustomerModal(false)}
          onCustomerAdded={handleQuickAddCustomer}
          companyId={companyId}
          branchId={branchId || undefined}
        />
      )}
    </React.Fragment>
  );
}