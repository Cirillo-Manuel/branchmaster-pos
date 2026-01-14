'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getPayOuts, createPayOut } from '@/lib/services/pay-outs';
import { getAccounts } from '@/lib/services/accounts';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { Search, Plus, ArrowUpCircle, Eye, Calendar } from 'lucide-react';
import Button from '@/components/ui/button';
import { PayOut, Account, PaymentMethod } from '@/types';
import { Timestamp } from 'firebase/firestore';
import { useDebounce } from '@/lib/hooks/useDebounce';

export default function PayOutPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [payOuts, setPayOuts] = useState<PayOut[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filteredPayOuts, setFilteredPayOuts] = useState<PayOut[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Set header title and actions
  useEffect(() => {
    setTitle('Pay Out');
    setActions(
      <Button
        size="sm"
        onClick={() => setShowForm(true)}
        disabled={!branchId || accounts.length === 0}
      >
        <Plus className="w-4 h-4 mr-2" />
        New Pay Out
      </Button>
    );

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, branchId, accounts.length, showForm]);

  // Form states
  const [accountId, setAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [category, setCategory] = useState<PayOut['category']>('other');
  const [description, setDescription] = useState('');
  const [payee, setPayee] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  // Load data
  useEffect(() => {
    const loadData = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const [payOutsData, accountsData] = await Promise.all([
          getPayOuts(companyId, branchId || undefined),
          getAccounts(companyId, branchId || undefined),
        ]);

        setPayOuts(payOutsData);
        setFilteredPayOuts(payOutsData);
        setAccounts(accountsData);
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
  }, [companyId, branchId]);

  // Filter pay-outs
  useEffect(() => {
    let filtered = payOuts;

    // Filter by account
    if (accountFilter !== 'all') {
      filtered = filtered.filter((p) => p.accountId === accountFilter);
    }

    // Filter by category
    if (categoryFilter !== 'all') {
      filtered = filtered.filter((p) => p.category === categoryFilter);
    }

    // Filter by search
    if (debouncedSearch) {
      const query = debouncedSearch.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.payOutNumber.toLowerCase().includes(query) ||
          p.description.toLowerCase().includes(query) ||
          p.payee?.toLowerCase().includes(query) ||
          p.reference?.toLowerCase().includes(query)
      );
    }

    setFilteredPayOuts(filtered);
  }, [debouncedSearch, accountFilter, categoryFilter, payOuts]);

  const resetForm = () => {
    setAccountId(accounts[0]?.id || '');
    setAmount('');
    setDate(new Date().toISOString().split('T')[0]);
    setPaymentMethod(PaymentMethod.CASH);
    setCategory('other');
    setDescription('');
    setPayee('');
    setReference('');
    setNotes('');
    setShowForm(false);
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
      const payOutData: Omit<PayOut, 'id' | 'payOutNumber' | 'createdAt' | 'updatedAt'> = {
        companyId,
        branchId,
        accountId,
        amount: amountNum,
        date: Timestamp.fromDate(new Date(date)),
        paymentMethod,
        reference: reference.trim() || undefined,
        category,
        payee: payee.trim() || undefined,
        description: description.trim(),
        paidBy: userProfile.id,
        notes: notes.trim() || undefined,
      };

      await createPayOut(payOutData);
      resetForm();
      // Reload pay-outs and accounts
      const [payOutsData, accountsData] = await Promise.all([
        getPayOuts(companyId, branchId),
        getAccounts(companyId, branchId),
      ]);
      setPayOuts(payOutsData);
      setAccounts(accountsData);
    } catch (error: any) {
      console.error('Error saving pay-out:', error);
      alert(error.message || 'Failed to save pay-out. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const getCategoryBadge = (category: PayOut['category']) => {
    const styles = {
      purchase: 'bg-blue-100 text-blue-800',
      supplier_payment: 'bg-purple-100 text-purple-800',
      expense: 'bg-red-100 text-red-800',
      transfer: 'bg-yellow-100 text-yellow-800',
      other: 'bg-gray-100 text-gray-800',
    };

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[category]}`}>
        {category.replace('_', ' ').toUpperCase()}
      </span>
    );
  };

  const totalPayOuts = filteredPayOuts.reduce((sum, p) => sum + p.amount, 0);

  return (
    <PageContainer maxWidth="xl" padding="md">
            {/* Form Modal */}
            {showForm && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-xl font-semibold text-gray-900 mb-4">New Pay Out</h2>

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
                        >
                          <option value="">Select account</option>
                          {accounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.name} ({formatCurrency(account.currentBalance)})
                            </option>
                          ))}
                        </select>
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

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Payment Method <span className="text-red-500">*</span>
                          </label>
                          <select
                            value={paymentMethod}
                            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                            required
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                          >
                            <option value={PaymentMethod.CASH}>Cash</option>
                            <option value={PaymentMethod.MPESA}>M-Pesa</option>
                            <option value={PaymentMethod.CARD}>Card</option>
                            <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
                          </select>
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

                    <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-200">
                      <Button variant="outline" onClick={resetForm}>
                        Cancel
                      </Button>
                      <Button onClick={handleSave} disabled={isSaving || !accountId || !amount || !description}>
                        {isSaving ? 'Saving...' : 'Save Pay Out'}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Filters */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by number, description, payee, or reference..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <select
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Accounts</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Categories</option>
                  <option value="purchase">Purchase</option>
                  <option value="supplier_payment">Supplier Payment</option>
                  <option value="expense">Expense</option>
                  <option value="transfer">Transfer</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            {/* Summary */}
            {filteredPayOuts.length > 0 && (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Total Pay Outs</p>
                    <p className="text-2xl font-bold text-red-600">{formatCurrency(totalPayOuts)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Count</p>
                    <p className="text-2xl font-bold text-gray-900">{filteredPayOuts.length}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Pay Outs List */}
            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : filteredPayOuts.length === 0 ? (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                <ArrowUpCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No pay-outs found</h3>
                <p className="text-gray-500 mb-4">Record money going out of your accounts</p>
                <Button onClick={() => setShowForm(true)} disabled={!branchId || accounts.length === 0}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create First Pay Out
                </Button>
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Pay Out Number
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Date
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Account
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Category
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Description
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {filteredPayOuts.map((payOut) => {
                        const account = accounts.find((a) => a.id === payOut.accountId);
                        return (
                          <tr key={payOut.id} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-sm font-medium text-gray-900">{payOut.payOutNumber}</div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {format(payOut.date.toDate(), 'MMM dd, yyyy')}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {account?.name || 'Unknown'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {getCategoryBadge(payOut.category)}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-900">
                              <div>{payOut.description}</div>
                              {payOut.payee && <div className="text-xs text-gray-500">Payee: {payOut.payee}</div>}
                              {payOut.reference && (
                                <div className="text-xs text-gray-500">Ref: {payOut.reference}</div>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-red-600">
                              {formatCurrency(payOut.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
    </PageContainer>
  );
}


