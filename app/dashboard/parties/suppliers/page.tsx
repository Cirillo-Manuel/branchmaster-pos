'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getSuppliers } from '@/lib/services/suppliers';
import { useHeader } from '@/components/layout/HeaderContext';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { Search, Store, Plus, Phone, Mail, MapPin, User, Upload } from 'lucide-react';
import Button from '@/components/ui/button';
import { Supplier } from '@/types';

export default function SuppliersPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const loadSuppliers = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getSuppliers(companyId, 200);
        setSuppliers(data);
      } catch (error) {
        console.error('Error loading suppliers:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadSuppliers();
  }, [companyId]);

  // Set header title and actions
  useEffect(() => {
    setTitle('Suppliers');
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
          onClick={() => router.push('/dashboard/parties/suppliers/new')}
        >
          <Plus className="w-4 h-4 mr-2" />
          New Supplier
        </Button>
      </>
    );

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, router]);

  // Filter suppliers based on search query
  const filteredSuppliers = suppliers.filter((supplier) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      supplier.name.toLowerCase().includes(query) ||
      supplier.phone.includes(query) ||
      supplier.email?.toLowerCase().includes(query) ||
      supplier.contactPerson?.toLowerCase().includes(query) ||
      supplier.address?.toLowerCase().includes(query)
    );
  });

  return (
    <div className="py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          {/* Search and Filters */}
          <div className="mb-4 sm:mb-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by name, phone, email, contact person, or address..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Suppliers Grid */}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : filteredSuppliers.length === 0 ? (
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
              <Store className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No suppliers found</h3>
              <p className="text-gray-500 mb-4">
                {searchQuery
                  ? 'Try adjusting your search criteria'
                  : 'No suppliers have been added yet'}
              </p>
              <Button onClick={() => router.push('/dashboard/parties/suppliers/new')}>
                <Plus className="w-4 h-4 mr-2" />
                Add First Supplier
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredSuppliers.map((supplier) => (
                <div
                  key={supplier.id}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 hover:shadow-md transition-shadow cursor-pointer"
                  onClick={() => {
                    // TODO: Navigate to supplier detail page
                    console.log('View supplier:', supplier.id);
                  }}
                >
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="font-semibold text-gray-900 text-lg">{supplier.name}</h3>
                    {supplier.isActive ? (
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
                    {supplier.contactPerson && (
                      <div className="flex items-center gap-2 text-gray-600">
                        <User className="w-4 h-4" />
                        <span>{supplier.contactPerson}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-gray-600">
                      <Phone className="w-4 h-4" />
                      <span>{supplier.phone}</span>
                    </div>
                    {supplier.email && (
                      <div className="flex items-center gap-2 text-gray-600">
                        <Mail className="w-4 h-4" />
                        <span className="truncate">{supplier.email}</span>
                      </div>
                    )}
                    {supplier.address && (
                      <div className="flex items-center gap-2 text-gray-600">
                        <MapPin className="w-4 h-4" />
                        <span className="truncate">{supplier.address}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-4 border-t border-gray-200">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">Balance:</span>
                      <span className={`font-semibold ${
                        supplier.currentBalance > 0 
                          ? 'text-red-600' 
                          : supplier.currentBalance < 0 
                          ? 'text-green-600' 
                          : 'text-gray-600'
                      }`}>
                        {supplier.currentBalance > 0 
                          ? `We owe: ${formatCurrency(supplier.currentBalance)}`
                          : supplier.currentBalance < 0
                          ? `They owe: ${formatCurrency(Math.abs(supplier.currentBalance))}`
                          : formatCurrency(0)}
                      </span>
                    </div>
                    {supplier.creditLimit && (
                      <div className="flex justify-between items-center mt-1">
                        <span className="text-xs text-gray-500">Credit Limit:</span>
                        <span className="text-xs font-medium text-gray-700">
                          {formatCurrency(supplier.creditLimit)}
                        </span>
                      </div>
                    )}
                    {supplier.paymentTerms && (
                      <div className="flex justify-between items-center mt-1">
                        <span className="text-xs text-gray-500">Payment Terms:</span>
                        <span className="text-xs font-medium text-gray-700">
                          {supplier.paymentTerms} days
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Summary */}
          {filteredSuppliers.length > 0 && (
            <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <div className="flex justify-between items-center text-sm">
                <span className="text-gray-600">
                  Showing {filteredSuppliers.length} of {suppliers.length} suppliers
                </span>
                <div className="flex gap-4">
                  <span className="text-gray-600">
                    We Owe: <span className="font-medium text-red-600">
                      {formatCurrency(
                        filteredSuppliers
                          .filter(s => s.currentBalance > 0)
                          .reduce((sum, s) => sum + s.currentBalance, 0)
                      )}
                    </span>
                  </span>
                  <span className="text-gray-600">
                    They Owe: <span className="font-medium text-green-600">
                      {formatCurrency(
                        Math.abs(
                          filteredSuppliers
                            .filter(s => s.currentBalance < 0)
                            .reduce((sum, s) => sum + s.currentBalance, 0)
                        )
                      )}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          )}
    </div>
  );
}

