'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  getCustomersWithBalances,
  formatReminderMessage,
  CustomerWithBalance,
} from '@/lib/services/reminders';
import { getCompany } from '@/lib/services/companies';
import { getBranch } from '@/lib/services/branches';
import { shareViaSMS } from '@/lib/utils/share';
import { formatCurrency } from '@/lib/utils/format';
import { Search, Send, Phone, CheckSquare, Square, AlertCircle, RefreshCw } from 'lucide-react';
import Button from '@/components/ui/button';
import { useDebounce } from '@/lib/hooks/useDebounce';

export default function RemindersPage() {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [customers, setCustomers] = useState<CustomerWithBalance[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<CustomerWithBalance[]>([]);
  const [selectedCustomers, setSelectedCustomers] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [minBalance, setMinBalance] = useState('0');
  const [customMessage, setCustomMessage] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [branchName, setBranchName] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 300);

  useEffect(() => {
    setTitle('Payment Reminders');
    setActions(null);
    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions]);

  // Load customers with balances
  useEffect(() => {
    const loadCustomers = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const minBalanceNum = parseFloat(minBalance) || 0;
        const customersData = await getCustomersWithBalances(companyId, branchId || undefined, minBalanceNum);
        setCustomers(customersData);
        setFilteredCustomers(customersData);

        // Load company and branch names
        const [company, branch] = await Promise.all([
          getCompany(companyId),
          branchId ? getBranch(branchId) : Promise.resolve(null),
        ]);
        setCompanyName(company?.name || '');
        setBranchName(branch?.name || '');
      } catch (error) {
        console.error('Error loading customers:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadCustomers();
  }, [companyId, branchId, minBalance]);

  // Filter customers
  useEffect(() => {
    let filtered = customers;

    if (debouncedSearch) {
      const query = debouncedSearch.toLowerCase();
      filtered = filtered.filter(
        (customer) =>
          customer.name.toLowerCase().includes(query) ||
          customer.phone.includes(query) ||
          customer.email?.toLowerCase().includes(query)
      );
    }

    setFilteredCustomers(filtered);
  }, [debouncedSearch, customers]);

  const toggleCustomerSelection = (customerId: string) => {
    const newSelected = new Set(selectedCustomers);
    if (newSelected.has(customerId)) {
      newSelected.delete(customerId);
    } else {
      newSelected.add(customerId);
    }
    setSelectedCustomers(newSelected);
  };

  const selectAll = () => {
    if (selectedCustomers.size === filteredCustomers.length) {
      setSelectedCustomers(new Set());
    } else {
      setSelectedCustomers(new Set(filteredCustomers.map((c) => c.id)));
    }
  };

  const handleSendReminders = async () => {
    if (selectedCustomers.size === 0) {
      alert('Please select at least one customer to send reminders to');
      return;
    }

    const selectedCustomersList = filteredCustomers.filter((c) => selectedCustomers.has(c.id));
    const customersWithoutPhone = selectedCustomersList.filter((c) => !c.phone);

    if (customersWithoutPhone.length > 0) {
      alert(
        `The following customers don't have phone numbers: ${customersWithoutPhone.map((c) => c.name).join(', ')}`
      );
      return;
    }

    if (!confirm(`Send reminders to ${selectedCustomers.size} customer(s)?`)) {
      return;
    }

    setIsSending(true);
    let successCount = 0;
    let failCount = 0;

    try {
      for (const customer of selectedCustomersList) {
        try {
          const message = formatReminderMessage(customer, companyName, branchName, customMessage || undefined);
          shareViaSMS(message, customer.phone);
          successCount++;
          // Small delay to avoid overwhelming the SMS app
          await new Promise((resolve) => setTimeout(resolve, 500));
        } catch (error) {
          console.error(`Error sending reminder to ${customer.name}:`, error);
          failCount++;
        }
      }

      alert(`Reminders sent: ${successCount} successful, ${failCount} failed`);
      setSelectedCustomers(new Set());
    } catch (error) {
      console.error('Error sending reminders:', error);
      alert('Failed to send some reminders. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <PageContainer maxWidth="full">
      <div className="space-y-6">
        {/* Filters and Actions */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Search Customers
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by name, phone, or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Minimum Balance (KES)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={minBalance}
                onChange={(e) => setMinBalance(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div className="flex items-end">
              <Button
                onClick={handleSendReminders}
                disabled={selectedCustomers.size === 0 || isSending}
                className="w-full"
              >
                {isSending ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Send Reminders ({selectedCustomers.size})
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Custom Message */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Custom Message (Optional)
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Use placeholders: {'{customerName}'}, {'{balance}'}, {'{companyName}'}, {'{branchName}'}
            </p>
            <textarea
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="Leave empty to use default message..."
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Info Banner */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <h3 className="font-semibold text-blue-900 mb-1">Payment Reminders</h3>
              <p className="text-sm text-blue-800">
                Select customers with outstanding balances and send them payment reminders via SMS.
                The SMS app will open on your device to send the messages.
              </p>
            </div>
          </div>
        </div>

        {/* Customers List */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              Customers with Outstanding Balances
            </h2>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">
                {filteredCustomers.length} customer(s) found
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={selectAll}
                disabled={filteredCustomers.length === 0}
              >
                {selectedCustomers.size === filteredCustomers.length ? (
                  <>
                    <CheckSquare className="w-4 h-4 mr-2" />
                    Deselect All
                  </>
                ) : (
                  <>
                    <Square className="w-4 h-4 mr-2" />
                    Select All
                  </>
                )}
              </Button>
            </div>
          </div>

          {isLoading ? (
            <div className="p-12 text-center">
              <RefreshCw className="w-8 h-8 text-gray-400 mx-auto mb-4 animate-spin" />
              <p className="text-gray-500">Loading customers...</p>
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div className="p-12 text-center">
              <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500">No customers with outstanding balances found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">
                      <input
                        type="checkbox"
                        checked={selectedCustomers.size === filteredCustomers.length && filteredCustomers.length > 0}
                        onChange={selectAll}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Customer Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Phone
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Email
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Outstanding Balance
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredCustomers.map((customer) => (
                    <tr
                      key={customer.id}
                      className={`hover:bg-gray-50 transition-colors ${
                        selectedCustomers.has(customer.id) ? 'bg-blue-50' : ''
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={selectedCustomers.has(customer.id)}
                          onChange={() => toggleCustomerSelection(customer.id)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">{customer.name}</div>
                        {customer.address && (
                          <div className="text-xs text-gray-500">{customer.address}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-gray-400" />
                          <span className="text-sm text-gray-900">{customer.phone}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-sm text-gray-900">{customer.email || '-'}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <span className="text-sm font-semibold text-red-600">
                          {formatCurrency(customer.currentBalance)}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-center">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const message = formatReminderMessage(
                              customer,
                              companyName,
                              branchName,
                              customMessage || undefined
                            );
                            shareViaSMS(message, customer.phone);
                          }}
                          title="Send reminder to this customer"
                        >
                          <Send className="w-4 h-4 mr-1" />
                          Send
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Summary */}
          {filteredCustomers.length > 0 && (
            <div className="bg-gray-50 px-4 py-3 border-t border-gray-200">
              <div className="flex justify-between items-center text-sm">
                <span className="text-gray-600">
                  Total Outstanding: <span className="font-semibold text-red-600">
                    {formatCurrency(
                      filteredCustomers.reduce((sum, c) => sum + c.currentBalance, 0)
                    )}
                  </span>
                </span>
                <span className="text-gray-600">
                  Selected: <span className="font-semibold text-gray-900">
                    {selectedCustomers.size} customer(s)
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </PageContainer>
  );
}

