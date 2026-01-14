'use client';

import { Transfer } from '@/types';
import { format } from 'date-fns';
import Button from '@/components/ui/button';

interface TransferListProps {
  transfers: Transfer[];
  onApprove?: (transferId: string) => void;
  onReceive?: (transferId: string) => void;
  onCancel?: (transferId: string) => void;
  onView?: (transferId: string) => void;
  currentBranchId?: string;
  userRole?: string;
}

export default function TransferList({
  transfers,
  onApprove,
  onReceive,
  onCancel,
  onView,
  currentBranchId,
  userRole,
}: TransferListProps) {
  const getStatusColor = (status: Transfer['status']) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'in_transit':
        return 'bg-blue-100 text-blue-800';
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'cancelled':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const canApprove = (transfer: Transfer) => {
    return (
      transfer.status === 'pending' &&
      transfer.fromBranchId === currentBranchId &&
      (userRole === 'branch_manager' || userRole === 'company_admin')
    );
  };

  const canReceive = (transfer: Transfer) => {
    return (
      transfer.status === 'in_transit' &&
      transfer.toBranchId === currentBranchId
    );
  };

  const canCancel = (transfer: Transfer) => {
    return (
      (transfer.status === 'pending' || transfer.status === 'in_transit') &&
      (transfer.fromBranchId === currentBranchId || userRole === 'company_admin')
    );
  };

  if (transfers.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        No transfers found
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {transfers.map((transfer) => (
        <div
          key={transfer.id}
          className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 hover:shadow-md transition"
        >
          <div className="flex justify-between items-start mb-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-semibold text-gray-900">
                  {transfer.transferNumber}
                </h3>
                <span
                  className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                    transfer.status
                  )}`}
                >
                  {transfer.status.replace('_', ' ').toUpperCase()}
                </span>
              </div>
              <p className="text-sm text-gray-600">
                From: {transfer.fromBranchId} → To: {transfer.toBranchId}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Created: {format(transfer.createdAt.toDate(), 'dd/MM/yyyy HH:mm')}
              </p>
            </div>
            {onView && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onView(transfer.id)}
              >
                View Details
              </Button>
            )}
          </div>

          <div className="mb-3">
            <p className="text-sm font-medium text-gray-700 mb-1">Items:</p>
            <div className="space-y-1">
              {transfer.items.map((item, index) => (
                <div key={index} className="text-sm text-gray-600">
                  • {item.productId} - Qty: {item.quantity}
                </div>
              ))}
            </div>
          </div>

          {transfer.notes && (
            <p className="text-sm text-gray-600 mb-3 italic">
              Note: {transfer.notes}
            </p>
          )}

          <div className="flex gap-2 pt-3 border-t">
            {canApprove(transfer) && onApprove && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onApprove(transfer.id)}
              >
                Approve
              </Button>
            )}
            {canReceive(transfer) && onReceive && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onReceive(transfer.id)}
              >
                Receive
              </Button>
            )}
            {canCancel(transfer) && onCancel && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => onCancel(transfer.id)}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

