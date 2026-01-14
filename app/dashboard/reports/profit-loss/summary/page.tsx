'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { generateProfitLossReport } from '@/lib/services/reports';
import { formatCurrency } from '@/lib/utils/format';
import { format, startOfDay, endOfDay, subDays } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import FeatureGuard from '@/components/subscription/FeatureGuard';
import { Download, FileBarChart } from 'lucide-react';

export default function ProfitLossSummaryPage() {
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
        const reportData = await generateProfitLossReport(companyId, branchId || undefined, start, end);
        setReport(reportData);
      } catch (error) {
        console.error('Error loading report:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadReport();
  }, [companyId, branchId, startDate, endDate]);

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="text-center py-12 text-gray-500">Loading report...</div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="p-6">
        <div className="text-center py-12 text-gray-500">No data available</div>
      </div>
    );
  }

  return (
    <FeatureGuard feature="advancedReports">
      <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Profit & Loss Report</h1>
          <p className="text-gray-600 mt-1">
            {format(new Date(startDate), 'MMM dd, yyyy')} - {format(new Date(endDate), 'MMM dd, yyyy')}
          </p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
          <Download className="w-4 h-4" />
          Export
        </button>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {/* Revenue */}
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Revenue</h2>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-600">Total Revenue</span>
              <span className="font-semibold text-gray-900">{formatCurrency(report.revenue.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Transactions</span>
              <span className="text-gray-900">{report.revenue.transactions}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Average Transaction</span>
              <span className="text-gray-900">{formatCurrency(report.revenue.averageTransaction)}</span>
            </div>
          </div>
        </div>

        {/* COGS */}
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Cost of Goods Sold</h2>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-600">Total COGS</span>
              <span className="font-semibold text-gray-900">{formatCurrency(report.cogs.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Purchase Bills</span>
              <span className="text-gray-900">{report.cogs.purchases}</span>
            </div>
          </div>
        </div>

        {/* Gross Profit */}
        <div className="bg-white border border-green-200 rounded-lg p-6 bg-green-50">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900">Gross Profit</h2>
            <span className="text-2xl font-bold text-green-700">{formatCurrency(report.grossProfit)}</span>
          </div>
        </div>

        {/* Expenses */}
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Expenses</h2>
          <div className="space-y-2 mb-4">
            <div className="flex justify-between">
              <span className="text-gray-600">Total Expenses</span>
              <span className="font-semibold text-gray-900">{formatCurrency(report.expenses.total)}</span>
            </div>
          </div>
          {Object.keys(report.expenses.byCategory || {}).length > 0 && (
            <div className="mt-4 pt-4 border-t border-gray-200">
              <h3 className="text-sm font-medium text-gray-700 mb-2">By Category</h3>
              {Object.entries(report.expenses.byCategory).map(([category, amount]: [string, any]) => (
                <div key={category} className="flex justify-between py-1">
                  <span className="text-gray-600">{category}</span>
                  <span className="text-gray-900">{formatCurrency(amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Net Profit */}
        <div className={`bg-white border rounded-lg p-6 ${report.netProfit >= 0 ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900">Net Profit</h2>
            <div className="text-right">
              <span className={`text-2xl font-bold ${report.netProfit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                {formatCurrency(report.netProfit)}
              </span>
              <p className="text-sm text-gray-600 mt-1">
                Margin: {report.profitMargin.toFixed(2)}%
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
    </FeatureGuard>
  );
}

