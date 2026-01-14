'use client';

import { useEffect, useState } from 'react';
import { generateTaxReport } from '@/lib/services/reports';
import { formatCurrency } from '@/lib/utils/format';
import { format, startOfDay, endOfDay, subDays } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { FileText, Download, DollarSign, TrendingUp, TrendingDown } from 'lucide-react';

export default function TaxReportsPage() {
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
        const reportData = await generateTaxReport(companyId, branchId || undefined, start, end);
        setReport(reportData);
      } catch (error) {
        console.error('Error loading tax report:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadReport();
  }, [companyId, branchId, startDate, endDate]);

  return (
    <div className="h-full w-full overflow-y-auto">
      <div className="w-full p-4 sm:p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Tax Report</h1>
            <p className="text-gray-600 mt-1">
              {format(new Date(startDate), 'MMM dd, yyyy')} - {format(new Date(endDate), 'MMM dd, yyyy')}
            </p>
          </div>
          <div className="flex gap-2">
            <button className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
              <Download className="w-4 h-4" />
              Export
            </button>
          </div>
        </div>

        <div className="space-y-6">
          {/* Filters */}
          <div className="bg-white border border-gray-200 rounded-lg p-4">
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

          {isLoading ? (
            <div className="p-6">
              <div className="text-center py-12 text-gray-500">Loading report...</div>
            </div>
          ) : report ? (
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white border border-gray-200 rounded-lg p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Sales Tax Collected</p>
                      <p className="text-2xl font-bold text-green-600">{formatCurrency(report.salesTax)}</p>
                    </div>
                    <TrendingUp className="w-8 h-8 text-green-500" />
                  </div>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Purchase Tax Paid</p>
                      <p className="text-2xl font-bold text-orange-600">{formatCurrency(report.purchaseTax)}</p>
                    </div>
                    <TrendingDown className="w-8 h-8 text-orange-500" />
                  </div>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Net Tax Payable</p>
                      <p className={`text-2xl font-bold ${report.netTaxPayable >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {formatCurrency(Math.abs(report.netTaxPayable))}
                      </p>
                    </div>
                    <DollarSign className={`w-8 h-8 ${report.netTaxPayable >= 0 ? 'text-red-500' : 'text-green-500'}`} />
                  </div>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Total Transactions</p>
                      <p className="text-2xl font-bold text-gray-900">
                        {report.salesTransactions + report.purchaseBills}
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        {report.salesTransactions} sales, {report.purchaseBills} purchases
                      </p>
                    </div>
                    <FileText className="w-8 h-8 text-blue-500" />
                  </div>
                </div>
              </div>

              {/* Tax Breakdown */}
              <div className="bg-white border border-gray-200 rounded-lg p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Tax Summary</h2>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="font-medium text-gray-900">Sales Tax Collected (Output VAT)</span>
                      <span className="font-medium text-green-600">{formatCurrency(report.salesTax)}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b pl-4">
                      <span className="text-sm text-gray-600">From {report.salesTransactions} sales transactions</span>
                      <span className="text-sm text-gray-600">{formatCurrency(report.salesTax)}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="font-medium text-gray-900">Purchase Tax Paid (Input VAT)</span>
                      <span className="font-medium text-orange-600">-{formatCurrency(report.purchaseTax)}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b pl-4">
                      <span className="text-sm text-gray-600">From {report.purchaseBills} purchase bills</span>
                      <span className="text-sm text-gray-600">{formatCurrency(report.purchaseTax)}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-t-2 border-gray-300 pt-4">
                      <span className="font-bold text-lg text-gray-900">Net Tax Payable to KRA</span>
                      <span className={`font-bold text-lg ${report.netTaxPayable >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {report.netTaxPayable >= 0 ? formatCurrency(report.netTaxPayable) : `Refund: ${formatCurrency(Math.abs(report.netTaxPayable))}`}
                      </span>
                    </div>
                  </div>
                </div>
            </>
          ) : (
            <div className="p-6">
              <div className="text-center py-12 text-gray-500">No data available</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


