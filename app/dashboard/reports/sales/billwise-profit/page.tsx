'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { generateBillwiseProfitReport } from '@/lib/services/reports';
import { formatCurrency } from '@/lib/utils/format';
import { format, startOfDay, endOfDay, subDays } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import FeatureGuard from '@/components/subscription/FeatureGuard';
import { TrendingUp, Download, DollarSign, FileText, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import Button from '@/components/ui/button';
import { Timestamp } from 'firebase/firestore';

export default function BillwiseProfitPage() {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const [report, setReport] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [startDate, setStartDate] = useState(subDays(new Date(), 30).toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);

  useEffect(() => {
    const loadReport = async () => {
      if (!companyId) return;

      setIsLoading(true);
      try {
        const start = startOfDay(new Date(startDate));
        const end = endOfDay(new Date(endDate));
        const reportData = await generateBillwiseProfitReport(
          companyId,
          branchId || undefined,
          start,
          end
        );
        setReport(reportData);
      } catch (error) {
        console.error('Error loading billwise profit report:', error);
        alert('Failed to load billwise profit report. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    loadReport();
  }, [companyId, branchId, startDate, endDate]);

  const handleExport = () => {
    // TODO: Implement export functionality
    alert('Export functionality coming soon!');
  };

  return (
    <FeatureGuard feature="advancedReports">
      <div className="h-full w-full overflow-y-auto">
        <div className="w-full p-4 sm:p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Billwise Profit Report</h1>
          <p className="text-gray-600 mt-1">
            {format(new Date(startDate), 'MMM dd, yyyy')} - {format(new Date(endDate), 'MMM dd, yyyy')}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleExport}
            className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            <Download className="w-4 h-4" />
            Export
          </button>
        </div>
      </div>

      <div className="space-y-6">
        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : report ? (
              <>
                {/* Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600">Total Revenue</p>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                          {formatCurrency(report.summary.totalRevenue)}
                        </p>
                      </div>
                      <DollarSign className="w-8 h-8 text-green-600" />
                    </div>
                  </div>
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600">Total Cost</p>
                        <p className="text-2xl font-bold text-gray-900 mt-1">
                          {formatCurrency(report.summary.totalCost)}
                        </p>
                      </div>
                      <FileText className="w-8 h-8 text-orange-600" />
                    </div>
                  </div>
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600">Total Profit</p>
                        <p className={`text-2xl font-bold mt-1 ${
                          report.summary.totalProfit >= 0 ? 'text-green-600' : 'text-red-600'
                        }`}>
                          {formatCurrency(report.summary.totalProfit)}
                        </p>
                      </div>
                      {report.summary.totalProfit >= 0 ? (
                        <ArrowUpRight className="w-8 h-8 text-green-600" />
                      ) : (
                        <ArrowDownRight className="w-8 h-8 text-red-600" />
                      )}
                    </div>
                  </div>
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600">Avg Profit Margin</p>
                        <p className={`text-2xl font-bold mt-1 ${
                          report.summary.averageProfitMargin >= 0 ? 'text-green-600' : 'text-red-600'
                        }`}>
                          {report.summary.averageProfitMargin.toFixed(2)}%
                        </p>
                      </div>
                      <TrendingUp className="w-8 h-8 text-blue-600" />
                    </div>
                  </div>
                </div>

                {/* Bills Table */}
                <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                  <div className="p-4 sm:p-6 border-b border-gray-200">
                    <h2 className="text-lg font-semibold text-gray-900">
                      Profit by Invoice ({report.summary.totalBills} bills)
                    </h2>
                  </div>
                  <div className="overflow-x-auto -mx-4 sm:mx-0">
                    <div className="inline-block min-w-full align-middle sm:px-0">
                      <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Invoice #
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Date
                          </th>
                          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Revenue
                          </th>
                          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Cost
                          </th>
                          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Profit
                          </th>
                          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Margin %
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Payment
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {report.bills.map((bill: any) => {
                          const billDate = bill.date instanceof Timestamp
                            ? bill.date.toDate()
                            : new Date(bill.date);
                          
                          return (
                            <tr key={bill.transactionId} className="hover:bg-gray-50">
                              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                                {bill.transactionNumber}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {format(billDate, 'dd/MM/yyyy')}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-900">
                                {formatCurrency(bill.revenue)}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-gray-500">
                                {formatCurrency(bill.cost)}
                              </td>
                              <td className={`px-6 py-4 whitespace-nowrap text-sm text-right font-medium ${
                                bill.profit >= 0 ? 'text-green-600' : 'text-red-600'
                              }`}>
                                {formatCurrency(bill.profit)}
                              </td>
                              <td className={`px-6 py-4 whitespace-nowrap text-sm text-right font-medium ${
                                bill.profitMargin >= 0 ? 'text-green-600' : 'text-red-600'
                              }`}>
                                {bill.profitMargin.toFixed(2)}%
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 capitalize">
                                {bill.paymentMethod?.replace('_', ' ') || 'N/A'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      {report.bills.length === 0 && (
                        <tbody>
                          <tr>
                            <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                              No bills found for the selected period
                            </td>
                          </tr>
                        </tbody>
                      )}
                    </table>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                <p className="text-gray-500">No data available</p>
              </div>
            )}
      </div>
        </div>
      </div>
    </FeatureGuard>
  );
}

