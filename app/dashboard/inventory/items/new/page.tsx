'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { createProduct } from '@/lib/services/products';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getCompanyBranches } from '@/lib/services/branches';
import { getCompanyCategories } from '@/lib/services/categories';
import { Save, ArrowLeft, Package, Info, FilePlus } from 'lucide-react';
import Button from '@/components/ui/button';
import { TaxType, PricingType, Branch, Category } from '@/types';

export default function NewItemPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const { setTitle, setActions } = useHeader();
  const [isSaving, setIsSaving] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [openingStock, setOpeningStock] = useState<Record<string, string>>({});

  // Form states
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [unit, setUnit] = useState('pcs');
  const [taxType, setTaxType] = useState<TaxType>(TaxType.VAT_16);
  const [pricingType, setPricingType] = useState<PricingType>(PricingType.TAX_INCLUSIVE);
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [minSellingPrice, setMinSellingPrice] = useState('');
  const [trackBatch, setTrackBatch] = useState(false);
  const [trackSerial, setTrackSerial] = useState(false);
  const [reorderLevel, setReorderLevel] = useState('');
  const [reorderQuantity, setReorderQuantity] = useState('');

  // Load branches and categories on mount
  useEffect(() => {
    const loadData = async () => {
      if (!companyId) return;
      try {
        const [companyBranches, companyCategories] = await Promise.all([
          getCompanyBranches(companyId),
          getCompanyCategories(companyId),
        ]);
        setBranches(companyBranches);
        setCategories(companyCategories);
        // Initialize opening stock with empty values
        const initialStock: Record<string, string> = {};
        companyBranches.forEach(branch => {
          initialStock[branch.id] = '';
        });
        setOpeningStock(initialStock);
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };
    loadData();
  }, [companyId]);

  // Generate SKU if not provided
  const generateSKU = () => {
    if (!sku.trim()) {
      const timestamp = Date.now().toString().slice(-8);
      const namePrefix = name.substring(0, 3).toUpperCase().replace(/\s/g, '') || 'ITM';
      setSku(`${namePrefix}-${timestamp}`);
    }
  };

  const handleSaveItem = async () => {
    if (!companyId || !name.trim() || !sku.trim() || !category.trim()) {
      alert('Please fill in required fields (Name, SKU, and Category)');
      return;
    }

    if (!costPrice || !sellingPrice) {
      alert('Please provide Cost Price and Selling Price');
      return;
    }

    setIsSaving(true);
    try {
      const productData: Omit<import('@/types').Product, 'id' | 'createdAt' | 'updatedAt'> = {
        companyId,
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        barcode: barcode.trim() || undefined,
        description: description.trim() || undefined,
        category: category.trim(),
        brand: brand.trim() || undefined,
        unit: unit.trim(),
        taxType,
        pricingType,
        costPrice: parseFloat(costPrice),
        sellingPrice: parseFloat(sellingPrice),
        wholesalePrice: wholesalePrice ? parseFloat(wholesalePrice) : undefined,
        minSellingPrice: minSellingPrice ? parseFloat(minSellingPrice) : undefined,
        trackBatch,
        trackSerial,
        isActive: true,
      };

      // Prepare opening stock data (allow negative, zero, or positive values)
      const openingStockData: Array<{ branchId: string; quantity: number }> = [];
      branches.forEach(branch => {
        const stockValue = openingStock[branch.id]?.trim();
        if (stockValue && !isNaN(parseFloat(stockValue))) {
          // Allow negative, zero, or positive stock levels
          openingStockData.push({
            branchId: branch.id,
            quantity: parseFloat(stockValue)
          });
        }
      });

      const productId = await createProduct(productData, openingStockData);

      router.push('/dashboard/inventory/items');
    } catch (error) {
      console.error('Error creating product:', error);
      alert('Failed to create item. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndNew = async () => {
    if (!companyId || !name.trim() || !sku.trim() || !category.trim()) {
      alert('Please fill in required fields (Name, SKU, and Category)');
      return;
    }

    if (!costPrice || !sellingPrice) {
      alert('Please provide Cost Price and Selling Price');
      return;
    }

    setIsSaving(true);
    try {
      const productData: Omit<import('@/types').Product, 'id' | 'createdAt' | 'updatedAt'> = {
        companyId,
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        barcode: barcode.trim() || undefined,
        description: description.trim() || undefined,
        category: category.trim(),
        brand: brand.trim() || undefined,
        unit: unit.trim(),
        taxType,
        pricingType,
        costPrice: parseFloat(costPrice),
        sellingPrice: parseFloat(sellingPrice),
        wholesalePrice: wholesalePrice ? parseFloat(wholesalePrice) : undefined,
        minSellingPrice: minSellingPrice ? parseFloat(minSellingPrice) : undefined,
        trackBatch,
        trackSerial,
        isActive: true,
      };

      // Prepare opening stock data (allow negative, zero, or positive values)
      const openingStockData: Array<{ branchId: string; quantity: number }> = [];
      branches.forEach(branch => {
        const stockValue = openingStock[branch.id]?.trim();
        if (stockValue && !isNaN(parseFloat(stockValue))) {
          // Allow negative, zero, or positive stock levels
          openingStockData.push({
            branchId: branch.id,
            quantity: parseFloat(stockValue)
          });
        }
      });

      await createProduct(productData, openingStockData);

      // Reset form to initial state
      setName('');
      setSku('');
      setBarcode('');
      setDescription('');
      setCategory('');
      setBrand('');
      setUnit('pcs');
      setTaxType(TaxType.VAT_16);
      setPricingType(PricingType.TAX_INCLUSIVE);
      setCostPrice('');
      setSellingPrice('');
      setWholesalePrice('');
      setMinSellingPrice('');
      setTrackBatch(false);
      setTrackSerial(false);
      setReorderLevel('');
      setReorderQuantity('');
      
      // Reset opening stock
      const initialStock: Record<string, string> = {};
      branches.forEach(branch => {
        initialStock[branch.id] = '';
      });
      setOpeningStock(initialStock);
    } catch (error) {
      console.error('Error creating product:', error);
      alert('Failed to create item. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Set header title and actions
  useEffect(() => {
    setTitle('New Item');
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

  return (
    <PageContainer maxWidth="2xl" padding="sm">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2 mb-4">
          <Package className="w-5 h-5" />
          Item Information
        </h2>

        {/* Main Form Grid - 3 columns */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Column 1: Basic Information */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-700 border-b border-gray-200 pb-1">Basic Information</h3>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Item Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!sku.trim()) {
                    generateSKU();
                  }
                }}
                onBlur={generateSKU}
                placeholder="Enter item name"
                required
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                SKU <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="Auto-generated"
                required
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Barcode
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Optional"
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Select a category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Brand
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Optional"
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Unit
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="pcs">Pieces (pcs)</option>
                <option value="kg">Kilograms (kg)</option>
                <option value="g">Grams (g)</option>
                <option value="liters">Liters (L)</option>
                <option value="ml">Milliliters (ml)</option>
                <option value="m">Meters (m)</option>
                <option value="cm">Centimeters (cm)</option>
                <option value="box">Box</option>
                <option value="pack">Pack</option>
                <option value="carton">Carton</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Optional"
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Column 2: Pricing & Tax */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-700 border-b border-gray-200 pb-1">Pricing & Tax</h3>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Tax Type
              </label>
              <select
                value={taxType}
                onChange={(e) => setTaxType(e.target.value as TaxType)}
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value={TaxType.VAT_16}>VAT 16%</option>
                <option value={TaxType.ZERO_RATED}>Zero Rated</option>
                <option value={TaxType.EXEMPT}>Exempt</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Pricing Type
              </label>
              <select
                value={pricingType}
                onChange={(e) => setPricingType(e.target.value as PricingType)}
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value={PricingType.TAX_INCLUSIVE}>Tax Inclusive</option>
                <option value={PricingType.TAX_EXCLUSIVE}>Tax Exclusive</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Cost Price <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="0.01"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0.00"
                required
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Selling Price <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="0.01"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="0.00"
                required
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Wholesale Price
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="0.01"
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(e.target.value)}
                placeholder="Optional"
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Min Selling Price
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="0.01"
                value={minSellingPrice}
                onChange={(e) => setMinSellingPrice(e.target.value)}
                placeholder="Optional"
                className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Tracking</label>
              <div className="space-y-2">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={trackBatch}
                    onChange={(e) => setTrackBatch(e.target.checked)}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <span className="ml-2 text-xs text-gray-700">Track Batch</span>
                </label>
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={trackSerial}
                    onChange={(e) => setTrackSerial(e.target.checked)}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <span className="ml-2 text-xs text-gray-700">Track Serial</span>
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Reorder Settings</label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <input
                    type="number"
                inputMode="numeric"
                    min="0"
                    step="1"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    placeholder="Level"
                    className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-0.5">Reorder Level</p>
                </div>
                <div>
                  <input
                    type="number"
                inputMode="numeric"
                    min="0"
                    step="1"
                    value={reorderQuantity}
                    onChange={(e) => setReorderQuantity(e.target.value)}
                    placeholder="Qty"
                    className="w-full px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <p className="text-xs text-gray-500 mt-0.5">Reorder Qty</p>
                </div>
              </div>
            </div>
          </div>

          {/* Column 3: Opening Stock */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-700 border-b border-gray-200 pb-1">Opening Stock</h3>
            {branches.length > 0 ? (
              <div className="space-y-2 max-h-[calc(100vh-250px)] overflow-y-auto">
                {branches.map((branch) => (
                  <div key={branch.id}>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      {branch.name} {branch.code && `(${branch.code})`}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                inputMode="numeric"
                        step="0.01"
                        value={openingStock[branch.id] || ''}
                        onChange={(e) => setOpeningStock(prev => ({
                          ...prev,
                          [branch.id]: e.target.value
                        }))}
                        placeholder="0"
                        className="flex-1 px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                      <span className="text-xs text-gray-500 flex items-center px-2">
                        {unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500">No branches available</p>
            )}
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end gap-3 pt-3 mt-4 border-t border-gray-200">
          <Button
            variant="outline"
            onClick={() => router.push('/dashboard/inventory/items')}
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            onClick={handleSaveAndNew}
            disabled={isSaving || !name.trim() || !sku.trim() || !category.trim() || !costPrice || !sellingPrice}
          >
            <FilePlus className="w-4 h-4 mr-2" />
            {isSaving ? 'Saving...' : 'Save and New'}
          </Button>
          <Button
            onClick={handleSaveItem}
            disabled={isSaving || !name.trim() || !sku.trim() || !category.trim() || !costPrice || !sellingPrice}
          >
            <Save className="w-4 h-4 mr-2" />
            {isSaving ? 'Saving...' : 'Save Item'}
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}

