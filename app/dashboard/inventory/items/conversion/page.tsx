'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { getCompanyProducts } from '@/lib/services/products';
import { getProduct, updateProduct } from '@/lib/services/products';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { ArrowLeft, Plus, Trash2, Save, Package, AlertCircle, CheckCircle } from 'lucide-react';
import Button from '@/components/ui/button';
import { Product, ProductUnit } from '@/types';
import { isBarcodeUnique } from '@/lib/utils/product-conversion';

export default function ProductConversionPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  // Form state for selling units
  const [sellingUnits, setSellingUnits] = useState<ProductUnit[]>([]);
  const [stockUnitBarcode, setStockUnitBarcode] = useState('');

  // Load products
  useEffect(() => {
    const loadProducts = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await getCompanyProducts(companyId, false, 1000);
        setProducts(data);
      } catch (error) {
        console.error('Error loading products:', error);
        setError('Failed to load products');
      } finally {
        setIsLoading(false);
      }
    };

    loadProducts();
  }, [companyId]);

  // Load product details when selected
  useEffect(() => {
    const loadProductDetails = async () => {
      if (!selectedProduct) {
        setSellingUnits([]);
        setStockUnitBarcode('');
        return;
      }

      try {
        const fullProduct = await getProduct(selectedProduct.id);
        if (fullProduct) {
          setSellingUnits(fullProduct.sellingUnits || []);
          setStockUnitBarcode(fullProduct.stockUnitBarcode || '');
        }
      } catch (error) {
        console.error('Error loading product details:', error);
        setError('Failed to load product details');
      }
    };

    loadProductDetails();
  }, [selectedProduct]);

  // Set header
  useEffect(() => {
    setTitle('Product Conversion Setup');
    setActions(
      <Button
        variant="outline"
        size="sm"
        onClick={() => router.push('/dashboard/inventory/items')}
      >
        <ArrowLeft className="w-4 h-4 mr-2" />
        Back
      </Button>
    );

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, router]);

  const handleAddSellingUnit = () => {
    const newUnit: ProductUnit = {
      unit: '',
      conversionFactor: 1,
      sellingPrice: 0,
      isDefault: sellingUnits.length === 0,
    };
    setSellingUnits([...sellingUnits, newUnit]);
  };

  const handleRemoveSellingUnit = (index: number) => {
    const updated = sellingUnits.filter((_, i) => i !== index);
    // Ensure at least one default unit
    if (updated.length > 0 && !updated.some(u => u.isDefault)) {
      updated[0].isDefault = true;
    }
    setSellingUnits(updated);
  };

  const handleUpdateSellingUnit = (index: number, field: keyof ProductUnit, value: any) => {
    const updated = [...sellingUnits];
    updated[index] = { ...updated[index], [field]: value };
    
    // If setting as default, unset others
    if (field === 'isDefault' && value === true) {
      updated.forEach((unit, i) => {
        if (i !== index) unit.isDefault = false;
      });
    }
    
    setSellingUnits(updated);
  };

  const handleSave = async () => {
    if (!selectedProduct) {
      setError('Please select a product');
      return;
    }

    // Validation
    if (sellingUnits.length === 0) {
      setError('Please add at least one selling unit');
      return;
    }

    for (const unit of sellingUnits) {
      if (!unit.unit.trim()) {
        setError('All selling units must have a unit name');
        return;
      }
      if (unit.conversionFactor <= 0) {
        setError('Conversion factor must be greater than 0');
        return;
      }
      if (unit.sellingPrice <= 0) {
        setError('Selling price must be greater than 0');
        return;
      }
      
      // Check barcode uniqueness
      if (unit.barcode && !isBarcodeUnique(selectedProduct, unit.barcode, unit.unit)) {
        setError(`Barcode ${unit.barcode} is already used for another unit`);
        return;
      }
    }

    // Check stock unit barcode uniqueness
    if (stockUnitBarcode && !isBarcodeUnique(selectedProduct, stockUnitBarcode)) {
      setError(`Stock unit barcode ${stockUnitBarcode} is already used`);
      return;
    }

    setIsSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const updatedProduct: Partial<Product> = {
        sellingUnits: sellingUnits.map(u => ({
          ...u,
          unit: u.unit.trim(),
        })),
        stockUnitBarcode: stockUnitBarcode.trim() || undefined,
      };

      await updateProduct(selectedProduct.id, updatedProduct);
      setSuccess('Product conversion settings saved successfully!');
      
      // Reload product
      const reloaded = await getProduct(selectedProduct.id);
      if (reloaded) {
        setSelectedProduct(reloaded);
      }
    } catch (error: any) {
      console.error('Error saving conversion settings:', error);
      setError(error.message || 'Failed to save conversion settings');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageContainer maxWidth="2xl" padding="md">
      <div className="space-y-6">
        {/* Error/Success Messages */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
              <p className="text-red-800">{error}</p>
            </div>
          </div>
        )}

        {success && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
              <p className="text-green-800">{success}</p>
            </div>
          </div>
        )}

        {/* Product Selection */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Package className="w-5 h-5" />
            Select Product
          </h2>
          
          {isLoading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : (
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => {
                const product = products.find(p => p.id === e.target.value);
                setSelectedProduct(product || null);
                setError(null);
                setSuccess(null);
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">-- Select a product --</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} ({product.sku}) - Stock Unit: {product.unit}
                </option>
              ))}
            </select>
          )}

          {selectedProduct && (
            <div className="mt-4 p-4 bg-gray-50 rounded-lg">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium text-gray-700">Product Name:</span>
                  <span className="ml-2 text-gray-900">{selectedProduct.name}</span>
                </div>
                <div>
                  <span className="font-medium text-gray-700">SKU:</span>
                  <span className="ml-2 text-gray-900">{selectedProduct.sku}</span>
                </div>
                <div>
                  <span className="font-medium text-gray-700">Stock Unit:</span>
                  <span className="ml-2 text-gray-900">{selectedProduct.unit}</span>
                </div>
                <div>
                  <span className="font-medium text-gray-700">Cost Price:</span>
                  <span className="ml-2 text-gray-900">{formatCurrency(selectedProduct.costPrice)} per {selectedProduct.unit}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Conversion Setup */}
        {selectedProduct && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-semibold text-gray-900">
                Conversion Settings
              </h2>
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddSellingUnit}
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Selling Unit
              </Button>
            </div>

            {/* Stock Unit Barcode */}
            <div className="mb-6 pb-6 border-b border-gray-200">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Stock Unit Barcode (Optional)
              </label>
              <input
                type="text"
                value={stockUnitBarcode}
                onChange={(e) => setStockUnitBarcode(e.target.value)}
                placeholder="Barcode for full stock unit (e.g., full bag)"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Barcode to scan when selling the complete stock unit (e.g., full 50kg bag)
              </p>
            </div>

            {/* Selling Units */}
            {sellingUnits.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p>No selling units configured. Click "Add Selling Unit" to get started.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {sellingUnits.map((unit, index) => (
                  <div key={index} className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={unit.isDefault || false}
                          onChange={(e) => handleUpdateSellingUnit(index, 'isDefault', e.target.checked)}
                          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                        />
                        <label className="text-sm font-medium text-gray-700">
                          Default Selling Unit
                        </label>
                      </div>
                      {sellingUnits.length > 1 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRemoveSellingUnit(index)}
                          className="text-red-600 border-red-300 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Unit Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={unit.unit}
                          onChange={(e) => handleUpdateSellingUnit(index, 'unit', e.target.value)}
                          placeholder="e.g., kg, packet, piece"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Conversion Factor <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={unit.conversionFactor}
                          onChange={(e) => handleUpdateSellingUnit(index, 'conversionFactor', parseFloat(e.target.value) || 0)}
                          placeholder="e.g., 50 (for 1 bag = 50 kg)"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          required
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          1 {selectedProduct.unit} = {unit.conversionFactor || '?'} {unit.unit || 'unit'}
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Selling Price <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={unit.sellingPrice}
                          onChange={(e) => handleUpdateSellingUnit(index, 'sellingPrice', parseFloat(e.target.value) || 0)}
                          placeholder="0.00"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          required
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Price per {unit.unit || 'unit'}
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Barcode (Optional)
                        </label>
                        <input
                          type="text"
                          value={unit.barcode || ''}
                          onChange={(e) => handleUpdateSellingUnit(index, 'barcode', e.target.value || undefined)}
                          placeholder="Unique barcode for this unit"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Wholesale Price (Optional)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={unit.wholesalePrice || ''}
                          onChange={(e) => handleUpdateSellingUnit(index, 'wholesalePrice', e.target.value ? parseFloat(e.target.value) : undefined)}
                          placeholder="0.00"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Minimum Selling Price (Optional)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={unit.minSellingPrice || ''}
                          onChange={(e) => handleUpdateSellingUnit(index, 'minSellingPrice', e.target.value ? parseFloat(e.target.value) : undefined)}
                          placeholder="0.00"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                    </div>

                    {/* Cost per unit calculation */}
                    {unit.conversionFactor > 0 && (
                      <div className="mt-3 p-3 bg-blue-50 rounded-lg">
                        <p className="text-sm text-gray-700">
                          <span className="font-medium">Cost per {unit.unit}:</span>{' '}
                          {formatCurrency(selectedProduct.costPrice / unit.conversionFactor)}
                          {' '}
                          <span className="text-gray-500">
                            (from {formatCurrency(selectedProduct.costPrice)} per {selectedProduct.unit})
                          </span>
                        </p>
                        {unit.sellingPrice > 0 && (
                          <p className="text-sm text-gray-700 mt-1">
                            <span className="font-medium">Profit per {unit.unit}:</span>{' '}
                            {formatCurrency(unit.sellingPrice - (selectedProduct.costPrice / unit.conversionFactor))}
                            {' '}
                            <span className="text-gray-500">
                              (Margin: {(((unit.sellingPrice - (selectedProduct.costPrice / unit.conversionFactor)) / unit.sellingPrice) * 100).toFixed(1)}%)
                            </span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Save Button */}
            <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedProduct(null);
                  setSellingUnits([]);
                  setStockUnitBarcode('');
                  setError(null);
                  setSuccess(null);
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={isSaving || sellingUnits.length === 0}
              >
                <Save className="w-4 h-4 mr-2" />
                {isSaving ? 'Saving...' : 'Save Conversion Settings'}
              </Button>
            </div>
          </div>
        )}

        {/* Info Box */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="font-medium text-blue-900 mb-2">About Product Conversion</h4>
          <ul className="text-sm text-blue-800 space-y-1">
            <li>• Stock Unit: The unit you purchase in bulk (e.g., bag, carton, box)</li>
            <li>• Selling Units: The units you sell to customers (e.g., kg, packet, piece)</li>
            <li>• Conversion Factor: How many selling units equal 1 stock unit (e.g., 1 bag = 50 kg)</li>
            <li>• The system will automatically convert quantities during sales and inventory updates</li>
            <li>• You can assign unique barcodes to each unit for easy scanning at checkout</li>
            <li>• Set a default selling unit to use when no unit is specified</li>
          </ul>
        </div>
      </div>
    </PageContainer>
  );
}

