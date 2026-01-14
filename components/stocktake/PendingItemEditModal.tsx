'use client';

import { useState, useEffect } from 'react';
import { X, CheckCircle, XCircle } from 'lucide-react';
import Button from '@/components/ui/button';
import { StocktakeItem } from '@/types';
import { TaxType, PricingType } from '@/types';
import { getCompanyCategories } from '@/lib/services/categories';

interface PendingItemEditModalProps {
  open: boolean;
  onClose: () => void;
  item: StocktakeItem | null;
  companyId: string;
  onSave: (itemId: string, data: StocktakeItem['pendingProductData'], quantity: number) => Promise<void>;
  onApprove: (itemId: string) => Promise<void>;
  onReject: (itemId: string) => Promise<void>;
  isSaving?: boolean;
  isApproving?: boolean;
  canApprove?: boolean; // Only admin can approve
}

export default function PendingItemEditModal({
  open,
  onClose,
  item,
  companyId,
  onSave,
  onApprove,
  onReject,
  isSaving = false,
  isApproving = false,
  canApprove = false,
}: PendingItemEditModalProps) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [unit, setUnit] = useState('pcs');
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [minSellingPrice, setMinSellingPrice] = useState('');
  const [taxType, setTaxType] = useState<TaxType>(TaxType.VAT_16);
  const [pricingType, setPricingType] = useState<PricingType>(PricingType.TAX_INCLUSIVE);
  const [description, setDescription] = useState('');
  const [brand, setBrand] = useState('');
  const [quantity, setQuantity] = useState('');

  // Load categories
  useEffect(() => {
    if (companyId && open) {
      getCompanyCategories(companyId).then(setCategories).catch(console.error);
    }
  }, [companyId, open]);

  // Load item data when modal opens
  useEffect(() => {
    if (item && open) {
      const pendingData = item.pendingProductData;
      setName(pendingData?.name || item.productName);
      setSku(pendingData?.sku || '');
      setBarcode(pendingData?.barcode || '');
      setCategory(pendingData?.category || '');
      setUnit(pendingData?.unit || 'pcs');
      setCostPrice(pendingData?.costPrice?.toString() || '');
      setSellingPrice(pendingData?.sellingPrice?.toString() || '');
      setWholesalePrice(pendingData?.wholesalePrice?.toString() || '');
      setMinSellingPrice(pendingData?.minSellingPrice?.toString() || '');
      setTaxType(pendingData?.taxType || TaxType.VAT_16);
      setPricingType(pendingData?.pricingType || PricingType.TAX_INCLUSIVE);
      setDescription(pendingData?.description || '');
      setBrand(pendingData?.brand || '');
      setQuantity(item.countedQuantity.toString());
    }
  }, [item, open]);

  if (!open || !item) return null;

  const handleSave = async () => {
    if (!name.trim() || !category.trim()) {
      alert('Please fill in required fields: Name and Category');
      return;
    }

    if (!costPrice || !sellingPrice) {
      alert('Please provide Cost Price and Selling Price');
      return;
    }

    const qty = parseFloat(quantity);
    if (isNaN(qty) || qty < 0) {
      alert('Please enter a valid quantity');
      return;
    }

    const pendingData: StocktakeItem['pendingProductData'] = {
      name: name.trim(),
      sku: sku.trim() || undefined,
      barcode: barcode.trim() || undefined,
      category: category.trim(),
      unit: unit.trim(),
      costPrice: parseFloat(costPrice),
      sellingPrice: parseFloat(sellingPrice),
      wholesalePrice: wholesalePrice ? parseFloat(wholesalePrice) : undefined,
      minSellingPrice: minSellingPrice ? parseFloat(minSellingPrice) : undefined,
      taxType,
      pricingType,
      description: description.trim() || undefined,
      brand: brand.trim() || undefined,
    };

    try {
      await onSave(item.id, pendingData, qty);
      onClose();
    } catch (error: any) {
      alert(error.message || 'Failed to save changes');
    }
  };

  const handleApprove = async () => {
    if (!confirm('Approve and add this item to inventory? This will create the product and add it to stock.')) {
      return;
    }

    try {
      await onApprove(item.id);
      onClose();
    } catch (error: any) {
      alert(error.message || 'Failed to approve item');
    }
  };

  const handleReject = async () => {
    if (!confirm('Reject this pending item? It will be marked as rejected.')) {
      return;
    }

    try {
      await onReject(item.id);
      onClose();
    } catch (error: any) {
      alert(error.message || 'Failed to reject item');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Edit Pending Item</h2>
            <p className="text-sm text-gray-500 mt-1">{item.productName}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Basic Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Item Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
                disabled={isSaving || isApproving}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                SKU
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="Auto-generated if empty"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                disabled={isSaving || isApproving}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Barcode
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                disabled={isSaving || isApproving}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Category <span className="text-red-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
                disabled={isSaving || isApproving}
              >
                <option value="">Select category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Unit <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="pcs, kg, liters, etc."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
                disabled={isSaving || isApproving}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Quantity Counted <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
                disabled={isSaving || isApproving}
              />
            </div>
          </div>

          {/* Pricing */}
          <div className="border-t border-gray-200 pt-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Pricing</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Cost Price (Buying Price) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={costPrice}
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                  disabled={isSaving || isApproving}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Selling Price (Retail) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                  disabled={isSaving || isApproving}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Wholesale Price
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  disabled={isSaving || isApproving}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Minimum Selling Price
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={minSellingPrice}
                  onChange={(e) => setMinSellingPrice(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  disabled={isSaving || isApproving}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tax Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value as TaxType)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                  disabled={isSaving || isApproving}
                >
                  <option value={TaxType.VAT_16}>VAT 16%</option>
                  <option value={TaxType.EXEMPT}>Exempt</option>
                  <option value={TaxType.ZERO_RATED}>Zero Rated</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pricing Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={pricingType}
                  onChange={(e) => setPricingType(e.target.value as PricingType)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                  disabled={isSaving || isApproving}
                >
                  <option value={PricingType.TAX_INCLUSIVE}>Tax Inclusive</option>
                  <option value={PricingType.TAX_EXCLUSIVE}>Tax Exclusive</option>
                </select>
              </div>
            </div>
          </div>

          {/* Additional Information */}
          <div className="border-t border-gray-200 pt-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Additional Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Brand
                </label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  disabled={isSaving || isApproving}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  disabled={isSaving || isApproving}
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t border-gray-200">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSaving || isApproving}
              className="flex-1"
            >
              Cancel
            </Button>
            {canApprove && item.pendingStatus === 'pending' && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleReject}
                  disabled={isSaving || isApproving}
                  className="flex-1 text-red-600 border-red-300 hover:bg-red-50"
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Reject
                </Button>
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || isApproving}
                  variant="outline"
                  className="flex-1"
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </Button>
                <Button
                  type="button"
                  onClick={handleApprove}
                  disabled={isSaving || isApproving || !name.trim() || !category.trim() || !costPrice || !sellingPrice}
                  className="flex-1"
                >
                  {isApproving ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Approving...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Approve & Add to Inventory
                    </>
                  )}
                </Button>
              </>
            )}
            {!canApprove && (
              <Button
                type="button"
                onClick={handleSave}
                disabled={isSaving || isApproving}
                variant="outline"
                className="flex-1"
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

