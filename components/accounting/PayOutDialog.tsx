'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { createPayOut } from '@/lib/services/pay-outs';
import { getAccounts } from '@/lib/services/accounts';
import { getSuppliers } from '@/lib/services/suppliers';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { X } from 'lucide-react';
import Button from '@/components/ui/button';
import { Account, PaymentMethod, PayOut, Supplier } from '@/types';
import { Timestamp } from 'firebase/firestore';

interface PayOutDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function PayOutDialog({ open, onClose, onSuccess }: PayOutDialogProps) {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form states
  const [accountId, setAccountId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState<PayOut['category']>('other');
  const [description, setDescription] = useState('');
  const [payee, setPayee] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  // Helper function to map account type to payment method
  const getPaymentMethodFromAccount = (account: Account | undefined): PaymentMethod => {
    if (!account) return PaymentMethod.CASH;
    
    switch (account.type) {
      case 'cash':
        return PaymentMethod.CASH;
      case 'bank':
        return PaymentMethod.BANK_TRANSFER;
      case 'mpesa':
        return PaymentMethod.MPESA;
      case 'card':
        return PaymentMethod.CARD;
      default:
        return PaymentMethod.CASH;
    }
  };

  // Load accounts and suppliers when dialog opens
  useEffect(() => {
    if (open && companyId && branchId) {
      const loadData = async () => {
        setIsLoading(true);
        try {
          const [accountsData, suppliersData] = await Promise.all([
            getAccounts(companyId, branchId),
            getSuppliers(companyId, 200)
          ]);
          setAccounts(accountsData);
          setSuppliers(suppliersData);
          if (accountsData.length > 0 && !accountId) {
            setAccountId(accountsData[0].id);
          }
        } catch (error) {
          console.error('Error loading data:', error);
        } finally {
          setIsLoading(false);
        }
      };
      loadData();
    }
  }, [open, companyId, branchId]);

  const resetForm = () => {
    setAccountId(accounts[0]?.id || '');
    setSupplierId('');
    setAmount('');
    setDate(new Date().toISOString().split('T')[0]);
    setCategory('other');
    setDescription('');
    setPayee('');
    setReference('');
    setNotes('');
  };

  const handleSave = async () => {
    if (!companyId || !branchId || !userProfile?.id || !accountId || !amount || !description) {
      alert('Please fill in all required fields');
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Please enter a valid amount');
      return;
    }

    // Check account balance
    const selectedAccount = accounts.find((a) => a.id === accountId);
    if (selectedAccount && selectedAccount.currentBalance < amountNum) {
      if (!confirm(`Insufficient balance. Available: ${formatCurrency(selectedAccount.currentBalance)}. Continue anyway?`)) {
        return;
      }
    }

    setIsSaving(true);
    try {
      const selectedAccount = accounts.find((a) => a.id === accountId);
      const paymentMethod = getPaymentMethodFromAccount(selectedAccount);
      
      const selectedSupplier = suppliers.find((s) => s.id === supplierId);
      
      const payOutData: Omit<PayOut, 'id' | 'payOutNumber' | 'createdAt' | 'updatedAt'> = {
        companyId,
        branchId,
        accountId,
        amount: amountNum,
        date: Timestamp.fromDate(new Date(date)),
        paymentMethod,
        reference: reference.trim() || undefined,
        category: supplierId ? 'supplier_payment' : category,
        supplierId: supplierId || undefined,
        payee: payee.trim() || selectedSupplier?.name || undefined,
        description: description.trim(),
        paidBy: userProfile.id,
        notes: notes.trim() || undefined,
      };

      await createPayOut(payOutData);
      resetForm();
      onSuccess?.();
      onClose();
    } catch (error: any) {
      console.error('Error saving pay-out:', error);
      alert(error.message || 'Failed to save pay-out. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" onClick={handleClose}>
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900">New Pay Out</h2>
            <button
              onClick={handleClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Account <span className="text-red-500">*</span>
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                  disabled={accounts.length === 0}
                >
                  <option value="">Select account</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
                {accounts.length === 0 && (
                  <p className="mt-1 text-sm text-gray-500">No accounts available. Please create an account first.</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Supplier (Optional)
                </label>
                <select
                  value={supplierId}
                  onChange={(e) => {
                    setSupplierId(e.target.value);
                    if (e.target.value) {
                      const selected = suppliers.find((s) => s.id === e.target.value);
                      if (selected && !payee) {
                        setPayee(selected.name);
                      }
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                >
                  <option value="">No supplier (general payment)</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name} {supplier.phone ? `(${supplier.phone})` : ''}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  {supplierId ? 'Payment will be linked to supplier and update their balance' : 'Select a supplier to link this payment'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Amount <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PayOut['category'])}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                >
                  <option value="purchase">Purchase</option>
                  <option value="supplier_payment">Supplier Payment</option>
                  <option value="expense">Expense</option>
                  <option value="transfer">Transfer</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Payment description"
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Payee
                </label>
                <input
                  type="text"
                  value={payee}
                  onChange={(e) => setPayee(e.target.value)}
                  placeholder="Supplier name, payee name, etc."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Reference
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Bill number, invoice number, etc."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Additional notes..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-200">
            <Button variant="outline" onClick={handleClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button 
              onClick={handleSave} 
              disabled={isSaving || !accountId || !amount || !description || accounts.length === 0}
            >
              {isSaving ? 'Saving...' : 'Save Pay Out'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

