'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { createPayIn } from '@/lib/services/pay-ins';
import { getAccounts } from '@/lib/services/accounts';
import { getCustomers } from '@/lib/services/customers';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { X } from 'lucide-react';
import Button from '@/components/ui/button';
import { Account, PaymentMethod, Customer } from '@/types';
import { Timestamp } from 'firebase/firestore';

interface PayInDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function PayInDialog({ open, onClose, onSuccess }: PayInDialogProps) {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form states
  const [accountId, setAccountId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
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

  // Load accounts and customers when dialog opens
  useEffect(() => {
    if (open && companyId && branchId) {
      const loadData = async () => {
        setIsLoading(true);
        try {
          const [accountsData, customersData] = await Promise.all([
            getAccounts(companyId, branchId),
            getCustomers(companyId, branchId, 200)
          ]);
          setAccounts(accountsData);
          setCustomers(customersData);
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
    setCustomerId('');
    setAmount('');
    setDate(new Date().toISOString().split('T')[0]);
    setDescription('');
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

    setIsSaving(true);
    try {
      const selectedAccount = accounts.find((a) => a.id === accountId);
      const paymentMethod = getPaymentMethodFromAccount(selectedAccount);
      
      const payInData: any = {
        companyId,
        branchId,
        accountId,
        amount: amountNum,
        date: Timestamp.fromDate(new Date(date)),
        paymentMethod,
        reference: reference.trim() || undefined,
        source: customerId ? 'customer_payment' : 'manual',
        customerId: customerId || undefined,
        description: description.trim(),
        receivedBy: userProfile.id,
        notes: notes.trim() || undefined,
      };

      await createPayIn(payInData);
      resetForm();
      onSuccess?.();
      onClose();
    } catch (error: any) {
      console.error('Error saving pay-in:', error);
      alert(error.message || 'Failed to save pay-in. Please try again.');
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
            <h2 className="text-xl font-semibold text-gray-900">New Pay In</h2>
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
                  Customer (Optional)
                </label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                >
                  <option value="">No customer (general payment)</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name} {customer.phone ? `(${customer.phone})` : ''}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  {customerId ? 'Payment will be linked to customer and update their balance' : 'Select a customer to link this payment'}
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
                  Reference
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Invoice number, transaction ID, etc."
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
              {isSaving ? 'Saving...' : 'Save Pay In'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

