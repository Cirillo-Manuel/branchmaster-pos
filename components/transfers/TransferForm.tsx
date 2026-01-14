'use client';

import { useState, useEffect } from 'react';
import { Transfer, TransferItem, Product, Branch } from '@/types';
import { getCompanyProducts } from '@/lib/services/products';
import { getOtherBranches } from '@/lib/services/branches';
import { getInventory } from '@/lib/services/inventory';
import { createTransfer } from '@/lib/services/transfers';
import { getBranchInventoryForTransfer } from '@/lib/services/dashboard';
import Button from '@/components/ui/button';

interface TransferFormProps {
  companyId: string;
  fromBranchId: string;
  userId: string;
  onSuccess?: (transferId: string) => void;
  onCancel?: () => void;
}

interface TransferFormItem extends TransferItem {
  productName?: string;
  availableQuantity?: number;
}

export default function TransferForm({
  companyId,
  fromBranchId,
  userId,
  onSuccess,
  onCancel,
}: TransferFormProps) {
  const [toBranchId, setToBranchId] = useState<string>('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sourceBranchInventory, setSourceBranchInventory] = useState<Array<{
    productId: string;
    productName: string;
    quantity: number;
    sku?: string;
  }>>([]);
  const [items, setItems] = useState<TransferFormItem[]>([]);
  const [notes, setNotes] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showInventory, setShowInventory] = useState(false);

  useEffect(() => {
    loadBranches();
    loadProducts();
  }, [companyId, fromBranchId]);

  const loadBranches = async () => {
    const branchList = await getOtherBranches(companyId, fromBranchId);
    setBranches(branchList);
  };

  const loadProducts = async () => {
    const productList = await getCompanyProducts(companyId, false, 100);
    setProducts(productList);
  };

  const loadSourceBranchInventory = async (sourceBranchId: string) => {
    try {
      const inventory = await getBranchInventoryForTransfer(companyId, sourceBranchId);
      setSourceBranchInventory(inventory);
      setShowInventory(true);
    } catch (err) {
      console.error('Error loading source branch inventory:', err);
    }
  };

  const handleSourceBranchChange = (branchId: string) => {
    setToBranchId(branchId);
    if (branchId) {
      loadSourceBranchInventory(branchId);
    } else {
      setSourceBranchInventory([]);
      setShowInventory(false);
    }
  };

  const addItem = () => {
    setItems([...items, { productId: '', quantity: 0 }]);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = async (index: number, field: keyof TransferFormItem, value: any) => {
    const updatedItems = [...items];
    updatedItems[index] = { ...updatedItems[index], [field]: value };

    // If product changed, get available quantity from source branch
    if (field === 'productId' && value && toBranchId) {
      // Find the product in source branch inventory
      const sourceItem = sourceBranchInventory.find((item) => item.productId === value);
      updatedItems[index].availableQuantity = sourceItem?.quantity || 0;
      updatedItems[index].productName = sourceItem?.productName || '';
      
      // Also try to find in products list as fallback
      if (!updatedItems[index].productName) {
        const product = products.find((p) => p.id === value);
        updatedItems[index].productName = product?.name || '';
      }
    }

    setItems(updatedItems);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!toBranchId) {
      setError('Please select destination branch');
      return;
    }

    if (items.length === 0) {
      setError('Please add at least one item');
      return;
    }

    // Validate items
    for (const item of items) {
      if (!item.productId || item.quantity <= 0) {
        setError('Please complete all item fields');
        return;
      }
      if (item.availableQuantity && item.quantity > item.availableQuantity) {
        setError(`Insufficient stock for ${item.productName}. Available: ${item.availableQuantity}`);
        return;
      }
    }

    setIsLoading(true);

    try {
      // Note: fromBranchId is actually the requesting branch, toBranchId is the source
      // But our Transfer interface expects fromBranchId to be source and toBranchId to be destination
      // So we need to swap them since we're requesting FROM toBranchId TO fromBranchId
      const transferData: Omit<Transfer, 'id' | 'transferNumber' | 'status' | 'createdAt' | 'updatedAt'> = {
        companyId,
        fromBranchId: toBranchId, // Source branch (where stock is coming from)
        toBranchId: fromBranchId, // Destination branch (requesting branch)
        items: items.map(({ productName, availableQuantity, ...item }) => item),
        requestedBy: userId,
        notes: notes || undefined,
        reason: 'restocking',
        priority: 'normal',
        requiresApproval: true,
        stockReserved: false,
      };

      const transferId = await createTransfer(transferData);
      onSuccess?.(transferId);
    } catch (err: any) {
      setError(err.message || 'Failed to create transfer');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="rounded-md bg-red-50 p-4">
          <div className="text-sm text-red-800">{error}</div>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Request Stock From Branch *
        </label>
        <select
          value={toBranchId}
          onChange={(e) => handleSourceBranchChange(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          required
        >
          <option value="">Select source branch</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name} ({branch.code})
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500 mt-1">
          Select the branch you want to request stock from
        </p>
      </div>

      {showInventory && sourceBranchInventory.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-semibold text-gray-900">
              Available Stock at Source Branch
            </h3>
            <button
              type="button"
              onClick={() => setShowInventory(!showInventory)}
              className="text-xs text-blue-600 hover:text-blue-800"
            >
              {showInventory ? 'Hide' : 'Show'}
            </button>
          </div>
          <div className="max-h-48 overflow-y-auto">
            <div className="space-y-2">
              {sourceBranchInventory.map((item) => (
                <div
                  key={item.productId}
                  className="flex justify-between items-center p-2 bg-white rounded text-sm"
                >
                  <div>
                    <span className="font-medium text-gray-900">{item.productName}</span>
                    {item.sku && (
                      <span className="text-gray-500 text-xs ml-2">({item.sku})</span>
                    )}
                  </div>
                  <span className="font-semibold text-blue-600">
                    Qty: {item.quantity}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showInventory && sourceBranchInventory.length === 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <p className="text-sm text-yellow-800">
            No available stock at the selected branch
          </p>
        </div>
      )}

      <div>
        <div className="flex justify-between items-center mb-2">
          <label className="block text-sm font-medium text-gray-700">
            Items *
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addItem}
          >
            Add Item
          </Button>
        </div>

        <div className="space-y-3">
          {items.map((item, index) => (
            <div key={index} className="flex gap-3 p-3 bg-gray-50 rounded-lg">
              <div className="flex-1">
                <select
                  value={item.productId}
                  onChange={(e) => updateItem(index, 'productId', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                  disabled={!toBranchId}
                >
                  <option value="">Select product</option>
                  {sourceBranchInventory.map((invItem) => (
                    <option key={invItem.productId} value={invItem.productId}>
                      {invItem.productName} ({invItem.sku || 'N/A'}) - Available: {invItem.quantity}
                    </option>
                  ))}
                </select>
                {item.availableQuantity !== undefined && (
                  <p className={`text-xs mt-1 ${item.availableQuantity === 0 ? 'text-red-600' : 'text-gray-500'}`}>
                    Available at source: {item.availableQuantity}
                  </p>
                )}
              </div>
              <div className="w-32">
                <input
                  type="number"
                  min="1"
                  value={item.quantity || ''}
                  onChange={(e) => updateItem(index, 'quantity', parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="Qty"
                  required
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeItem(index)}
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Notes (Optional)
        </label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          placeholder="Add any notes about this transfer..."
        />
      </div>

      <div className="flex justify-end gap-3">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" isLoading={isLoading} disabled={isLoading}>
          Create Transfer Request
        </Button>
      </div>
    </form>
  );
}

