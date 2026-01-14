'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import { createSupplier } from '@/lib/services/suppliers';
import { formatPhoneNumber } from '@/lib/utils/phone';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Save, ArrowLeft, Store, FilePlus } from 'lucide-react';
import Button from '@/components/ui/button';
import { validateKRAPIN, formatKRAPIN, normalizeKRAPIN } from '@/lib/utils/kra-pin';

export default function NewSupplierPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const [isSaving, setIsSaving] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [formattedPhone, setFormattedPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [taxId, setTaxId] = useState('');
  const [taxIdError, setTaxIdError] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('30');
  const [creditLimit, setCreditLimit] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [openingBalanceType, setOpeningBalanceType] = useState<'owe' | 'owed'>('owe');
  const [notes, setNotes] = useState('');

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

  const handleSaveSupplier = async () => {
    if (!companyId || !name.trim() || !phone.trim()) {
      alert('Please fill in required fields (Name and Phone)');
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
      // If we owe supplier (positive balance), openingBalanceType is 'owe'
      // If supplier owes us (negative balance), openingBalanceType is 'owed'
      const balance = openingBalance 
        ? (openingBalanceType === 'owe' ? parseFloat(openingBalance) : -parseFloat(openingBalance))
        : 0;

      const supplierData: Omit<import('@/types').Supplier, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'> = {
        companyId,
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: formattedPhone,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        taxId: taxId.trim() ? normalizeKRAPIN(taxId.trim()) : undefined,
        paymentTerms: parseInt(paymentTerms) || 30,
        creditLimit: creditLimit ? parseFloat(creditLimit) : undefined,
        notes: notes.trim() || undefined,
        isActive: true,
      };

      await createSupplier(supplierData, balance);
      router.push('/dashboard/parties/suppliers');
    } catch (error) {
      console.error('Error creating supplier:', error);
      alert('Failed to create supplier. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndNewSupplier = async () => {
    if (!companyId || !name.trim() || !phone.trim()) {
      alert('Please fill in required fields (Name and Phone)');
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
      // If we owe supplier (positive balance), openingBalanceType is 'owe'
      // If supplier owes us (negative balance), openingBalanceType is 'owed'
      const balance = openingBalance 
        ? (openingBalanceType === 'owe' ? parseFloat(openingBalance) : -parseFloat(openingBalance))
        : 0;

      const supplierData: Omit<import('@/types').Supplier, 'id' | 'currentBalance' | 'createdAt' | 'updatedAt'> = {
        companyId,
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: formattedPhone,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        taxId: taxId.trim() ? normalizeKRAPIN(taxId.trim()) : undefined,
        paymentTerms: parseInt(paymentTerms) || 30,
        creditLimit: creditLimit ? parseFloat(creditLimit) : undefined,
        notes: notes.trim() || undefined,
        isActive: true,
      };

      await createSupplier(supplierData, balance);

      // Reset form to initial state
      setName('');
      setContactPerson('');
      setPhone('');
      setFormattedPhone('');
      setEmail('');
      setAddress('');
      setTaxId('');
      setTaxIdError('');
      setPaymentTerms('30');
      setCreditLimit('');
      setOpeningBalance('');
      setOpeningBalanceType('owe');
      setNotes('');
    } catch (error) {
      console.error('Error creating supplier:', error);
      alert('Failed to create supplier. Please try again.');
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
                  onClick={() => router.push('/dashboard/parties/suppliers')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                  New Supplier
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
                <Store className="w-5 h-5" />
                Supplier Information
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
                    placeholder="Supplier name"
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Contact person name"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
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
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="supplier@example.com"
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
                    placeholder="Supplier address"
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

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Payment Terms (Days)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value)}
                      placeholder="30"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Credit Limit
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={creditLimit}
                      onChange={(e) => setCreditLimit(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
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
                        <span className="text-sm text-gray-700">Business owes supplier</span>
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
                        <span className="text-sm text-gray-700">Supplier owes business</span>
                      </label>
                    </div>
                    <input
                      type="number"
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
                          ? `Business will owe: ${formatCurrency(parseFloat(openingBalance) || 0)}`
                          : `Supplier will owe: ${formatCurrency(parseFloat(openingBalance) || 0)}`}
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
                    placeholder="Additional notes about the supplier"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Save Button */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <Button
                  variant="outline"
                  onClick={() => router.push('/dashboard/parties/suppliers')}
                >
                  Cancel
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSaveAndNewSupplier}
                  disabled={isSaving || !name.trim() || !phone.trim()}
                >
                  <FilePlus className="w-4 h-4 mr-2" />
                  {isSaving ? 'Saving...' : 'Save and New'}
                </Button>
                <Button
                  onClick={handleSaveSupplier}
                  disabled={isSaving || !name.trim() || !phone.trim()}
                >
                  <Save className="w-4 h-4 mr-2" />
                  {isSaving ? 'Saving...' : 'Save Supplier'}
                </Button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

