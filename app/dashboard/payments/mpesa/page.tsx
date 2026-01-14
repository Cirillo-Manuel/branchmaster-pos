'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { collection, query, where, getDocs, orderBy, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { SaleTransaction } from '@/types';
import Button from '@/components/ui/button';
import AdminGuard from '@/components/admin/AdminGuard';
import {
  ArrowLeft,
  Search,
  Filter,
  Download,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  CreditCard,
  Calendar,
  Phone,
  Receipt,
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';

type PaymentStatus = 'pending' | 'completed' | 'failed' | 'all';

export default function MpesaPaymentHistoryPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();

  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<SaleTransaction[]>([]);
  const [filteredPayments, setFilteredPayments] = useState<SaleTransaction[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<PaymentStatus>('all');
  const [dateFilter, setDateFilter] = useState<{ from: string; to: string }>({
    from: format(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
    to: format(new Date(), 'yyyy-MM-dd'),
  });

  useEffect(() => {
    if (companyId) {
      loadPayments();
    }
  }, [companyId]);

  // Suppress browser extension errors (they're harmless)
  useEffect(() => {
    const originalError = console.error;
    console.error = (...args: any[]) => {
      if (args[0]?.includes?.('Could not establish connection')) {
        // Suppress browser extension errors
        return;
      }
      originalError.apply(console, args);
    };

    return () => {
      console.error = originalError;
    };
  }, []);

  useEffect(() => {
    filterPayments();
  }, [payments, searchQuery, statusFilter, dateFilter]);

  const loadPayments = async () => {
    if (!companyId) return;

    try {
      setLoading(true);
      const transactionsRef = collection(db, 'transactions');
      
      // Query transactions with M-Pesa payment details
      // Note: Firestore doesn't support != null queries directly, so we query all and filter
      const q = query(
        transactionsRef,
        where('companyId', '==', companyId),
        orderBy('createdAt', 'desc')
      );

      const snapshot = await getDocs(q);
      const transactions: SaleTransaction[] = [];

      snapshot.forEach((doc) => {
        const data = doc.data();
        // Filter for transactions with M-Pesa payment details
        if (data.paymentDetails?.mpesaCheckoutRequestID) {
          transactions.push({
            id: doc.id,
            ...data,
          } as SaleTransaction);
        }
      });

      // Already sorted by createdAt desc from query, but ensure it's correct
      transactions.sort((a, b) => {
        const aDate = a.createdAt?.toDate?.() || new Date(0);
        const bDate = b.createdAt?.toDate?.() || new Date(0);
        return bDate.getTime() - aDate.getTime();
      });

      setPayments(transactions);
    } catch (error) {
      console.error('Error loading M-Pesa payments:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterPayments = () => {
    let filtered = [...payments];

    // Status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter((payment) => {
        const status = payment.paymentDetails?.mpesaStatus || 'pending';
        return status === statusFilter;
      });
    }

    // Date filter
    if (dateFilter.from && dateFilter.to) {
      filtered = filtered.filter((payment) => {
        const paymentDate = payment.createdAt?.toDate?.() || new Date(0);
        const fromDate = new Date(dateFilter.from);
        const toDate = new Date(dateFilter.to);
        toDate.setHours(23, 59, 59, 999);
        return paymentDate >= fromDate && paymentDate <= toDate;
      });
    }

    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((payment) => {
        const receiptNumber = payment.paymentDetails?.mpesaReceiptNumber?.toLowerCase() || '';
        const checkoutID = payment.paymentDetails?.mpesaCheckoutRequestID?.toLowerCase() || '';
        const phoneNumber = payment.paymentDetails?.mpesaPhoneNumber?.toLowerCase() || '';
        const transactionNumber = payment.transactionNumber?.toLowerCase() || '';
        
        return (
          receiptNumber.includes(query) ||
          checkoutID.includes(query) ||
          phoneNumber.includes(query) ||
          transactionNumber.includes(query)
        );
      });
    }

    setFilteredPayments(filtered);
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">
            <CheckCircle className="w-3 h-3 mr-1" />
            Completed
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">
            <XCircle className="w-3 h-3 mr-1" />
            Failed
          </span>
        );
      case 'pending':
      default:
        return (
          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
            <Clock className="w-3 h-3 mr-1" />
            Pending
          </span>
        );
    }
  };

  const exportToCSV = () => {
    const headers = [
      'Transaction Number',
      'Date',
      'Amount',
      'Phone Number',
      'Receipt Number',
      'Status',
      'Checkout Request ID',
    ];

    const rows = filteredPayments.map((payment) => {
      const date = payment.createdAt?.toDate?.() 
        ? format(payment.createdAt.toDate(), 'yyyy-MM-dd HH:mm:ss')
        : 'N/A';
      
      return [
        payment.transactionNumber || 'N/A',
        date,
        formatCurrency(payment.total || 0),
        payment.paymentDetails?.mpesaPhoneNumber || 'N/A',
        payment.paymentDetails?.mpesaReceiptNumber || 'N/A',
        payment.paymentDetails?.mpesaStatus || 'pending',
        payment.paymentDetails?.mpesaCheckoutRequestID || 'N/A',
      ];
    });

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `mpesa-payments-${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <AdminGuard>
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading payment history...</p>
          </div>
        </div>
      </AdminGuard>
    );
  }

  const stats = {
    total: filteredPayments.length,
    completed: filteredPayments.filter((p) => p.paymentDetails?.mpesaStatus === 'completed').length,
    pending: filteredPayments.filter((p) => p.paymentDetails?.mpesaStatus === 'pending').length,
    failed: filteredPayments.filter((p) => p.paymentDetails?.mpesaStatus === 'failed').length,
    totalAmount: filteredPayments
      .filter((p) => p.paymentDetails?.mpesaStatus === 'completed')
      .reduce((sum, p) => sum + (p.total || 0), 0),
  };

  return (
    <AdminGuard>
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-6">
            <button
              onClick={() => router.back()}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4"
            >
              <ArrowLeft className="w-5 h-5" />
              Back
            </button>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">M-Pesa Payment History</h1>
                <p className="text-gray-600 mt-1">View and manage M-Pesa payment transactions</p>
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={exportToCSV}
                  variant="outline"
                  className="flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </Button>
                <Button
                  onClick={loadPayments}
                  variant="outline"
                  className="flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh
                </Button>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-6">
            <div className="bg-white rounded-lg shadow p-4">
              <div className="text-sm text-gray-600">Total Payments</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">{stats.total}</div>
            </div>
            <div className="bg-white rounded-lg shadow p-4">
              <div className="text-sm text-gray-600">Completed</div>
              <div className="text-2xl font-bold text-green-600 mt-1">{stats.completed}</div>
            </div>
            <div className="bg-white rounded-lg shadow p-4">
              <div className="text-sm text-gray-600">Pending</div>
              <div className="text-2xl font-bold text-yellow-600 mt-1">{stats.pending}</div>
            </div>
            <div className="bg-white rounded-lg shadow p-4">
              <div className="text-sm text-gray-600">Failed</div>
              <div className="text-2xl font-bold text-red-600 mt-1">{stats.failed}</div>
            </div>
            <div className="bg-white rounded-lg shadow p-4">
              <div className="text-sm text-gray-600">Total Amount</div>
              <div className="text-2xl font-bold text-blue-600 mt-1">{formatCurrency(stats.totalAmount)}</div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white rounded-lg shadow p-4 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Search */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Receipt, Phone, Transaction..."
                    className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Status Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as PaymentStatus)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="all">All Status</option>
                  <option value="completed">Completed</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </div>

              {/* Date From */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">From Date</label>
                <input
                  type="date"
                  value={dateFilter.from}
                  onChange={(e) => setDateFilter({ ...dateFilter, from: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Date To */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">To Date</label>
                <input
                  type="date"
                  value={dateFilter.to}
                  onChange={(e) => setDateFilter({ ...dateFilter, to: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Payments Table */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Transaction
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Amount
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Phone Number
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Receipt Number
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Checkout ID
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                        No M-Pesa payments found
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((payment) => {
                      const date = payment.createdAt?.toDate?.() 
                        ? format(payment.createdAt.toDate(), 'MMM dd, yyyy HH:mm')
                        : 'N/A';
                      
                      return (
                        <tr key={payment.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-medium text-gray-900">
                              {payment.transactionNumber || 'N/A'}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm text-gray-900">{date}</div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-semibold text-gray-900">
                              {formatCurrency(payment.total || 0)}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2 text-sm text-gray-900">
                              <Phone className="w-4 h-4 text-gray-400" />
                              {payment.paymentDetails?.mpesaPhoneNumber || 'N/A'}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2 text-sm text-gray-900">
                              <Receipt className="w-4 h-4 text-gray-400" />
                              {payment.paymentDetails?.mpesaReceiptNumber || 'N/A'}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            {getStatusBadge(payment.paymentDetails?.mpesaStatus)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-xs text-gray-500 font-mono">
                              {payment.paymentDetails?.mpesaCheckoutRequestID?.substring(0, 20)}...
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </AdminGuard>
  );
}

