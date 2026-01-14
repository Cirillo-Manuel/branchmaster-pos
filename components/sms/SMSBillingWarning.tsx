'use client';

import { useEffect, useState } from 'react';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { isSMSBillingActive, getSMSUsage } from '@/lib/services/sms-usage';
import { AlertTriangle, X } from 'lucide-react';
import { formatCurrency } from '@/lib/utils/format';

export default function SMSBillingWarning() {
  const { companyId } = useBranchFilter();
  const [showWarning, setShowWarning] = useState(false);
  const [warningType, setWarningType] = useState<'inactive' | 'low' | 'exceeded'>('inactive');
  const [usage, setUsage] = useState<{
    usedThisMonth: number;
    credits?: number;
    remaining?: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkBillingStatus = async () => {
      if (!companyId) {
        setLoading(false);
        return;
      }

      try {
        const isActive = await isSMSBillingActive(companyId);
        const usageData = await getSMSUsage(companyId);

        setUsage({
          usedThisMonth: usageData.usedThisMonth,
          credits: usageData.credits,
          remaining: usageData.remaining,
        });

        if (!isActive) {
          setWarningType('inactive');
          setShowWarning(true);
        } else if (usageData.isExceeded) {
          setWarningType('exceeded');
          setShowWarning(true);
        } else if (usageData.isLow) {
          setWarningType('low');
          setShowWarning(true);
        } else {
          setShowWarning(false);
        }
      } catch (error) {
        console.error('Error checking SMS billing status:', error);
      } finally {
        setLoading(false);
      }
    };

    checkBillingStatus();
    
    // Check every 5 minutes
    const interval = setInterval(checkBillingStatus, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [companyId]);

  if (loading || !showWarning) {
    return null;
  }

  const getWarningMessage = () => {
    switch (warningType) {
      case 'inactive':
        return {
          title: 'SMS Not Available',
          message: 'SMS notifications are not available. Upgrade to Basic, Professional, or Enterprise plan to get SMS credits, or check your subscription status.',
          action: 'View SMS Billing',
          href: '/dashboard/admin/sms-billing',
          bgColor: 'bg-red-50',
          borderColor: 'border-red-200',
          textColor: 'text-red-800',
        };
      case 'exceeded':
        return {
          title: 'SMS Credits Exceeded',
          message: `You have used all ${usage?.credits || 0} SMS credits for this month. Please top up to continue sending SMS.`,
          action: 'Manage SMS Billing',
          href: '/dashboard/admin/sms-billing',
          bgColor: 'bg-red-50',
          borderColor: 'border-red-200',
          textColor: 'text-red-800',
        };
      case 'low':
        return {
          title: 'Low SMS Credits',
          message: `You have ${usage?.remaining || 0} SMS credits remaining (${usage?.usedThisMonth || 0}/${usage?.credits || 0} used). Consider topping up soon.`,
          action: 'View SMS Billing',
          href: '/dashboard/admin/sms-billing',
          bgColor: 'bg-yellow-50',
          borderColor: 'border-yellow-200',
          textColor: 'text-yellow-800',
        };
    }
  };

  const warning = getWarningMessage();

  return (
    <div className={`${warning.bgColor} ${warning.borderColor} border-l-4 p-4 mb-4 rounded-r-lg`}>
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3 flex-1">
          <AlertTriangle className={`w-5 h-5 ${warning.textColor} mt-0.5 flex-shrink-0`} />
          <div className="flex-1">
            <h3 className={`font-semibold ${warning.textColor} mb-1`}>
              {warning.title}
            </h3>
            <p className={`text-sm ${warning.textColor} mb-2`}>
              {warning.message}
            </p>
            <a
              href={warning.href}
              className={`inline-flex items-center text-sm font-medium ${warning.textColor} hover:underline`}
            >
              {warning.action} →
            </a>
          </div>
        </div>
        <button
          onClick={() => setShowWarning(false)}
          className={`${warning.textColor} hover:opacity-70 ml-4`}
          aria-label="Dismiss warning"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

