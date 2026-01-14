'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getAccounts, createAccount, updateAccount } from '@/lib/services/accounts';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { Search, Plus, Wallet, Edit } from 'lucide-react';
import Button from '@/components/ui/button';
import { Account } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';

export default function AccountCreationsPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filteredAccounts, setFilteredAccounts] = useState<Account[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Form states
  const [name, setName] = useState('');
  const [type, setType] = useState<Account['type']>('cash');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [currency, setCurrency] = useState('KES');
  const [notes, setNotes] = useState('');
  const [isCompanyWide, setIsCompanyWide] = useState(false);
  const [useInPOS, setUseInPOS] = useState(false);

  // Set header title and actions
  useEffect(() => {
    setTitle('Account Creations');
    setActions(
      <Button
        size="sm"
        onClick={() => setShowForm(true)}
        disabled={!branchId && !showForm}
      >
        <Plus className="w-4 h-4 mr-2" />
        New Account
      </Button>
    );

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, branchId, showForm]);

  // Load accounts
  useEffect(() => {
    const loadAccounts = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        // Get both company-wide and branch-specific accounts
        const [companyAccounts, branchAccounts] = await Promise.all([
          getAccounts(companyId, undefined, false),
          branchId ? getAccounts(companyId, branchId, false) : [],
        ]);

        const allAccounts = [...companyAccounts, ...branchAccounts];
        setAccounts(allAccounts);
        setFilteredAccounts(allAccounts);
      } catch (error) {
        console.error('Error loading accounts:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadAccounts();
  }, [companyId, branchId]);

  // Filter accounts
  useEffect(() => {
    if (!debouncedSearch) {
      setFilteredAccounts(accounts);
      return;
    }

    const query = debouncedSearch.toLowerCase();
    setFilteredAccounts(
      accounts.filter(
        (account) =>
          account.name.toLowerCase().includes(query) ||
          account.accountNumber?.toLowerCase().includes(query) ||
          account.bankName?.toLowerCase().includes(query)
      )
    );
  }, [debouncedSearch, accounts]);

  const resetForm = () => {
    setName('');
    setType('cash');
    setAccountNumber('');
    setBankName('');
    setCurrency('KES');
    setNotes('');
    setIsCompanyWide(false);
    setUseInPOS(false);
    setEditingAccount(null);
    setShowForm(false);
  };

  const handleEdit = (account: Account) => {
    setEditingAccount(account);
    setName(account.name);
    setType(account.type);
    setAccountNumber(account.accountNumber || '');
    setBankName(account.bankName || '');
    setCurrency(account.currency);
    setNotes(account.notes || '');
    setIsCompanyWide(!account.branchId);
    setUseInPOS(account.useInPOS || false);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!companyId || !name.trim()) {
      alert('Please fill in required fields');
      return;
    }

    if (type === 'bank' && !bankName.trim()) {
      alert('Please provide bank name for bank accounts');
      return;
    }

    setIsSaving(true);
    try {
      const accountData: Omit<Account, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'> = {
        companyId,
        branchId: isCompanyWide ? undefined : (branchId || undefined),
        name: name.trim(),
        type,
        accountNumber: accountNumber.trim() || undefined,
        bankName: type === 'bank' ? bankName.trim() : undefined,
        currency: currency.trim(),
        isActive: true,
        useInPOS,
        notes: notes.trim() || undefined,
      };

      if (editingAccount) {
        // For updates, only send the fields that can be changed
        const updateData: Partial<Account> = {
          name: accountData.name,
          type: accountData.type,
          accountNumber: accountData.accountNumber,
          bankName: accountData.bankName,
          currency: accountData.currency,
          isActive: accountData.isActive,
          useInPOS: accountData.useInPOS,
          notes: accountData.notes,
        };
        // Only update branchId if it changed
        if (accountData.branchId !== editingAccount.branchId) {
          updateData.branchId = accountData.branchId;
        }
        await updateAccount(editingAccount.id, updateData);
      } else {
        await createAccount(accountData);
      }

      resetForm();
      // Reload accounts
      const [companyAccounts, branchAccounts] = await Promise.all([
        getAccounts(companyId, undefined, false),
        branchId ? getAccounts(companyId, branchId, false) : [],
      ]);
      const allAccounts = [...companyAccounts, ...branchAccounts];
      setAccounts(allAccounts);
      setFilteredAccounts(allAccounts);
    } catch (error: any) {
      console.error('Error saving account:', error);
      const errorMessage = error.message || 'Failed to save account. Please try again.';
      alert(errorMessage);
      // Log full error for debugging
      console.error('Full error details:', {
        code: error.code,
        message: error.message,
        stack: error.stack,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const getTypeIcon = (type: Account['type']) => {
    switch (type) {
      case 'cash':
        return '💵';
      case 'bank':
        return '🏦';
      case 'mpesa':
        return '📱';
      case 'card':
        return '💳';
      default:
        return '💰';
    }
  };

  return (
    <PageContainer maxWidth="xl" padding="md">
            {/* Form Modal */}
            {showForm && (
              <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-xl font-semibold text-gray-900 mb-4">
                      {editingAccount ? 'Edit Account' : 'New Account'}
                    </h2>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Account Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="e.g., Main Cash, Equity Bank, M-Pesa Till"
                          required
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Account Type <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={type}
                          onChange={(e) => setType(e.target.value as Account['type'])}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                        >
                          <option value="cash">Cash</option>
                          <option value="bank">Bank</option>
                          <option value="mpesa">M-Pesa</option>
                          <option value="card">Card</option>
                          <option value="other">Other</option>
                        </select>
                      </div>

                      {type === 'bank' && (
                        <>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Bank Name <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={bankName}
                              onChange={(e) => setBankName(e.target.value)}
                              placeholder="e.g., Equity Bank, KCB, Co-operative Bank"
                              required
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              Account Number
                            </label>
                            <input
                              type="text"
                              value={accountNumber}
                              onChange={(e) => setAccountNumber(e.target.value)}
                              placeholder="Account number"
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                            />
                          </div>
                        </>
                      )}

                      {(type === 'mpesa' || type === 'other') && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Account Number / Identifier
                          </label>
                          <input
                            type="text"
                            value={accountNumber}
                            onChange={(e) => setAccountNumber(e.target.value)}
                            placeholder={type === 'mpesa' ? 'M-Pesa Till Number' : 'Account identifier'}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Currency
                          </label>
                          <select
                            value={currency}
                            onChange={(e) => setCurrency(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                          >
                            <option value="KES">KES (Kenyan Shilling)</option>
                            <option value="USD">USD (US Dollar)</option>
                            <option value="EUR">EUR (Euro)</option>
                          </select>
                        </div>

                        {branchId && (
                          <div>
                            <label className="flex items-center mt-8">
                              <input
                                type="checkbox"
                                checked={isCompanyWide}
                                onChange={(e) => setIsCompanyWide(e.target.checked)}
                                className="w-4 h-4 text-[#00a651] border-gray-300 rounded focus:ring-[#00a651]"
                              />
                              <span className="ml-2 text-sm text-gray-700">Company-wide account</span>
                            </label>
                          </div>
                        )}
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

                      <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
                        <div className="flex-1">
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Use in POS
                          </label>
                          <p className="text-xs text-gray-500">
                            {useInPOS ? 'This account will appear as a payment option in POS' : 'This account will not be available in POS'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setUseInPOS(!useInPOS)}
                          className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[#00a651] focus:ring-offset-2 ${
                            useInPOS ? 'bg-[#00a651]' : 'bg-gray-200'
                          }`}
                          role="switch"
                          aria-checked={useInPOS}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              useInPOS ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-200">
                      <Button variant="outline" onClick={resetForm}>
                        Cancel
                      </Button>
                      <Button onClick={handleSave} disabled={isSaving || !name.trim()}>
                        {isSaving ? 'Saving...' : editingAccount ? 'Update' : 'Create'} Account
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Search */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search accounts..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00a651] focus:border-[#00a651] transition-all"
                />
              </div>
            </div>

            {/* Accounts List */}
            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00a651]"></div>
              </div>
            ) : filteredAccounts.length === 0 ? (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                <Wallet className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No accounts found</h3>
                <p className="text-gray-500 mb-4">Create your first account to get started</p>
                <Button onClick={() => setShowForm(true)} disabled={!branchId}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Account
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredAccounts.map((account) => (
                  <div
                    key={account.id}
                    className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl">{getTypeIcon(account.type)}</span>
                        <div>
                          <h3 className="font-semibold text-gray-900">{account.name}</h3>
                          <p className="text-sm text-gray-500 capitalize">{account.type.replace('_', ' ')}</p>
                        </div>
                      </div>
                      {account.isActive ? (
                        <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                          Active
                        </span>
                      ) : (
                        <span className="px-2 py-1 bg-gray-100 text-gray-800 text-xs rounded-full">
                          Inactive
                        </span>
                      )}
                    </div>

                    <div className="space-y-2 mb-4">
                      {account.accountNumber && (
                        <div className="text-sm text-gray-600">
                          <span className="font-medium">Account:</span> {account.accountNumber}
                        </div>
                      )}
                      {account.bankName && (
                        <div className="text-sm text-gray-600">
                          <span className="font-medium">Bank:</span> {account.bankName}
                        </div>
                      )}
                      <div className="text-sm text-gray-600">
                        <span className="font-medium">Currency:</span> {account.currency}
                      </div>
                      {!account.branchId && (
                        <div className="text-xs text-[#2563eb] font-medium">Company-wide</div>
                      )}
                      {account.useInPOS && (
                        <div className="text-xs text-[#00a651] font-medium flex items-center gap-1">
                          <span>✓</span> Available in POS
                        </div>
                      )}
                    </div>

                    <div className="border-t border-gray-200 pt-4 mb-4">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-gray-600">Current Balance</span>
                        <span className="text-2xl font-bold text-gray-900">
                          {formatCurrency(account.currentBalance)}
                        </span>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(account)}
                        className="flex-1"
                      >
                        <Edit className="w-4 h-4 mr-1" />
                        Edit
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
    </PageContainer>
  );
}


