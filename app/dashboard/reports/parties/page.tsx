'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { getCustomerLedger, getSupplierLedger } from '@/lib/services/ledgers';
import { getCustomers } from '@/lib/services/customers';
import { getSuppliers } from '@/lib/services/suppliers';
import { formatCurrency } from '@/lib/utils/format';
import { format, startOfDay, endOfDay, subDays } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Users, FileText, Calendar, Download, Search } from 'lucide-react';
import Button from '@/components/ui/button';
import { CustomerLedger, SupplierLedger, Customer, Supplier } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';

interface PartyItem {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  currentBalance: number;
  type: 'customer' | 'supplier';
}

export default function PartyReportsPage() {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedPartyId, setSelectedPartyId] = useState<string>('');
  const [selectedPartyType, setSelectedPartyType] = useState<'customer' | 'supplier' | null>(null);
  const [ledger, setLedger] = useState<CustomerLedger[] | SupplierLedger[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [startDate, setStartDate] = useState(subDays(new Date(), 30).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [partyTypeFilter, setPartyTypeFilter] = useState<'all' | 'customer' | 'supplier'>('all');
  const debouncedSearch = useDebounce(searchQuery, 300);

  useEffect(() => {
    const loadParties = async () => {
      if (!companyId) return;

      try {
        const [customersData, suppliersData] = await Promise.all([
          getCustomers(companyId),
          getSuppliers(companyId),
        ]);
        setCustomers(customersData);
        setSuppliers(suppliersData);
      } catch (error) {
        console.error('Error loading parties:', error);
      }
    };

    loadParties();
  }, [companyId]);

  useEffect(() => {
    const loadLedger = async () => {
      if (!companyId || !selectedPartyId || !selectedPartyType) {
        setLedger([]);
        return;
      }

      setIsLoading(true);
      try {
        const start = startOfDay(new Date(startDate));
        const end = endOfDay(new Date(endDate));

        if (selectedPartyType === 'customer') {
          const ledgerData = await getCustomerLedger(selectedPartyId, companyId, start, end);
          setLedger(ledgerData);
        } else {
          const ledgerData = await getSupplierLedger(selectedPartyId, companyId, start, end);
          setLedger(ledgerData);
        }
      } catch (error) {
        console.error('Error loading ledger:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadLedger();
  }, [companyId, selectedPartyId, selectedPartyType, startDate, endDate]);

  // Combine customers and suppliers into one list
  const allParties: PartyItem[] = [
    ...customers.map(c => ({ ...c, type: 'customer' as const })),
    ...suppliers.map(s => ({ ...s, type: 'supplier' as const }))
  ];

  const filteredParties = allParties.filter((party) => {
    // Filter by type
    if (partyTypeFilter !== 'all' && party.type !== partyTypeFilter) {
      return false;
    }
    
    // Filter by search
    if (!debouncedSearch) return true;
    const query = debouncedSearch.toLowerCase();
    return party.name.toLowerCase().includes(query) || 
           party.phone?.toLowerCase().includes(query) ||
           party.email?.toLowerCase().includes(query);
  });

  const selectedParty = selectedPartyType === 'customer'
    ? customers.find((c) => c.id === selectedPartyId)
    : selectedPartyType === 'supplier'
    ? suppliers.find((s) => s.id === selectedPartyId)
    : null;

  const handlePartySelect = (partyId: string, type: 'customer' | 'supplier') => {
    setSelectedPartyId(partyId);
    setSelectedPartyType(type);
  };

  const { setTitle } = useHeader();

  useEffect(() => {
    setTitle('Party Reports & Ledgers');
    return () => setTitle(null);
  }, [setTitle]);

  const openingBalance = selectedParty?.currentBalance || 0;
  const closingBalance = ledger.length > 0 
    ? (ledger[ledger.length - 1] as any).balance 
    : openingBalance;

  const totalDebits = ledger.filter((e) => e.type === 'debit').reduce((sum, e) => sum + e.amount, 0);
  const totalCredits = ledger.filter((e) => e.type === 'credit').reduce((sum, e) => sum + e.amount, 0);

  return (
    <PageContainer maxWidth="full" padding="none" className="h-[calc(100vh-4rem)] flex overflow-hidden p-0">
      {/* Left Side - 30% - Parties List */}
      <div className="w-[30%] flex flex-col border-r border-gray-200 bg-white">
        {/* Filters and Search */}
        <div className="p-4 border-b border-gray-200 space-y-4">
          {/* Party Type Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Party Type
            </label>
            <select
              value={partyTypeFilter}
              onChange={(e) => {
                setPartyTypeFilter(e.target.value as 'all' | 'customer' | 'supplier');
                setSelectedPartyId('');
                setSelectedPartyType(null);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All Parties</option>
              <option value="customer">Customers</option>
              <option value="supplier">Suppliers</option>
            </select>
          </div>

          {/* Search */}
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

        {/* Parties List */}
        <div className="flex-1 overflow-y-auto">
          {filteredParties.length === 0 ? (
            <div className="p-8 text-center">
              <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-500">No parties found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {filteredParties.map((party) => (
                <div
                  key={`${party.type}-${party.id}`}
                  onClick={() => handlePartySelect(party.id, party.type)}
                  className={`p-4 cursor-pointer hover:bg-gray-50 transition-colors ${
                    selectedPartyId === party.id && selectedPartyType === party.type
                      ? 'bg-blue-50 border-l-4 border-blue-500' 
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium text-gray-900 truncate">{party.name}</h3>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          party.type === 'customer' 
                            ? 'bg-blue-100 text-blue-800' 
                            : 'bg-purple-100 text-purple-800'
                        }`}>
                          {party.type === 'customer' ? 'Customer' : 'Supplier'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mt-1">
                        {party.phone || 'No phone'}
                      </p>
                      <div className={`text-sm font-medium mt-2 ${
                        party.currentBalance >= 0 ? 'text-red-600' : 'text-green-600'
                      }`}>
                        {formatCurrency(Math.abs(party.currentBalance))}
                        {party.currentBalance >= 0 
                          ? (party.type === 'customer' ? ' (Owes)' : ' (We owe)')
                          : (party.type === 'customer' ? ' (Credit)' : ' (They owe)')
                        }
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

          {/* Right Side - 70% - Ledger Details */}
          <div className="flex-1 flex flex-col overflow-hidden">
            {selectedPartyId ? (
              <>
                {/* Party Details Section */}
                <div className="flex-1 overflow-y-auto p-6">
                  <div className="space-y-6">
                    {/* Party Header */}
                    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <h2 className="text-2xl font-bold text-gray-900">{selectedParty?.name}</h2>
                          <p className="text-sm text-gray-500 mt-1">
                            {selectedParty?.phone || 'No phone'}
                            {selectedParty?.email && ` • ${selectedParty.email}`}
                          </p>
                        </div>
                      </div>

                      {/* Summary Cards */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
                        <div>
                          <label className="text-xs font-medium text-gray-500 uppercase">Opening Balance</label>
                          <p className={`text-lg font-bold mt-1 ${
                            openingBalance >= 0 ? 'text-red-600' : 'text-green-600'
                          }`}>
                            {formatCurrency(Math.abs(openingBalance))}
                          </p>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-500 uppercase">Total Debits</label>
                          <p className="text-lg font-bold text-red-600 mt-1">{formatCurrency(totalDebits)}</p>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-500 uppercase">Total Credits</label>
                          <p className="text-lg font-bold text-green-600 mt-1">{formatCurrency(totalCredits)}</p>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-500 uppercase">Closing Balance</label>
                          <p className={`text-lg font-bold mt-1 ${
                            closingBalance >= 0 ? 'text-red-600' : 'text-green-600'
                          }`}>
                            {formatCurrency(Math.abs(closingBalance))}
                          </p>
                        </div>
                      </div>

                      {/* Filters */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-6 border-t border-gray-200">
                        <div>
                          <label className="block text-xs font-medium text-gray-500 uppercase mb-2">
                            Start Date
                          </label>
                          <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-500 uppercase mb-2">
                            End Date
                          </label>
                          <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>
                        <div className="flex items-end">
                          <Button variant="outline" className="w-full">
                            <Download className="w-4 h-4 mr-2" />
                            Export
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* Ledger Table */}
                    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                      <h3 className="text-lg font-semibold text-gray-900 mb-4">Transaction Ledger</h3>

                      {isLoading ? (
                        <div className="flex justify-center py-12">
                          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                        </div>
                      ) : ledger.length === 0 ? (
                        <p className="text-gray-500 text-center py-8">No transactions found</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                              <tr>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Date
                                </th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Reference
                                </th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Description
                                </th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Debit
                                </th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Credit
                                </th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                  Balance
                                </th>
                              </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                              {/* Opening Balance Row */}
                              <tr className="bg-gray-50">
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                  {format(new Date(startDate), 'MMM dd, yyyy')}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">-</td>
                                <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                  Opening Balance
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-right text-sm text-gray-500">
                                  {openingBalance >= 0 ? formatCurrency(openingBalance) : '-'}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-right text-sm text-gray-500">
                                  {openingBalance < 0 ? formatCurrency(Math.abs(openingBalance)) : '-'}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium text-gray-900">
                                  {formatCurrency(Math.abs(openingBalance))}
                                </td>
                              </tr>

                              {ledger.map((entry) => (
                                <tr key={entry.id} className="hover:bg-gray-50">
                                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                    {format(entry.date.toDate(), 'MMM dd, yyyy')}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                                    {entry.reference || '-'}
                                  </td>
                                  <td className="px-4 py-3 text-sm text-gray-900">
                                    {entry.description}
                                    {entry.category && (
                                      <span className="ml-2 text-xs text-gray-500">({entry.category})</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-red-600">
                                    {entry.type === 'debit' ? formatCurrency(entry.amount) : '-'}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-green-600">
                                    {entry.type === 'credit' ? formatCurrency(entry.amount) : '-'}
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                                    {formatCurrency(Math.abs(entry.balance))}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center">
                  <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No party selected</h3>
                  <p className="text-gray-500">Select a party from the list to view their ledger</p>
                </div>
              </div>
            )}
          </div>
    </PageContainer>
  );
}


