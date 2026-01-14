'use client';

import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  iconColor?: string;
  subtitle?: string;
  trend?: {
    value: number;
    isPositive: boolean;
  };
}

export default function MetricCard({
  title,
  value,
  icon: Icon,
  iconColor = 'text-[#2563EB]',
  subtitle,
  trend,
}: MetricCardProps) {
  return (
    <div className="bg-white rounded-lg border border-[#E5E7EB] p-4 hover:border-[#2563EB] transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-[#475569] mb-2">{title}</p>
          <div className="flex items-baseline gap-2 flex-wrap">
            <p className="text-2xl font-bold text-[#0F172A]">{value}</p>
            {trend && (
              <span
                className={`text-sm font-semibold ${
                  trend.isPositive ? 'text-[#16A34A]' : 'text-[#DC2626]'
                }`}
              >
                {trend.isPositive ? '+' : ''}
                {trend.value}%
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-[#94A3B8] mt-2">{subtitle}</p>
          )}
        </div>
        <div className={`p-3 rounded-lg bg-[#F8FAFC] ${iconColor} ml-4 flex-shrink-0`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}

