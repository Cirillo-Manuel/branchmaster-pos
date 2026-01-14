'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import { createCustomer } from '@/lib/services/customers';
import { getCompanyBranches } from '@/lib/services/branches';
import { formatPhoneNumber } from '@/lib/utils/phone';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Save, ArrowLeft, UserCheck, FilePlus } from 'lucide-react';
import Button from '@/components/ui/button';
import { validateKRAPIN, formatKRAPIN, normalizeKRAPIN } from '@/lib/utils/kra-pin';
import { Branch } from '@/types';

export default function NewCustomerPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [isSaving, setIsSaving] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);

  // Form states
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [formattedPhone, setFormattedPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [taxId, setTaxId] = useState('');
  const [taxIdError, setTaxIdError] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState<string>(branchId || '');
  const [openingBalance, setOpeningBalance] = useState('');
  const [openingBalanceType, setOpeningBalanceType] = useState<'owe' | 'owed'>('owe');
  const [notes, setNotes] = useState('');

  // Load branches for selection
  useEffect(() => {
    const loadBranches = async () => {
      if (!companyId) return;

      try {
        const companyBranches = await getCompanyBranches(companyId);
        setBranches(companyBranches);
        // If user has a branchId and it's in the list, set it as default
        if (branchId && companyBranches.some(b => b.id === branchId)) {
          setSelectedBranchId(branchId);
        } else if (companyBranches.length > 0) {
          setSelectedBranchId(companyBranches[0].id);
        }
      } catch (error) {
        console.error('Error loading branches:', error);
      }
    };

    loadBranches();
  }, [companyId, branchId]);

  // Format phone number on change
  const handlePhoneChange = (value: string) => {
    setPhone(value);
    if (value) {
      const formatted = formatPhoneNumber(value);
      setFormattedPhone(formatted);
    } else {
      setFormattedPhone('');
    }
  };

  const handleTaxIdChange = (value: string) => {
    setTaxId(value);
    setTaxIdError('');
    
    // Auto-format as user types
    if (value.trim()) {
      const formatted = formatKRAPIN(value);
      if (formatted !== value) {
        // Only update if formatting changed the value
        const normalized = normalizeKRAPIN(value);
        if (normalized.length <= 11) {
          setTaxId(formatted);
        }
      }
      
      // Validate if complete
      if (normalizeKRAPIN(value).length === 11) {
        if (!validateKRAPIN(value)) {
          setTaxIdError('Invalid KRA PIN format. Expected: P-XXXXX-XXXXX-X or A-XXXXX-XXXXX-X');
        }
      }
    }
  };

  const handleSaveCustomer = async () => {
    if (!companyId || !name.trim() || !phone.trim()) {
      alert('Please fill in required fields (Name and Phone)');
      return;
    }

    if (!selectedBranchId) {
      alert('Please select a branch for the customer');
      return;
    }

    // Validate KRA PIN if provided
    if (taxId.trim() && !validateKRAPIN(taxId)) {
      setTaxIdError('Invalid KRA PIN format. Expected: P-XXXXX-XXXXX-X or A-XXXXX-XXXXX-X');
      return;
    }

    setIsSaving(true);
    try {
      // Calculate opening balance
      // If customer owes us (positive balance), openingBalanceType is 'owe'
      // If we owe customer (negative balance), openingBalanceType is 'owed'
      const balance = openingBalance 
        ? (openingBalanceType === 'owe' ? parseFloat(openingBalance) : -parseFloat(openingBalance))
        : 0;

      const customerData: Omit<import('@/types').Customer, 'id' | 'currentBalance' | 'loyaltyPoints' | 'createdAt' | 'updatedAt'> = {
        companyId,
        branchId: selectedBranchId,
        name: name.trim(),
        phone: formattedPhone,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        taxId: taxId.trim() ? normalizeKRAPIN(taxId.trim()) : undefined,
        creditLimit: creditLimit ? parseFloat(creditLimit) : undefined,
        tags: [],
        notes: notes.trim() || undefined,
        isActive: true,
      };

      await createCustomer(customerData, balance);
      router.push('/dashboard/parties/customers');
    } catch (error) {
      console.error('Error creating customer:', error);
      alert('Failed to create customer. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndNewCustomer = async () => {
    if (!companyId || !name.trim() || !phone.trim()) {
      alert('Please fill in required fields (Name and Phone)');
      return;
    }

    if (!selectedBranchId) {
      alert('Please select a branch for the customer');
      return;
    }

    // Validate KRA PIN if provided
    if (taxId.trim() && !validateKRAPIN(taxId)) {
      setTaxIdError('Invalid KRA PIN format. Expected: P-XXXXX-XXXXX-X or A-XXXXX-XXXXX-X');
      return;
    }

    setIsSaving(true);
    try {
      // Calculate opening balance
      // If customer owes us (positive balance), openingBalanceType is 'owe'
      // If we owe customer (negative balance), openingBalanceType is 'owed'
      const balance = openingBalance 
        ? (openingBalanceType === 'owe' ? parseFloat(openingBalance) : -parseFloat(openingBalance))
        : 0;

      const customerData: Omit<import('@/types').Customer, 'id' | 'currentBalance' | 'loyaltyPoints' | 'createdAt' | 'updatedAt'> = {
        companyId,
        branchId: selectedBranchId,
        name: name.trim(),
        phone: formattedPhone,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        taxId: taxId.trim() ? normalizeKRAPIN(taxId.trim()) : undefined,
        creditLimit: creditLimit ? parseFloat(creditLimit) : undefined,
        tags: [],
        notes: notes.trim() || undefined,
        isActive: true,
      };

      await createCustomer(customerData, balance);

      // Reset form to initial state
      setName('');
      setPhone('');
      setFormattedPhone('');
      setEmail('');
      setAddress('');
      setTaxId('');
      setTaxIdError('');
      setCreditLimit('');
      setOpeningBalance('');
      setOpeningBalanceType('owe');
      setNotes('');
      
      // Reset selected branch to default (first branch or user's branch)
      if (branchId && branches.some(b => b.id === branchId)) {
        setSelectedBranchId(branchId);
      } else if (branches.length > 0) {
        setSelectedBranchId(branches[0].id);
      }
    } catch (error) {
      console.error('Error creating customer:', error);
      alert('Failed to create customer. Please try again.');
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
                  onClick={() => router.push('/dashboard/parties/customers')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                  New Customer
                </h1>
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto w-full py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 space-y-6">
              <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                <UserCheck className="w-5 h-5" />
                Customer Information
              </h2>

              {/* Basic Information */}
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Customer name"
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="0712345678 or 0123456789"
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  {formattedPhone && (
                    <p className="mt-1 text-xs text-gray-500">
                      Formatted: {formattedPhone}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email
                  </label>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Address
                  </label>
                  <textarea
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    rows={2}
                    placeholder="Customer address"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    KRA PIN <span className="text-xs text-gray-500">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => handleTaxIdChange(e.target.value)}
                    placeholder="P-XXXXX-XXXXX-X or A-XXXXX-XXXXX-X"
                    maxLength={15}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      taxIdError ? 'border-red-500' : 'border-gray-300'
                    }`}
                  />
                  {taxIdError && (
                    <p className="mt-1 text-xs text-red-500">{taxIdError}</p>
                  )}
                  {taxId && !taxIdError && validateKRAPIN(taxId) && (
                    <p className="mt-1 text-xs text-green-600">✓ Valid KRA PIN format</p>
                  )}
                  <p className="mt-1 text-xs text-gray-500">
                    Format: P-XXXXX-XXXXX-X (Individual) or A-XXXXX-XXXXX-X (Company)
                  </p>
                </div>

                {/* Branch Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Branch <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">Select a branch</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Credit Limit */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Credit Limit
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="0.01"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Opening Balance */}
                <div className="border-t border-gray-200 pt-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Opening Balance (Optional)
                  </label>
                  <div className="space-y-3">
                    <div className="flex gap-3">
                      <label className="flex items-center">
                        <input
                          type="radio"
                          name="balanceType"
                          value="owe"
                          checked={openingBalanceType === 'owe'}
                          onChange={(e) => setOpeningBalanceType(e.target.value as 'owe' | 'owed')}
                          className="mr-2"
                        />
                        <span className="text-sm text-gray-700">Customer owes business</span>
                      </label>
                      <label className="flex items-center">
                        <input
                          type="radio"
                          name="balanceType"
                          value="owed"
                          checked={openingBalanceType === 'owed'}
                          onChange={(e) => setOpeningBalanceType(e.target.value as 'owe' | 'owed')}
                          className="mr-2"
                        />
                        <span className="text-sm text-gray-700">Business owes customer</span>
                      </label>
                    </div>
                    <input
                      type="number"
                    inputMode="numeric"
                      min="0"
                      step="0.01"
                      value={openingBalance}
                      onChange={(e) => setOpeningBalance(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    {openingBalance && (
                      <p className="text-xs text-gray-500">
                        {openingBalanceType === 'owe' 
                          ? `Customer will owe: ${formatCurrency(parseFloat(openingBalance) || 0)}`
                          : `Business will owe: ${formatCurrency(parseFloat(openingBalance) || 0)}`}
                      </p>
                    )}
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
                    placeholder="Additional notes about the customer"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Save Button */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <Button
                  variant="outline"
                  onClick={() => router.push('/dashboard/parties/customers')}
                >
                  Cancel
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSaveAndNewCustomer}
                  disabled={isSaving || !name.trim() || !phone.trim() || !selectedBranchId}
                >
                  <FilePlus className="w-4 h-4 mr-2" />
                  {isSaving ? 'Saving...' : 'Save and New'}
                </Button>
                <Button
                  onClick={handleSaveCustomer}
                  disabled={isSaving || !name.trim() || !phone.trim() || !selectedBranchId}
                >
                  <Save className="w-4 h-4 mr-2" />
                  {isSaving ? 'Saving...' : 'Save Customer'}
                </Button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

