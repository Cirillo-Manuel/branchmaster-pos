'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { useHeader } from '@/components/layout/HeaderContext';
import { getProductsForBulkUpdate, bulkUpdateProducts, BulkUpdateItem } from '@/lib/services/bulk-inventory-update';
import { Search, Save, X, CheckCircle, AlertCircle, RefreshCw, Download, Upload, ChevronDown, ChevronUp } from 'lucide-react';
import Button from '@/components/ui/button';
import PageContainer from '@/components/layout/PageContainer';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { formatCurrency } from '@/lib/utils/format';
import { TaxType, PricingType } from '@/types';
import { getCompanyCategories } from '@/lib/services/categories';
import { Category } from '@/types';

export default function BulkUpdatePage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [items, setItems] = useState<BulkUpdateItem[]>([]);
  const [filteredItems, setFilteredItems] = useState<BulkUpdateItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [hasChanges, setHasChanges] = useState(false);
  const [updateReason, setUpdateReason] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const debouncedSearch = useDebounce(searchQuery, 300);
  const tableRef = useRef<HTMLDivElement>(null);

  // Set header
  useEffect(() => {
    setTitle('Bulk Inventory Update');
    return () => {
      setTitle(null);
    };
  }, [setTitle]);

  // Load categories
  useEffect(() => {
    const loadCategories = async () => {
      if (!companyId) return;
      try {
        const data = await getCompanyCategories(companyId);
        setCategories(data);
      } catch (error) {
        console.error('Error loading categories:', error);
      }
    };
    loadCategories();
  }, [companyId]);

  // Load products
  useEffect(() => {
    const loadItems = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getProductsForBulkUpdate(companyId);
        setItems(data);
        setFilteredItems(data);
      } catch (error: any) {
        console.error('Error loading products:', error);
        setErrorMessage(error.message || 'Failed to load products');
        setShowError(true);
      } finally {
        setIsLoading(false);
      }
    };

    loadItems();
  }, [companyId]);

  // Filter items based on search
  useEffect(() => {
    if (!debouncedSearch) {
      setFilteredItems(items);
      return;
    }

    const query = debouncedSearch.toLowerCase();
    setFilteredItems(
      items.filter(
        (item) =>
          item.productName.toLowerCase().includes(query) ||
          item.sku.toLowerCase().includes(query)
      )
    );
  }, [debouncedSearch, items]);

  // Check for changes
  useEffect(() => {
    const hasAnyChanges = items.some((item) => {
      const hasProductChanges = 
        (item.newName !== undefined && item.newName !== item.productName) ||
        (item.newSku !== undefined && item.newSku !== item.sku) ||
        (item.newBarcode !== undefined && item.newBarcode !== item.barcode) ||
        (item.newDescription !== undefined && item.newDescription !== item.description) ||
        (item.newCategory !== undefined && item.newCategory !== item.category) ||
        (item.newBrand !== undefined && item.newBrand !== item.brand) ||
        (item.newUnit !== undefined && item.newUnit !== item.unit) ||
        (item.newTaxType !== undefined && item.newTaxType !== item.taxType) ||
        (item.newPricingType !== undefined && item.newPricingType !== item.pricingType) ||
        (item.newCostPrice !== undefined && item.newCostPrice !== item.costPrice) ||
        (item.newSellingPrice !== undefined && item.newSellingPrice !== item.sellingPrice) ||
        (item.newWholesalePrice !== undefined && item.newWholesalePrice !== item.wholesalePrice) ||
        (item.newMinSellingPrice !== undefined && item.newMinSellingPrice !== item.minSellingPrice) ||
        (item.newIsActive !== undefined && item.newIsActive !== item.isActive);
      
      return hasProductChanges;
    });
    setHasChanges(hasAnyChanges);
  }, [items]);

  // Handle field changes
  const handleFieldChange = (productId: string, field: string, value: any) => {
    setItems((prevItems) =>
      prevItems.map((item) => {
        if (item.productId === productId) {
          const updates: any = {};
          
          if (field === 'name') {
            updates.newName = value;
          } else if (field === 'sku') {
            updates.newSku = value;
          } else if (field === 'barcode') {
            updates.newBarcode = value || undefined;
          } else if (field === 'description') {
            updates.newDescription = value || undefined;
          } else if (field === 'category') {
            updates.newCategory = value;
          } else if (field === 'brand') {
            updates.newBrand = value || undefined;
          } else if (field === 'unit') {
            updates.newUnit = value;
          } else if (field === 'taxType') {
            updates.newTaxType = value as TaxType;
          } else if (field === 'pricingType') {
            updates.newPricingType = value as PricingType;
          } else if (field === 'costPrice') {
            updates.newCostPrice = parseFloat(value) || 0;
          } else if (field === 'sellingPrice') {
            updates.newSellingPrice = parseFloat(value) || 0;
          } else if (field === 'wholesalePrice') {
            updates.newWholesalePrice = value ? parseFloat(value) : undefined;
          } else if (field === 'minSellingPrice') {
            updates.newMinSellingPrice = value ? parseFloat(value) : undefined;
          } else if (field === 'isActive') {
            updates.newIsActive = value;
          }
          
          return { ...item, ...updates };
        }
        return item;
      })
    );
  };

  // Toggle row expansion
  const toggleRowExpansion = (productId: string) => {
    setExpandedRows((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(productId)) {
        newSet.delete(productId);
      } else {
        newSet.add(productId);
      }
      return newSet;
    });
  };

  // Handle save
  const handleSave = async () => {
    if (!companyId || !userProfile?.id) {
      setErrorMessage('Missing required information');
      setShowError(true);
      return;
    }

    const itemsToUpdate = items.filter((item) => {
      const hasProductChanges = 
        (item.newName !== undefined && item.newName !== item.productName) ||
        (item.newSku !== undefined && item.newSku !== item.sku) ||
        (item.newBarcode !== undefined && item.newBarcode !== item.barcode) ||
        (item.newDescription !== undefined && item.newDescription !== item.description) ||
        (item.newCategory !== undefined && item.newCategory !== item.category) ||
        (item.newBrand !== undefined && item.newBrand !== item.brand) ||
        (item.newUnit !== undefined && item.newUnit !== item.unit) ||
        (item.newTaxType !== undefined && item.newTaxType !== item.taxType) ||
        (item.newPricingType !== undefined && item.newPricingType !== item.pricingType) ||
        (item.newCostPrice !== undefined && item.newCostPrice !== item.costPrice) ||
        (item.newSellingPrice !== undefined && item.newSellingPrice !== item.sellingPrice) ||
        (item.newWholesalePrice !== undefined && item.newWholesalePrice !== item.wholesalePrice) ||
        (item.newMinSellingPrice !== undefined && item.newMinSellingPrice !== item.minSellingPrice) ||
        (item.newIsActive !== undefined && item.newIsActive !== item.isActive);
      
      return hasProductChanges;
    });
    
    if (itemsToUpdate.length === 0) {
      setErrorMessage('No changes to save');
      setShowError(true);
      return;
    }

    setIsSaving(true);
    setShowError(false);
    setShowSuccess(false);

    try {
      const result = await bulkUpdateProducts(
        companyId,
        itemsToUpdate,
        updateReason || 'Bulk product update',
        userProfile.id
      );

      if (result.success) {
        setShowSuccess(true);
        // Reload items to show updated values
        const updatedData = await getProductsForBulkUpdate(companyId, searchQuery);
        setItems(updatedData);
        setFilteredItems(updatedData);
        setUpdateReason('');
        setExpandedRows(new Set());
        
        // Reset success message after 5 seconds
        setTimeout(() => setShowSuccess(false), 5000);
      } else {
        setErrorMessage(
          `Failed to update ${result.failed} item(s). ${result.errors.map(e => `${e.productName}: ${e.error}`).join('; ')}`
        );
        setShowError(true);
      }
    } catch (error: any) {
      console.error('Error saving bulk update:', error);
      setErrorMessage(error.message || 'Failed to save changes');
      setShowError(true);
    } finally {
      setIsSaving(false);
    }
  };

  // Handle reset changes
  const handleReset = () => {
    setItems((prevItems) =>
      prevItems.map((item) => ({
        ...item,
        newName: undefined,
        newSku: undefined,
        newBarcode: undefined,
        newDescription: undefined,
        newCategory: undefined,
        newBrand: undefined,
        newUnit: undefined,
        newTaxType: undefined,
        newPricingType: undefined,
        newCostPrice: undefined,
        newSellingPrice: undefined,
        newWholesalePrice: undefined,
        newMinSellingPrice: undefined,
        newIsActive: undefined,
      }))
    );
    setUpdateReason('');
    setExpandedRows(new Set());
  };

  if (!companyId) {
    return (
      <PageContainer maxWidth="xl" padding="md">
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
          <div className="flex items-start">
            <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5 mr-3" />
            <div>
              <h3 className="text-sm font-medium text-yellow-800">Company Required</h3>
              <p className="mt-1 text-sm text-yellow-700">
                Please ensure you are logged in to a company account.
              </p>
            </div>
          </div>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="full" padding="md">
      <div className="space-y-4">
        {/* Success/Error Messages */}
        {showSuccess && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-center justify-between">
            <div className="flex items-center">
              <CheckCircle className="w-5 h-5 text-green-600 mr-3" />
              <p className="text-sm font-medium text-green-800">
                Successfully updated products and inventory!
              </p>
            </div>
            <button
              onClick={() => setShowSuccess(false)}
              className="text-green-600 hover:text-green-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {showError && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-red-600 mr-3" />
              <p className="text-sm font-medium text-red-800">{errorMessage}</p>
            </div>
            <button
              onClick={() => setShowError(false)}
              className="text-red-600 hover:text-red-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Header Actions */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div className="flex-1 w-full sm:w-auto">
              <div className="relative">
                <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by product name or SKU..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              {hasChanges && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleReset}
                  disabled={isSaving}
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Reset Changes
                </Button>
              )}
              <div className="text-sm text-gray-600">
                {filteredItems.length} item{filteredItems.length !== 1 ? 's' : ''}
              </div>
            </div>
          </div>

          {/* Update Reason */}
          {hasChanges && (
            <div className="mt-4 pt-4 border-t border-gray-200">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Reason for Update (Optional)
              </label>
              <input
                type="text"
                value={updateReason}
                onChange={(e) => setUpdateReason(e.target.value)}
                placeholder="e.g., Stocktake adjustment, Received goods..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          )}
        </div>


        {/* Excel-like Table */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              No items found. {searchQuery && 'Try adjusting your search.'}
            </div>
          ) : (
            <div className="overflow-x-auto mobile-table-container" ref={tableRef}>
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50 sticky top-0 z-10">
                  <tr>
                    <th className="px-2 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider sticky left-0 bg-gray-50 z-20 w-8">
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider sticky left-8 bg-gray-50 z-20 min-w-[200px]">
                      Product Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[120px]">
                      SKU
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[120px]">
                      Category
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[100px]">
                      Tax Class
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[100px]">
                      Unit
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[100px]">
                      Cost Price
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[100px]">
                      Retail Price
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[100px]">
                      Wholesale Price
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredItems.map((item) => {
                    const hasChanges = 
                      (item.newName !== undefined && item.newName !== item.productName) ||
                      (item.newSku !== undefined && item.newSku !== item.sku) ||
                      (item.newCategory !== undefined && item.newCategory !== item.category) ||
                      (item.newTaxType !== undefined && item.newTaxType !== item.taxType) ||
                      (item.newUnit !== undefined && item.newUnit !== item.unit) ||
                      (item.newCostPrice !== undefined && item.newCostPrice !== item.costPrice) ||
                      (item.newSellingPrice !== undefined && item.newSellingPrice !== item.sellingPrice) ||
                      (item.newWholesalePrice !== undefined && item.newWholesalePrice !== item.wholesalePrice);
                    
                    return (
                      <>
                        <tr
                          key={item.productId}
                          className={`hover:bg-gray-50 transition-colors ${
                            hasChanges ? 'bg-yellow-50' : ''
                          }`}
                        >
                        <td className="px-2 py-3 sticky left-0 bg-white z-10">
                          <button
                            onClick={() => toggleRowExpansion(item.productId)}
                            className="p-1 hover:bg-gray-200 rounded"
                          >
                            {expandedRows.has(item.productId) ? (
                              <ChevronUp className="w-4 h-4 text-gray-500" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-gray-500" />
                            )}
                          </button>
                        </td>
                        <td data-label="Product Name" className="px-4 py-3 whitespace-nowrap sticky left-8 bg-white z-10">
                          <input
                            type="text"
                            value={item.newName !== undefined ? item.newName : item.productName}
                            onChange={(e) => handleFieldChange(item.productId, 'name', e.target.value)}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                            placeholder="Product Name"
                          />
                        </td>
                        <td data-label="SKU" className="px-4 py-3 whitespace-nowrap">
                          <input
                            type="text"
                            value={item.newSku !== undefined ? item.newSku : item.sku}
                            onChange={(e) => handleFieldChange(item.productId, 'sku', e.target.value)}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                            placeholder="SKU"
                          />
                        </td>
                        <td data-label="Category" className="px-4 py-3 whitespace-nowrap">
                          <select
                            value={item.newCategory !== undefined ? item.newCategory : item.category}
                            onChange={(e) => handleFieldChange(item.productId, 'category', e.target.value)}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                          >
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.name}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td data-label="Tax Class" className="px-4 py-3 whitespace-nowrap">
                          <select
                            value={item.newTaxType !== undefined ? item.newTaxType : item.taxType}
                            onChange={(e) => handleFieldChange(item.productId, 'taxType', e.target.value)}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                          >
                            <option value={TaxType.VAT_16}>VAT 16%</option>
                            <option value={TaxType.ZERO_RATED}>Zero Rated</option>
                            <option value={TaxType.EXEMPT}>Exempt</option>
                          </select>
                        </td>
                        <td data-label="Unit" className="px-4 py-3 whitespace-nowrap">
                          <input
                            type="text"
                            value={item.newUnit !== undefined ? item.newUnit : item.unit}
                            onChange={(e) => handleFieldChange(item.productId, 'unit', e.target.value)}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                            placeholder="Unit"
                          />
                        </td>
                        <td data-label="Cost Price" className="px-4 py-3 whitespace-nowrap text-right">
                          <input
                            type="number"
                            inputMode="numeric"
                            value={item.newCostPrice !== undefined ? item.newCostPrice : item.costPrice}
                            onChange={(e) => handleFieldChange(item.productId, 'costPrice', e.target.value)}
                            className="w-full px-2 py-1 text-sm text-right border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                            placeholder="0"
                            min="0"
                            step="0.01"
                          />
                        </td>
                        <td data-label="Retail Price" className="px-4 py-3 whitespace-nowrap text-right">
                          <input
                            type="number"
                            inputMode="numeric"
                            value={item.newSellingPrice !== undefined ? item.newSellingPrice : item.sellingPrice}
                            onChange={(e) => handleFieldChange(item.productId, 'sellingPrice', e.target.value)}
                            className="w-full px-2 py-1 text-sm text-right border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                            placeholder="0"
                            min="0"
                            step="0.01"
                          />
                        </td>
                        <td data-label="Wholesale Price" className="px-4 py-3 whitespace-nowrap text-right">
                          <input
                            type="number"
                            inputMode="numeric"
                            value={item.newWholesalePrice !== undefined ? (item.newWholesalePrice || '') : (item.wholesalePrice || '')}
                            onChange={(e) => handleFieldChange(item.productId, 'wholesalePrice', e.target.value)}
                            className="w-full px-2 py-1 text-sm text-right border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                            placeholder="0"
                            min="0"
                            step="0.01"
                          />
                        </td>
                        </tr>
                        {expandedRows.has(item.productId) && (
                          <tr key={`${item.productId}-expanded`} className="bg-gray-50">
                            <td colSpan={9} className="px-4 py-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Brand</label>
                                <input
                                  type="text"
                                  value={item.newBrand !== undefined ? (item.newBrand || '') : (item.brand || '')}
                                  onChange={(e) => handleFieldChange(item.productId, 'brand', e.target.value)}
                                  className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                                  placeholder="Brand"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Barcode</label>
                                <input
                                  type="text"
                                  value={item.newBarcode !== undefined ? (item.newBarcode || '') : (item.barcode || '')}
                                  onChange={(e) => handleFieldChange(item.productId, 'barcode', e.target.value)}
                                  className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                                  placeholder="Barcode"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Min Selling Price</label>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  value={item.newMinSellingPrice !== undefined ? (item.newMinSellingPrice || '') : (item.minSellingPrice || '')}
                                  onChange={(e) => handleFieldChange(item.productId, 'minSellingPrice', e.target.value)}
                                  className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                                  placeholder="0"
                                  min="0"
                                  step="0.01"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Pricing Type</label>
                                <select
                                  value={item.newPricingType !== undefined ? item.newPricingType : item.pricingType}
                                  onChange={(e) => handleFieldChange(item.productId, 'pricingType', e.target.value)}
                                  className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                                >
                                  <option value={PricingType.TAX_INCLUSIVE}>Tax Inclusive</option>
                                  <option value={PricingType.TAX_EXCLUSIVE}>Tax Exclusive</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Active Status</label>
                                <select
                                  value={item.newIsActive !== undefined ? (item.newIsActive ? 'true' : 'false') : (item.isActive ? 'true' : 'false')}
                                  onChange={(e) => handleFieldChange(item.productId, 'isActive', e.target.value === 'true')}
                                  className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                                >
                                  <option value="true">Active</option>
                                  <option value="false">Inactive</option>
                                </select>
                              </div>
                              <div className="md:col-span-2 lg:col-span-3">
                                <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
                                <textarea
                                  value={item.newDescription !== undefined ? (item.newDescription || '') : (item.description || '')}
                                  onChange={(e) => handleFieldChange(item.productId, 'description', e.target.value)}
                                  className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                                  placeholder="Description"
                                  rows={2}
                                />
                              </div>
                            </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                </tbody>
                {filteredItems.length > 0 && (
                  <tfoot className="bg-gray-50 font-semibold">
                    <tr>
                      <td className="px-2 py-3 sticky left-0 bg-gray-50 z-20"></td>
                      <td className="px-4 py-3 text-left text-sm text-gray-700 sticky left-8 bg-gray-50 z-20">
                        Total
                      </td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>

        {/* Instructions */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-start">
            <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5 mr-3 flex-shrink-0" />
            <div className="text-sm text-blue-800">
              <p className="font-medium mb-1">How to use Bulk Update:</p>
              <ul className="list-disc list-inside space-y-1 text-blue-700">
                <li>Edit product fields directly in the table (Name, SKU, Category, Tax Class, Unit, Prices)</li>
                <li>Changes are highlighted in yellow</li>
                <li>Click the expand icon to view/edit additional fields (Brand, Barcode, Description, etc.)</li>
                <li>All changes are applied at the company level across all branches</li>
                <li>Click "Save Changes" to apply all updates at once</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Fixed Bottom Right Action Buttons */}
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3">
          <Button
            variant="outline"
            size="md"
            onClick={() => router.push('/dashboard/inventory/items')}
            className="shadow-lg"
          >
            <X className="w-4 h-4 mr-2" />
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={handleSave}
            disabled={!hasChanges || isSaving || !companyId}
            className="shadow-lg"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Save Changes
              </>
            )}
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}

