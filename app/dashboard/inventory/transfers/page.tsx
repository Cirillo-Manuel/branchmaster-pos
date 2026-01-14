'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import {
  getCompanyTransfers,
  getPendingIncomingTransfers,
  getTransfer,
  approveTransfer,
  receiveTransfer,
  cancelTransfer,
} from '@/lib/services/transfers';
import { getBranch, getCompanyBranches } from '@/lib/services/branches';
import { format } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { 
  Search, 
  Plus, 
  ArrowLeftRight, 
  Eye, 
  CheckCircle, 
  X, 
  Package,
  Clock,
  AlertCircle,
  TrendingUp,
  Filter,
  Calendar,
  Building2,
} from 'lucide-react';
import Button from '@/components/ui/button';
import { Transfer, TransferStatus, TransferReason, TransferPriority } from '@/types';
import { useDebounce } from '@/lib/hooks/useDebounce';
import PageContainer from '@/components/layout/PageContainer';
import { useHeader } from '@/components/layout/HeaderContext';
import { subDays, startOfDay, endOfDay } from 'date-fns';
import TransferCard from '@/components/transfers/TransferCard';

type StatusTab = 'all' | 'pending' | 'in_transit' | 'completed' | 'cancelled' | 'rejected';

const TRANSFER_REASONS: { value: TransferReason; label: string }[] = [
  { value: 'restocking', label: 'Restocking' },
  { value: 'sales_transfer', label: 'Sales Transfer' },
  { value: 'emergency', label: 'Emergency' },
  { value: 'low_stock', label: 'Low Stock' },
  { value: 'excess_stock', label: 'Excess Stock' },
  { value: 'damaged_goods', label: 'Damaged Goods' },
  { value: 'expiry_management', label: 'Expiry Management' },
  { value: 'other', label: 'Other' },
];

export default function TransfersPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [incomingTransfers, setIncomingTransfers] = useState<Transfer[]>([]);
  const [filteredTransfers, setFilteredTransfers] = useState<Transfer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [activeTab, setActiveTab] = useState<'all' | 'outgoing' | 'incoming'>('all');
  const [reasonFilter, setReasonFilter] = useState<TransferReason | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TransferPriority | 'all'>('all');
  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month' | 'all'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [branchMap, setBranchMap] = useState<Map<string, string>>(new Map());
  const debouncedSearch = useDebounce(searchQuery, 300);

  // Load transfers
  useEffect(() => {
    const loadTransfers = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const allTransfers = await getCompanyTransfers(companyId, branchId || undefined, undefined, 500);
        setTransfers(allTransfers);

        if (branchId) {
          const incoming = await getPendingIncomingTransfers(companyId, branchId);
          setIncomingTransfers(incoming);
        }

        // Load branches for filter
        const companyBranches = await getCompanyBranches(companyId);
        setBranches(companyBranches.map(b => ({ id: b.id, name: b.name })));
        // Create branch map for quick lookup
        const map = new Map<string, string>();
        companyBranches.forEach(b => {
          map.set(b.id, b.name);
        });
        setBranchMap(map);
      } catch (error) {
        console.error('Error loading transfers:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadTransfers();
  }, [companyId, branchId]);

  // Filter transfers
  useEffect(() => {
    let filtered = activeTab === 'incoming' ? incomingTransfers : transfers;

    // Filter by status tab
    if (statusTab !== 'all') {
      filtered = filtered.filter((t) => t.status === statusTab);
    }

    // Filter by reason
    if (reasonFilter !== 'all') {
      filtered = filtered.filter((t) => t.reason === reasonFilter);
    }

    // Filter by priority
    if (priorityFilter !== 'all') {
      filtered = filtered.filter((t) => t.priority === priorityFilter);
    }

    // Filter by date range
    if (dateRange !== 'all') {
      const now = new Date();
      let startDate: Date;
      switch (dateRange) {
        case 'today':
          startDate = startOfDay(now);
          break;
        case 'week':
          startDate = startOfDay(subDays(now, 7));
          break;
        case 'month':
          startDate = startOfDay(subDays(now, 30));
          break;
        default:
          startDate = new Date(0);
      }
      filtered = filtered.filter((t) => {
        const transferDate = t.createdAt.toDate();
        return transferDate >= startDate;
      });
    }

    // Filter by branch
    if (branchFilter !== 'all') {
      filtered = filtered.filter((t) => 
        t.fromBranchId === branchFilter || t.toBranchId === branchFilter
      );
    }

    // Filter by search
    if (debouncedSearch) {
      const query = debouncedSearch.toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.transferNumber.toLowerCase().includes(query) ||
          t.notes?.toLowerCase().includes(query) ||
          t.reasonNotes?.toLowerCase().includes(query)
      );
    }

    setFilteredTransfers(filtered);
  }, [debouncedSearch, statusTab, activeTab, transfers, incomingTransfers, reasonFilter, priorityFilter, dateRange, branchFilter]);

  const handleApprove = async (transferId: string) => {
    if (!userProfile?.id) return;

    try {
      await approveTransfer(transferId, userProfile.id);
      // Reload transfers
      const allTransfers = await getCompanyTransfers(companyId || '', branchId || undefined, undefined, 500);
      setTransfers(allTransfers);
      if (branchId) {
        const incoming = await getPendingIncomingTransfers(companyId || '', branchId);
        setIncomingTransfers(incoming);
      }
    } catch (error) {
      console.error('Error approving transfer:', error);
      alert('Failed to approve transfer. Please try again.');
    }
  };

  const handleReceive = async (transferId: string) => {
    if (!userProfile?.id) return;

    try {
      await receiveTransfer(transferId, userProfile.id);
      // Reload transfers
      const allTransfers = await getCompanyTransfers(companyId || '', branchId || undefined, undefined, 500);
      setTransfers(allTransfers);
      if (branchId) {
        const incoming = await getPendingIncomingTransfers(companyId || '', branchId);
        setIncomingTransfers(incoming);
      }
    } catch (error) {
      console.error('Error receiving transfer:', error);
      alert('Failed to receive transfer. Please try again.');
    }
  };

  const handleCancel = async (transferId: string) => {
    if (!userProfile?.id) return;

    if (!confirm('Are you sure you want to cancel this transfer?')) {
      return;
    }

    try {
      await cancelTransfer(transferId, userProfile.id);
      // Reload transfers
      const allTransfers = await getCompanyTransfers(companyId || '', branchId || undefined, undefined, 500);
      setTransfers(allTransfers);
      if (branchId) {
        const incoming = await getPendingIncomingTransfers(companyId || '', branchId);
        setIncomingTransfers(incoming);
      }
    } catch (error) {
      console.error('Error cancelling transfer:', error);
      alert('Failed to cancel transfer. Please try again.');
    }
  };

  const { setTitle, setActions } = useHeader();

  useEffect(() => {
    setTitle('Stock Transfers');
    setActions(
      <Button
        size="sm"
        onClick={() => router.push('/dashboard/inventory/transfers/new')}
        disabled={!branchId}
      >
        <Plus className="w-4 h-4 mr-2" />
        New Transfer
      </Button>
    );
    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, router, branchId]);

  // Calculate statistics
  const stats = {
    total: transfers.length,
    pending: transfers.filter(t => t.status === 'pending').length,
    inTransit: transfers.filter(t => t.status === 'in_transit').length,
    completed: transfers.filter(t => t.status === 'completed').length,
    cancelled: transfers.filter(t => t.status === 'cancelled').length,
    incoming: incomingTransfers.length,
    today: transfers.filter(t => {
      const transferDate = t.createdAt.toDate();
      return transferDate >= startOfDay(new Date());
    }).length,
  };


  return (
    <PageContainer maxWidth="xl" padding="md">
      <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total</p>
                <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
              </div>
              <ArrowLeftRight className="w-8 h-8 text-gray-400" />
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-yellow-200 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Pending</p>
                <p className="text-2xl font-bold text-yellow-700">{stats.pending}</p>
              </div>
              <Clock className="w-8 h-8 text-yellow-500" />
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-blue-200 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">In Transit</p>
                <p className="text-2xl font-bold text-blue-700">{stats.inTransit}</p>
              </div>
              <Package className="w-8 h-8 text-blue-500" />
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-green-200 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Completed</p>
                <p className="text-2xl font-bold text-green-700">{stats.completed}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-500" />
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-sm border border-red-200 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Cancelled</p>
                <p className="text-2xl font-bold text-red-700">{stats.cancelled}</p>
              </div>
              <X className="w-8 h-8 text-red-500" />
            </div>
          </div>
          {branchId && (
            <div className="bg-white rounded-lg shadow-sm border border-purple-200 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">Incoming</p>
                  <p className="text-2xl font-bold text-purple-700">{stats.incoming}</p>
                </div>
                <TrendingUp className="w-8 h-8 text-purple-500" />
              </div>
            </div>
          )}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Today</p>
                <p className="text-2xl font-bold text-gray-900">{stats.today}</p>
              </div>
              <Calendar className="w-8 h-8 text-gray-400" />
            </div>
          </div>
        </div>

        {/* Status Tabs */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="border-b border-gray-200">
            <div className="flex flex-wrap">
              <button
                onClick={() => {
                  setStatusTab('all');
                  setActiveTab('all');
                }}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  statusTab === 'all' && activeTab === 'all'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                All ({transfers.length})
              </button>
              <button
                onClick={() => setStatusTab('pending')}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  statusTab === 'pending'
                    ? 'border-yellow-500 text-yellow-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Pending ({stats.pending})
              </button>
              <button
                onClick={() => setStatusTab('in_transit')}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  statusTab === 'in_transit'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                In Transit ({stats.inTransit})
              </button>
              <button
                onClick={() => setStatusTab('completed')}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  statusTab === 'completed'
                    ? 'border-green-500 text-green-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Completed ({stats.completed})
              </button>
              <button
                onClick={() => setStatusTab('cancelled')}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  statusTab === 'cancelled'
                    ? 'border-red-500 text-red-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Cancelled ({stats.cancelled})
              </button>
              {branchId && (
                <button
                  onClick={() => {
                    setActiveTab('incoming');
                    setStatusTab('all');
                  }}
                  className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === 'incoming'
                      ? 'border-purple-500 text-purple-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  Incoming ({stats.incoming})
                </button>
              )}
              <button
                onClick={() => {
                  setActiveTab('outgoing');
                  setStatusTab('all');
                }}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'outgoing'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Outgoing
              </button>
            </div>
          </div>

          <div className="p-4">
            {/* Search and Quick Filters */}
            <div className="flex flex-col sm:flex-row gap-4 mb-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by transfer number, notes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex gap-2">
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value as any)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="week">Last 7 Days</option>
                  <option value="month">Last 30 Days</option>
                </select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowFilters(!showFilters)}
                >
                  <Filter className="w-4 h-4 mr-2" />
                  Filters
                </Button>
              </div>
            </div>

            {/* Advanced Filters */}
            {showFilters && (
              <div className="bg-gray-50 rounded-lg p-4 mb-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
                  <select
                    value={reasonFilter}
                    onChange={(e) => setReasonFilter(e.target.value as any)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="all">All Reasons</option>
                    {TRANSFER_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value as any)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="all">All Priorities</option>
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Branch</label>
                  <select
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Transfers List */}
            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : filteredTransfers.length === 0 ? (
              <div className="bg-gray-50 rounded-lg p-12 text-center">
                <ArrowLeftRight className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No transfers found</h3>
                <p className="text-gray-500 mb-4">
                  {activeTab === 'incoming'
                    ? 'No incoming transfers match your filters'
                    : 'Create a new transfer to get started'}
                </p>
                {activeTab !== 'incoming' && (
                  <Button onClick={() => router.push('/dashboard/inventory/transfers/new')} disabled={!branchId}>
                    <Plus className="w-4 h-4 mr-2" />
                    Create First Transfer
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredTransfers.map((transfer) => {
                  const isIncoming = branchId === transfer.toBranchId;
                  const isOutgoing = branchId === transfer.fromBranchId;
                  
                  return (
                    <TransferCard
                      key={transfer.id}
                      transfer={transfer}
                      fromBranchName={branchMap.get(transfer.fromBranchId)}
                      toBranchName={branchMap.get(transfer.toBranchId)}
                      onView={(id) => router.push(`/dashboard/inventory/transfers/${id}`)}
                      onApprove={isIncoming ? handleApprove : undefined}
                      onReceive={isIncoming ? handleReceive : undefined}
                      onCancel={handleCancel}
                      isIncoming={isIncoming}
                      isOutgoing={isOutgoing}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Summary Footer */}
        {filteredTransfers.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <p className="text-sm text-gray-600">
              Showing <span className="font-semibold text-gray-900">{filteredTransfers.length}</span> of{' '}
              <span className="font-semibold text-gray-900">
                {activeTab === 'incoming' ? incomingTransfers.length : transfers.length}
              </span>{' '}
              transfers
            </p>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
