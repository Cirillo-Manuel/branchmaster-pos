'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import Sidebar from '@/components/layout/Sidebar';
import BranchSwitcher from '@/components/layout/BranchSwitcher';
import { getTransfer, approveTransfer, receiveTransfer, cancelTransfer, updateTransferItems } from '@/lib/services/transfers';
import { getProduct } from '@/lib/services/products';
import { getBranch } from '@/lib/services/branches';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  ArrowLeft,
  CheckCircle,
  Package,
  X,
  AlertCircle,
  Building2,
  User,
  Calendar,
  Edit,
  Save,
} from 'lucide-react';
import Button from '@/components/ui/button';
import { Transfer, TransferItem, Product, TransferStatus } from '@/types';

interface TransferItemWithProduct extends TransferItem {
  product?: Product;
}

export default function TransferDetailPage() {
  const router = useRouter();
  const params = useParams();
  const transferId = params.id as string;
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [items, setItems] = useState<TransferItemWithProduct[]>([]);
  const [fromBranch, setFromBranch] = useState<string>('');
  const [toBranch, setToBranch] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editedItems, setEditedItems] = useState<TransferItemWithProduct[]>([]);

  useEffect(() => {
    const loadTransfer = async () => {
      if (!transferId) return;

      setIsLoading(true);
      try {
        const transferData = await getTransfer(transferId);
        if (!transferData) {
          alert('Transfer not found');
          router.push('/dashboard/inventory/transfers');
          return;
        }

        setTransfer(transferData);

        // Load branch names
        const [fromBranchData, toBranchData] = await Promise.all([
          getBranch(transferData.fromBranchId),
          getBranch(transferData.toBranchId),
        ]);
        setFromBranch(fromBranchData?.name || transferData.fromBranchId);
        setToBranch(toBranchData?.name || transferData.toBranchId);

        // Load product details
        const itemsWithProducts: TransferItemWithProduct[] = await Promise.all(
          transferData.items.map(async (item) => {
            const product = await getProduct(item.productId);
            return {
              ...item,
              product: product || undefined,
            };
          })
        );

        setItems(itemsWithProducts);
        setEditedItems(itemsWithProducts);
      } catch (error) {
        console.error('Error loading transfer:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadTransfer();
  }, [transferId, router]);

  const handleEditQuantity = (index: number, quantity: number) => {
    if (quantity < 0) return;
    const updated = [...editedItems];
    updated[index] = {
      ...updated[index],
      quantity,
    };
    setEditedItems(updated);
  };

  const handleSaveEdits = async () => {
    if (!userProfile?.id || !transfer) return;

    setIsProcessing(true);
    try {
      const itemsToUpdate: TransferItem[] = editedItems.map(item => ({
        productId: item.productId,
        quantity: item.quantity,
        batchIds: item.batchIds,
        serialNumbers: item.serialNumbers,
      }));

      await updateTransferItems(transfer.id, itemsToUpdate, userProfile.id);
      
      // Reload transfer to get updated data
      const updated = await getTransfer(transfer.id);
      if (updated) {
        setTransfer(updated);
        // Reload items with products
        const itemsWithProducts: TransferItemWithProduct[] = await Promise.all(
          updated.items.map(async (item) => {
            const product = await getProduct(item.productId);
            return {
              ...item,
              product: product || undefined,
            };
          })
        );
        setItems(itemsWithProducts);
        setEditedItems(itemsWithProducts);
      }
      
      setIsEditing(false);
      alert('Transfer items updated successfully');
    } catch (error: any) {
      console.error('Error updating transfer items:', error);
      alert(error.message || 'Failed to update transfer items');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancelEdit = () => {
    setEditedItems(items);
    setIsEditing(false);
  };

  const handleApprove = async () => {
    if (!userProfile?.id || !transfer) return;

    setIsProcessing(true);
    try {
      await approveTransfer(transfer.id, userProfile.id);
      const updated = await getTransfer(transfer.id);
      if (updated) setTransfer(updated);
      alert('Transfer approved successfully');
    } catch (error: any) {
      console.error('Error approving transfer:', error);
      alert(error.message || 'Failed to approve transfer');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReceive = async () => {
    if (!userProfile?.id || !transfer) return;

    setIsProcessing(true);
    try {
      await receiveTransfer(transfer.id, userProfile.id);
      const updated = await getTransfer(transfer.id);
      if (updated) setTransfer(updated);
      alert('Transfer received successfully');
    } catch (error: any) {
      console.error('Error receiving transfer:', error);
      alert(error.message || 'Failed to receive transfer');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancel = async () => {
    if (!userProfile?.id || !transfer) return;

    if (!confirm('Are you sure you want to cancel this transfer?')) {
      return;
    }

    setIsProcessing(true);
    try {
      await cancelTransfer(transfer.id, userProfile.id);
      router.push('/dashboard/inventory/transfers');
    } catch (error: any) {
      console.error('Error cancelling transfer:', error);
      alert(error.message || 'Failed to cancel transfer');
    } finally {
      setIsProcessing(false);
    }
  };

  const getStatusBadge = (status: Transfer['status']) => {
    const styles: Record<TransferStatus, string> = {
      pending: 'bg-yellow-100 text-yellow-800',
      in_transit: 'bg-blue-100 text-blue-800',
      completed: 'bg-green-100 text-green-800',
      cancelled: 'bg-red-100 text-red-800',
      rejected: 'bg-gray-100 text-gray-800',
    };

    return (
      <span className={`px-3 py-1 rounded-full text-sm font-medium ${styles[status]}`}>
        {status.replace('_', ' ').toUpperCase()}
      </span>
    );
  };

  if (isLoading) {
    return (
      <div className="h-screen w-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!transfer) {
    return null;
  }

  const canApprove = transfer.status === 'pending' && branchId === transfer.fromBranchId;
  const canReceive = transfer.status === 'in_transit' && branchId === transfer.toBranchId;
  const canCancel = (transfer.status === 'pending' || transfer.status === 'in_transit') &&
    (branchId === transfer.fromBranchId || branchId === transfer.toBranchId);
  const canEdit = transfer.status === 'pending' && branchId === transfer.fromBranchId;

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
                  onClick={() => router.push('/dashboard/inventory/transfers')}
                >
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
                <div>
                  <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                    {transfer.transferNumber}
                  </h1>
                  <p className="text-xs text-gray-500">{getStatusBadge(transfer.status)}</p>
                </div>
              </div>
              <div className="flex items-center space-x-2 sm:space-x-4">
                <BranchSwitcher />
                {canEdit && !isEditing && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditing(true)}
                    disabled={isProcessing}
                  >
                    <Edit className="w-4 h-4 mr-2" />
                    Edit Quantities
                  </Button>
                )}
                {canEdit && isEditing && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCancelEdit}
                      disabled={isProcessing}
                    >
                      <X className="w-4 h-4 mr-2" />
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleSaveEdits}
                      disabled={isProcessing}
                    >
                      <Save className="w-4 h-4 mr-2" />
                      Save Changes
                    </Button>
                  </>
                )}
                {canApprove && !isEditing && (
                  <Button size="sm" onClick={handleApprove} disabled={isProcessing}>
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Approve & Activate Transit
                  </Button>
                )}
                {canReceive && (
                  <Button size="sm" onClick={handleReceive} disabled={isProcessing}>
                    <Package className="w-4 h-4 mr-2" />
                    Receive
                  </Button>
                )}
                {canCancel && !isEditing && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancel}
                    disabled={isProcessing}
                    className="text-red-600 border-red-300 hover:bg-red-50"
                  >
                    <X className="w-4 h-4 mr-2" />
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto w-full py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Transfer Info */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Transfer Information</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex items-center gap-3">
                  <Building2 className="w-5 h-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">From Branch</p>
                    <p className="font-medium text-gray-900">{fromBranch}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Building2 className="w-5 h-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">To Branch</p>
                    <p className="font-medium text-gray-900">{toBranch}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-gray-400" />
                  <div>
                    <p className="text-sm text-gray-500">Created</p>
                    <p className="font-medium text-gray-900">
                      {format(transfer.createdAt.toDate(), 'MMM dd, yyyy HH:mm')}
                    </p>
                  </div>
                </div>
                {transfer.completedAt && (
                  <div className="flex items-center gap-3">
                    <Calendar className="w-5 h-5 text-gray-400" />
                    <div>
                      <p className="text-sm text-gray-500">Completed</p>
                      <p className="font-medium text-gray-900">
                        {format(transfer.completedAt.toDate(), 'MMM dd, yyyy HH:mm')}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {transfer.notes && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <p className="text-sm text-gray-500">Notes</p>
                  <p className="text-sm text-gray-900 mt-1">{transfer.notes}</p>
                </div>
              )}
            </div>

            {/* Items */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900">Transfer Items</h2>
                {isEditing && (
                  <div className="flex items-center gap-2 text-sm text-blue-600">
                    <AlertCircle className="w-4 h-4" />
                    <span>Editing mode - Review and adjust quantities</span>
                  </div>
                )}
              </div>
              
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Product
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Quantity
                      </th>
                      {isEditing && (
                        <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Original
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {(isEditing ? editedItems : items).map((item, index) => (
                      <tr key={index} className={isEditing ? 'bg-blue-50' : ''}>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {item.product?.name || 'Unknown Product'}
                            </div>
                            <div className="text-sm text-gray-500">
                              SKU: {item.product?.sku || 'N/A'}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          {isEditing ? (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleEditQuantity(index, item.quantity - 1)}
                                disabled={item.quantity <= 1}
                                className="w-8 h-8 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min="1"
                                value={item.quantity}
                                onChange={(e) => handleEditQuantity(index, parseInt(e.target.value) || 1)}
                                className="w-20 px-2 py-1 text-sm text-center border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleEditQuantity(index, item.quantity + 1)}
                                className="w-8 h-8 flex items-center justify-center border border-gray-300 rounded hover:bg-gray-100"
                              >
                                +
                              </button>
                              <span className="text-sm text-gray-500 ml-2">
                                {item.product?.unit || ''}
                              </span>
                            </div>
                          ) : (
                            <span className="text-sm text-gray-900">
                              {item.quantity.toLocaleString()} {item.product?.unit || ''}
                            </span>
                          )}
                        </td>
                        {isEditing && (
                          <td className="px-4 py-3 whitespace-nowrap text-center text-sm text-gray-500">
                            {items[index].quantity.toLocaleString()} {item.product?.unit || ''}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {isEditing && (
                <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-sm text-blue-800">
                    <strong>Note:</strong> After saving changes, you can approve the transfer to activate transit.
                    The quantities will be deducted from the source branch when approved.
                  </p>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}


