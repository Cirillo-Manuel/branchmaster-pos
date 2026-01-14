import { Timestamp } from 'firebase/firestore';
import { getPayIns } from './pay-ins';
import { getPayOuts } from './pay-outs';
import { getAccounts } from './accounts';
import { PayIn, PayOut, CashflowEntry, Account } from '@/types';

/**
 * Get cashflow entries for a period
 */
export const getCashflow = async (
  companyId: string,
  branchId?: string,
  accountId?: string,
  startDate: Date = new Date(new Date().setDate(new Date().getDate() - 30)),
  endDate: Date = new Date()
): Promise<CashflowEntry[]> => {
  try {
    const [payIns, payOuts] = await Promise.all([
      getPayIns(companyId, branchId, accountId, startDate, endDate, 1000),
      getPayOuts(companyId, branchId, accountId, undefined, startDate, endDate, 1000),
    ]);

    // Group by date
    const entriesMap = new Map<string, CashflowEntry>();

    // Process pay-ins
    payIns.forEach((payIn) => {
      const dateKey = payIn.date.toDate().toISOString().split('T')[0];
      const entry = entriesMap.get(dateKey) || {
        date: Timestamp.fromDate(new Date(dateKey)),
        payIns: 0,
        payOuts: 0,
        netFlow: 0,
        balance: 0,
      };
      entry.payIns += payIn.amount;
      entriesMap.set(dateKey, entry);
    });

    // Process pay-outs
    payOuts.forEach((payOut) => {
      const dateKey = payOut.date.toDate().toISOString().split('T')[0];
      const entry = entriesMap.get(dateKey) || {
        date: Timestamp.fromDate(new Date(dateKey)),
        payIns: 0,
        payOuts: 0,
        netFlow: 0,
        balance: 0,
      };
      entry.payOuts += payOut.amount;
      entriesMap.set(dateKey, entry);
    });

    // Calculate net flow and balance
    let runningBalance = 0;
    const entries: CashflowEntry[] = Array.from(entriesMap.values())
      .map((entry) => {
        entry.netFlow = entry.payIns - entry.payOuts;
        runningBalance += entry.netFlow;
        entry.balance = runningBalance;
        return entry;
      })
      .sort((a, b) => a.date.toMillis() - b.date.toMillis());

    return entries;
  } catch (error) {
    console.error('Error getting cashflow:', error);
    return [];
  }
};

/**
 * Get cashflow summary
 */
export const getCashflowSummary = async (
  companyId: string,
  branchId?: string,
  accountId?: string,
  startDate?: Date,
  endDate?: Date
): Promise<{
  totalPayIns: number;
  totalPayOuts: number;
  netFlow: number;
  startingBalance: number;
  endingBalance: number;
}> => {
  try {
    const dateRange = {
      start: startDate || new Date(new Date().setDate(new Date().getDate() - 30)),
      end: endDate || new Date(),
    };

    const [payIns, payOuts, accounts] = await Promise.all([
      getPayIns(companyId, branchId, accountId, dateRange.start, dateRange.end, 1000),
      getPayOuts(companyId, branchId, accountId, undefined, dateRange.start, dateRange.end, 1000),
      accountId ? [] : getAccounts(companyId, branchId),
    ]);

    const totalPayIns = payIns.reduce((sum, payIn) => sum + payIn.amount, 0);
    const totalPayOuts = payOuts.reduce((sum, payOut) => sum + payOut.amount, 0);
    const netFlow = totalPayIns - totalPayOuts;

    // Calculate starting balance (sum of all account balances before period)
    let startingBalance = 0;
    if (accountId) {
      // For single account, we'd need to calculate balance before start date
      // This is simplified - in production, you'd query historical balances
      const account = accounts.find((a) => a.id === accountId);
      if (account) {
        startingBalance = account.currentBalance - netFlow;
      }
    } else {
      // Sum all account balances
      startingBalance = accounts.reduce((sum, acc) => {
        // Simplified calculation
        return sum + (acc.currentBalance - netFlow);
      }, 0);
    }

    const endingBalance = startingBalance + netFlow;

    return {
      totalPayIns,
      totalPayOuts,
      netFlow,
      startingBalance,
      endingBalance,
    };
  } catch (error) {
    console.error('Error getting cashflow summary:', error);
    return {
      totalPayIns: 0,
      totalPayOuts: 0,
      netFlow: 0,
      startingBalance: 0,
      endingBalance: 0,
    };
  }
};


