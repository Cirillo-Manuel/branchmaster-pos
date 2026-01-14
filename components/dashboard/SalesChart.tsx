'use client';

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { formatCurrency } from '@/lib/utils/format';

interface SalesData {
  date: string;
  sales: number;
  transactions: number;
}

interface SalesChartProps {
  data: SalesData[];
}

export default function SalesChart({ data }: SalesChartProps) {
  return (
    <div className="bg-white rounded-lg border border-[#E5E7EB] p-6">
      <h3 className="text-base font-semibold text-[#0F172A] mb-4">
        Sales Fluctuation This Month
      </h3>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
          <XAxis
            dataKey="date"
            stroke="#94A3B8"
            style={{ fontSize: '12px' }}
          />
          <YAxis
            stroke="#94A3B8"
            style={{ fontSize: '12px' }}
            tickFormatter={(value) => `KSh ${(value / 1000).toFixed(0)}k`}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'white',
              border: '1px solid #E5E7EB',
              borderRadius: '6px',
            }}
            formatter={(value: number | undefined, name: string | undefined) => {
              if (name === 'sales') {
                return [formatCurrency(value ?? 0), 'Sales'];
              }
              return [value ?? 0, 'Transactions'];
            }}
          />
          <Legend />
          <Line
            type="monotone"
            dataKey="sales"
            stroke="#2563EB"
            strokeWidth={2}
            dot={{ fill: '#2563EB', r: 3 }}
            activeDot={{ r: 5 }}
            name="Sales (KES)"
          />
          <Line
            type="monotone"
            dataKey="transactions"
            stroke="#16A34A"
            strokeWidth={2}
            dot={{ fill: '#16A34A', r: 3 }}
            activeDot={{ r: 5 }}
            name="Transactions"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

