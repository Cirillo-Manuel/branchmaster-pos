'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getCustomers } from '@/lib/services/customers';
import { useHeader } from '@/components/layout/HeaderContext';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Search, UserCheck, Plus, Phone, Mail, MapPin, Upload } from 'lucide-react';
import Button from '@/components/ui/button';
import { Customer } from '@/types';
import { getBranch } from '@/lib/services/branches';
import PageContainer from '@/components/layout/PageContainer';

export default function CustomersPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const loadCustomers = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        // For branch-specific users, filter by branchId
        // For company admins, show all customers or filtered by selected branch
        const data = await getCustomers(companyId, branchId || undefined, 200);
        setCustomers(data);
      } catch (error) {
        console.error('Error loading customers:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadCustomers();
  }, [companyId, branchId]);

  // Set header title and actions
  useEffect(() => {
    setTitle('Customers');
    setActions(
      <>
        <Button
          size="sm"
          variant="outline"
          onClick={() => router.push('/dashboard/parties/import')}
        >
          <Upload className="w-4 h-4 mr-2" />
          Import
        </Button>
        <Button
          size="sm"
          onClick={() => router.push('/dashboard/parties/customers/new')}
        >
          <Plus className="w-4 h-4 mr-2" />
          New Customer
        </Button>
      </>
    );

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, router]);

  // Filter customers based on search query
  const filteredCustomers = customers.filter((customer) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      customer.name.toLowerCase().includes(query) ||
      customer.phone.includes(query) ||
      customer.email?.toLowerCase().includes(query) ||
      customer.address?.toLowerCase().includes(query)
    );
  });

  return (
    <PageContainer padding="md">
          {/* Search and Filters */}
          <div className="mb-4 sm:mb-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by name, phone, email, or address..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Customers Grid */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
              <UserCheck className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No customers found</h3>
              <p className="text-gray-500 mb-4">
                {searchQuery
                  ? 'Try adjusting your search criteria'
                  : 'No customers have been added yet'}
              </p>
              <Button onClick={() => router.push('/dashboard/parties/customers/new')}>
                <Plus className="w-4 h-4 mr-2" />
                Add First Customer
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredCustomers.map((customer) => (
                <div
                  key={customer.id}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 hover:shadow-md transition-shadow cursor-pointer"
                  onClick={() => {
                    // TODO: Navigate to customer detail page
                    console.log('View customer:', customer.id);
                  }}
                >
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="font-semibold text-gray-900 text-lg">{customer.name}</h3>
                    {customer.isActive ? (
                      <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                        Active
                      </span>
                    ) : (
                      <span className="px-2 py-1 bg-gray-100 text-gray-800 text-xs rounded-full">
                        Inactive
                      </span>
                    )}
                  </div>
                  
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2 text-gray-600">
                      <Phone className="w-4 h-4" />
                      <span>{customer.phone}</span>
                    </div>
                    {customer.email && (
                      <div className="flex items-center gap-2 text-gray-600">
                        <Mail className="w-4 h-4" />
                        <span className="truncate">{customer.email}</span>
                      </div>
                    )}
                    {customer.address && (
                      <div className="flex items-center gap-2 text-gray-600">
                        <MapPin className="w-4 h-4" />
                        <span className="truncate">{customer.address}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">Balance:</span>
                      <span className={`font-semibold ${
                        customer.currentBalance > 0 
                          ? 'text-red-600' 
                          : customer.currentBalance < 0 
                          ? 'text-green-600' 
                          : 'text-gray-600'
                      }`}>
                        {customer.currentBalance > 0 
                          ? `Owes: ${formatCurrency(customer.currentBalance)}`
                          : customer.currentBalance < 0
                          ? `Credit: ${formatCurrency(Math.abs(customer.currentBalance))}`
                          : formatCurrency(0)}
                      </span>
                    </div>
                    {customer.creditLimit && (
                      <div className="flex justify-between items-center mt-1">
                        <span className="text-xs text-gray-500">Credit Limit:</span>
                        <span className="text-xs font-medium text-gray-700">
                          {formatCurrency(customer.creditLimit)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Summary */}
          {filteredCustomers.length > 0 && (
            <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <div className="flex justify-between items-center text-sm">
                <span className="text-gray-600">
                  Showing {filteredCustomers.length} of {customers.length} customers
                </span>
                <div className="flex gap-4">
                  <span className="text-gray-600">
                    Total Owed: <span className="font-medium text-red-600">
                      {formatCurrency(
                        filteredCustomers
                          .filter(c => c.currentBalance > 0)
                          .reduce((sum, c) => sum + c.currentBalance, 0)
                      )}
                    </span>
                  </span>
                  <span className="text-gray-600">
                    Total Credit: <span className="font-medium text-green-600">
                      {formatCurrency(
                        Math.abs(
                          filteredCustomers
                            .filter(c => c.currentBalance < 0)
                            .reduce((sum, c) => sum + c.currentBalance, 0)
                        )
                      )}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          )}
    </PageContainer>
  );
}

