import { create } from 'zustand';
import { SaleItem, PaymentMethod, PaymentDetails, Customer } from '@/types';
import { calculateTax, calculateTransactionTotals } from '@/lib/services/pos';
import { TaxType } from '@/types';

export interface CartItem extends SaleItem {
  productName: string;
  unit: string;
  taxType: TaxType;
  pricingType: 'tax_inclusive' | 'tax_exclusive';
}

export type SaleType = 'cash' | 'credit' | 'wholesale';

export interface SplitPayment {
  method: PaymentMethod;
  amount: number;
  details?: {
    mpesaTransactionCode?: string;
    cardLast4?: string;
    bankReference?: string;
  };
}

interface POSState {
  cart: CartItem[];
  selectedCustomer: Customer | null;
  paymentMethod: PaymentMethod; // Primary/default payment method
  paymentDetails: PaymentDetails;
  splitPayments: SplitPayment[]; // Array of split payments
  discountAmount: number;
  discountPercentage: number;
  notes: string;
  isCredit: boolean; // Toggle for credit sales
  isWholesale: boolean; // Toggle for wholesale pricing
  
  // Actions
  addToCart: (item: Omit<CartItem, 'taxAmount' | 'discountAmount' | 'total' | 'costPrice' | 'profit'>) => void;
  removeFromCart: (productId: string) => void;
  updateCartItem: (productId: string, updates: Partial<CartItem>) => void;
  clearCart: () => void;
  setSelectedCustomer: (customer: Customer | null) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  setPaymentDetails: (details: PaymentDetails) => void;
  addSplitPayment: (payment: SplitPayment) => void;
  removeSplitPayment: (index: number) => void;
  updateSplitPayment: (index: number, payment: Partial<SplitPayment>) => void;
  clearSplitPayments: () => void;
  setDiscountAmount: (amount: number) => void;
  setDiscountPercentage: (percentage: number) => void;
  setNotes: (notes: string) => void;
  setIsCredit: (isCredit: boolean) => void;
  setIsWholesale: (isWholesale: boolean) => void;
  
  // Computed
  getCartTotals: () => {
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    total: number;
  };
  getTotalPaid: () => number;
  getRemainingBalance: () => number;
}

export const usePOSStore = create<POSState>((set, get) => ({
  cart: [],
  selectedCustomer: null,
  paymentMethod: PaymentMethod.CASH,
  paymentDetails: {},
  splitPayments: [],
  discountAmount: 0,
  discountPercentage: 0,
  notes: '',
  isCredit: false,
  isWholesale: false,

  addToCart: (item: Omit<CartItem, 'taxAmount' | 'discountAmount' | 'total' | 'costPrice' | 'profit'>) => {
    const taxAmount = calculateTax(
      item.quantity * item.unitPrice,
      item.taxType,
      item.pricingType
    );

    const cartItem: CartItem = {
      ...item,
      taxAmount,
      discountAmount: 0,
      total: item.quantity * item.unitPrice + taxAmount,
      // costPrice and profit will be calculated when creating the transaction
    };

    set((state) => {
      const existingIndex = state.cart.findIndex(
        (ci) => ci.productId === item.productId
      );

      if (existingIndex >= 0) {
        // Item already exists - increment quantity instead of replacing
        const updated = [...state.cart];
        const existingItem = updated[existingIndex];
        const newQuantity = existingItem.quantity + item.quantity;
        
        // Recalculate tax and total with new quantity
        const subtotal = newQuantity * item.unitPrice;
        const newTaxAmount = calculateTax(
          subtotal,
          item.taxType,
          item.pricingType
        );
        
        updated[existingIndex] = {
          ...existingItem,
          quantity: newQuantity,
          unitPrice: item.unitPrice, // Update price in case it changed
          taxAmount: newTaxAmount,
          total: subtotal + newTaxAmount - (existingItem.discountAmount || 0),
        };
        
        return { cart: updated };
      } else {
        // Add new item
        return { cart: [...state.cart, cartItem] };
      }
    });
  },

  removeFromCart: (productId) => {
    set((state) => ({
      cart: state.cart.filter((item) => item.productId !== productId),
    }));
  },

  updateCartItem: (productId, updates) => {
    set((state) => {
      const updatedCart = state.cart.map((item) => {
        if (item.productId === productId) {
          const updated = { ...item, ...updates };
          
          // Recalculate tax and total
          const subtotal = updated.quantity * updated.unitPrice;
          const taxAmount = calculateTax(
            subtotal,
            updated.taxType,
            updated.pricingType
          );
          const total = subtotal + taxAmount - (updated.discountAmount || 0);

          return {
            ...updated,
            taxAmount,
            total,
          };
        }
        return item;
      });

      return { cart: updatedCart };
    });
  },

  clearCart: () => {
    set({
      cart: [],
      selectedCustomer: null,
      paymentMethod: PaymentMethod.CASH,
      paymentDetails: {},
      splitPayments: [],
      discountAmount: 0,
      discountPercentage: 0,
      notes: '',
      isCredit: false,
      isWholesale: false,
    });
  },

  setSelectedCustomer: (customer) => set({ selectedCustomer: customer }),

  setPaymentMethod: (method) => set({ paymentMethod: method }),

  setPaymentDetails: (details) => set({ paymentDetails: details }),

  setDiscountAmount: (amount) => {
    set({ discountAmount: amount, discountPercentage: 0 });
    // Apply discount to cart items proportionally
    const state = get();
    const totals = state.getCartTotals();
    const discountRatio = amount / totals.subtotal;

    const updatedCart = state.cart.map((item) => {
      const itemDiscount = item.quantity * item.unitPrice * discountRatio;
      return {
        ...item,
        discountAmount: itemDiscount,
        total: item.total - itemDiscount,
      };
    });

    set({ cart: updatedCart });
  },

  setDiscountPercentage: (percentage) => {
    set({ discountPercentage: percentage, discountAmount: 0 });
    const state = get();
    const totals = state.getCartTotals();
    const amount = (totals.subtotal * percentage) / 100;
    get().setDiscountAmount(amount);
  },

  setNotes: (notes) => set({ notes }),
  
  setIsCredit: (isCredit) => set({ isCredit }),
  
  setIsWholesale: (isWholesale) => set({ isWholesale }),

  addSplitPayment: (payment) => {
    set((state) => ({
      splitPayments: [...state.splitPayments, payment],
    }));
  },

  removeSplitPayment: (index) => {
    set((state) => ({
      splitPayments: state.splitPayments.filter((_, i) => i !== index),
    }));
  },

  updateSplitPayment: (index, updates) => {
    set((state) => {
      const updated = [...state.splitPayments];
      updated[index] = { ...updated[index], ...updates };
      return { splitPayments: updated };
    });
  },

  clearSplitPayments: () => set({ splitPayments: [] }),

  getCartTotals: () => {
    const state = get();
    return calculateTransactionTotals(state.cart);
  },

  getTotalPaid: () => {
    const state = get();
    return state.splitPayments.reduce((sum, payment) => sum + (payment.amount || 0), 0);
  },

  getRemainingBalance: () => {
    const state = get();
    const totals = state.getCartTotals();
    const totalPaid = state.getTotalPaid();
    return totals.total - totalPaid;
  },
}));

