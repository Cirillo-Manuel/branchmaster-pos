'use client';

import { Transfer, TransferReason, TransferPriority } from '@/types';
import { format } from 'date-fns';
import { 
  ArrowRight, 
  Package, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertCircle,
  Eye,
  Building2,
} from 'lucide-react';
import Button from '@/components/ui/button';
import { useRouter } from 'next/navigation';

interface TransferCardProps {
  transfer: Transfer;
  fromBranchName?: string;
  toBranchName?: string;
  onView?: (id: string) => void;
  onApprove?: (id: string) => void;
  onReceive?: (id: string) => void;
  onCancel?: (id: string) => void;
  showActions?: boolean;
  isIncoming?: boolean;
  isOutgoing?: boolean;
}

const TRANSFER_REASONS: Record<TransferReason, { label: string; icon: string }> = {
  restocking: { label: 'Restocking', icon: '📦' },
  sales_transfer: { label: 'Sales Transfer', icon: '🛒' },
  emergency: { label: 'Emergency', icon: '🚨' },
  low_stock: { label: 'Low Stock', icon: '⚠️' },
  excess_stock: { label: 'Excess Stock', icon: '📊' },
  damaged_goods: { label: 'Damaged Goods', icon: '💔' },
  expiry_management: { label: 'Expiry Management', icon: '📅' },
  other: { label: 'Other', icon: '📝' },
};

const PRIORITY_COLORS: Record<TransferPriority, { bg: string; text: string }> = {
  low: { bg: 'bg-gray-100', text: 'text-gray-700' },
  normal: { bg: 'bg-blue-100', text: 'text-blue-700' },
  high: { bg: 'bg-orange-100', text: 'text-orange-700' },
  urgent: { bg: 'bg-red-100', text: 'text-red-700' },
};

const STATUS_CONFIG: Record<Transfer['status'], { label: string; color: string; icon: any }> = {
  pending: { label: 'Pending', color: 'bg-yellow-100 text-yellow-800 border-yellow-200', icon: Clock },
  in_transit: { label: 'In Transit', color: 'bg-blue-100 text-blue-800 border-blue-200', icon: Package },
  completed: { label: 'Completed', color: 'bg-green-100 text-green-800 border-green-200', icon: CheckCircle2 },
  cancelled: { label: 'Cancelled', color: 'bg-red-100 text-red-800 border-red-200', icon: XCircle },
  rejected: { label: 'Rejected', color: 'bg-gray-100 text-gray-800 border-gray-200', icon: AlertCircle },
};

export default function TransferCard({
  transfer,
  fromBranchName,
  toBranchName,
  onView,
  onApprove,
  onReceive,
  onCancel,
  showActions = true,
  isIncoming = false,
  isOutgoing = false,
}: TransferCardProps) {
  const router = useRouter();
  const statusConfig = STATUS_CONFIG[transfer.status] || STATUS_CONFIG.pending;
  const StatusIcon = statusConfig.icon;
  const reasonInfo = TRANSFER_REASONS[transfer.reason] || TRANSFER_REASONS.other;
  const priorityConfig = PRIORITY_COLORS[transfer.priority] || PRIORITY_COLORS.normal;

  const handleView = () => {
    if (onView) {
      onView(transfer.id);
    } else {
      router.push(`/dashboard/inventory/transfers/${transfer.id}`);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-5 hover:shadow-md transition-all duration-200">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <h3 className="text-lg font-bold text-gray-900">{transfer.transferNumber}</h3>
            <span className={`px-2.5 py-1 rounded-full text-xs font-medium border flex items-center gap-1 ${statusConfig.color}`}>
              <StatusIcon className="w-3 h-3" />
              {statusConfig.label}
            </span>
            <span className={`px-2 py-1 rounded text-xs font-medium ${priorityConfig.bg} ${priorityConfig.text}`}>
              {transfer.priority.toUpperCase()}
            </span>
            {isIncoming && (
              <span className="px-2 py-1 rounded text-xs font-medium bg-purple-100 text-purple-700">
                INCOMING
              </span>
            )}
            {isOutgoing && (
              <span className="px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-700">
                OUTGOING
              </span>
            )}
          </div>
          
          {/* Branch Information */}
          <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
            <Building2 className="w-4 h-4 text-gray-400" />
            <span className="font-medium text-gray-900">{fromBranchName || transfer.fromBranchId}</span>
            <ArrowRight className="w-4 h-4 text-gray-400" />
            <span className="font-medium text-gray-900">{toBranchName || transfer.toBranchId}</span>
          </div>

          {/* Reason */}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-500">Reason:</span>
            <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">
              {reasonInfo.icon} {reasonInfo.label}
            </span>
          </div>
        </div>
      </div>

      {/* Items Summary */}
      <div className="bg-gray-50 rounded-lg p-3 mb-4">
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-4">
            <div>
              <span className="text-gray-500">Items:</span>
              <span className="ml-2 font-semibold text-gray-900">{transfer.items.length}</span>
            </div>
            <div>
              <span className="text-gray-500">Total Qty:</span>
              <span className="ml-2 font-semibold text-gray-900">
                {transfer.items.reduce((sum, item) => sum + item.quantity, 0)}
              </span>
            </div>
          </div>
          <div className="text-xs text-gray-500">
            Created: {format(transfer.createdAt.toDate(), 'MMM dd, yyyy HH:mm')}
          </div>
        </div>
      </div>

      {/* Notes */}
      {transfer.notes && (
        <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
          <p className="text-sm text-gray-700">{transfer.notes}</p>
        </div>
      )}

      {/* Actions */}
      {showActions && (
        <div className="flex items-center justify-between pt-4 border-t border-gray-200">
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleView}
            >
              <Eye className="w-4 h-4 mr-1" />
              View Details
            </Button>
            
            {transfer.status === 'pending' && isIncoming && onApprove && (
              <Button
                size="sm"
                onClick={() => onApprove(transfer.id)}
              >
                <CheckCircle2 className="w-4 h-4 mr-1" />
                Approve
              </Button>
            )}
            
            {transfer.status === 'in_transit' && isIncoming && onReceive && (
              <Button
                size="sm"
                onClick={() => onReceive(transfer.id)}
              >
                <Package className="w-4 h-4 mr-1" />
                Receive
              </Button>
            )}
          </div>

          {(transfer.status === 'pending' || transfer.status === 'in_transit') && onCancel && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onCancel(transfer.id)}
              className="text-red-600 border-red-300 hover:bg-red-50"
            >
              <XCircle className="w-4 h-4 mr-1" />
              Cancel
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

