'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { getCashflow, getCashflowSummary } from '@/lib/services/cashflow';
import { useHeader } from '@/components/layout/HeaderContext';
import { getAccounts } from '@/lib/services/accounts';
import { formatCurrency } from '@/lib/utils/format';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { TrendingUp, TrendingDown, DollarSign, Calendar } from 'lucide-react';
import { CashflowEntry } from '@/types';

export default function CashflowPage() {
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  const { setTitle } = useHeader();
  const [cashflow, setCashflow] = useState<CashflowEntry[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    totalPayIns: 0,
    totalPayOuts: 0,
    netFlow: 0,
    startingBalance: 0,
    endingBalance: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('all');
  const [dateRange, setDateRange] = useState({
    start: subDays(new Date(), 30),
    end: new Date(),
  });

  // Load data
  useEffect(() => {
    const loadData = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const [cashflowData, accountsData, summaryData] = await Promise.all([
          getCashflow(
            companyId,
            branchId || undefined,
            selectedAccountId === 'all' ? undefined : selectedAccountId,
            dateRange.start,
            dateRange.end
          ),
          getAccounts(companyId, branchId || undefined),
          getCashflowSummary(
            companyId,
            branchId || undefined,
            selectedAccountId === 'all' ? undefined : selectedAccountId,
            dateRange.start,
            dateRange.end
          ),
        ]);

        setCashflow(cashflowData);
        setAccounts(accountsData);
        setSummary(summaryData);
      } catch (error) {
        console.error('Error loading cashflow:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [companyId, branchId, selectedAccountId, dateRange]);

  // Set header title
  useEffect(() => {
    setTitle('Cashflow');
    return () => {
      setTitle(null);
    };
  }, [setTitle]);

  const handleDateRangeChange = (type: 'start' | 'end', value: string) => {
    const date = new Date(value);
    setDateRange((prev) => ({
      ...prev,
      [type]: type === 'start' ? startOfDay(date) : endOfDay(date),
    }));
  };

  return (
    <div className="py-4 sm:py-6 px-3 sm:px-4 md:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto space-y-6">
            {/* Filters */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Account</label>
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="all">All Accounts</option>
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
                  <input
                    type="date"
                    value={format(dateRange.start, 'yyyy-MM-dd')}
                    onChange={(e) => handleDateRangeChange('start', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
                  <input
                    type="date"
                    value={format(dateRange.end, 'yyyy-MM-dd')}
                    onChange={(e) => handleDateRangeChange('end', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Total Pay Ins</p>
                    <p className="text-2xl font-bold text-green-600">{formatCurrency(summary.totalPayIns)}</p>
                  </div>
                  <TrendingUp className="w-8 h-8 text-green-500" />
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Total Pay Outs</p>
                    <p className="text-2xl font-bold text-red-600">{formatCurrency(summary.totalPayOuts)}</p>
                  </div>
                  <TrendingDown className="w-8 h-8 text-red-500" />
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Net Flow</p>
                    <p
                      className={`text-2xl font-bold ${
                        summary.netFlow >= 0 ? 'text-green-600' : 'text-red-600'
                      }`}
                    >
                      {formatCurrency(summary.netFlow)}
                    </p>
                  </div>
                  <DollarSign className={`w-8 h-8 ${summary.netFlow >= 0 ? 'text-green-500' : 'text-red-500'}`} />
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Starting Balance</p>
                    <p className="text-2xl font-bold text-gray-900">{formatCurrency(summary.startingBalance)}</p>
                  </div>
                  <Calendar className="w-8 h-8 text-gray-400" />
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Ending Balance</p>
                    <p className="text-2xl font-bold text-gray-900">{formatCurrency(summary.endingBalance)}</p>
                  </div>
                  <DollarSign className="w-8 h-8 text-blue-500" />
                </div>
              </div>
            </div>

            {/* Cashflow Table */}
            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : cashflow.length === 0 ? (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
                <DollarSign className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No cashflow data</h3>
                <p className="text-gray-500">No transactions found for the selected period</p>
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Date
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Pay Ins
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Pay Outs
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Net Flow
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Running Balance
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {cashflow.map((entry, index) => (
                        <tr key={index} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {format(entry.date.toDate(), 'MMM dd, yyyy')}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-green-600">
                            {formatCurrency(entry.payIns)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-red-600">
                            {formatCurrency(entry.payOuts)}
                          </td>
                          <td
                            className={`px-6 py-4 whitespace-nowrap text-right text-sm font-medium ${
                              entry.netFlow >= 0 ? 'text-green-600' : 'text-red-600'
                            }`}
                          >
                            {formatCurrency(entry.netFlow)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-bold text-gray-900">
                            {formatCurrency(entry.balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
    </div>
  );
}


