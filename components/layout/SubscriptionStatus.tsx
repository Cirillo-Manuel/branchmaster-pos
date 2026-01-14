'use client';

import { useState, useEffect, memo } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth-store';
import { getSubscription, getUsageStats } from '@/lib/services/subscription';
import { Subscription, SubscriptionPlan, SubscriptionStatus as SubStatus } from '@/types';
import { SUBSCRIPTION_PLANS } from '@/lib/utils/constants';
import { 
  CreditCard, 
  CheckCircle, 
  AlertCircle, 
  XCircle,
  Building2,
  Users,
  ChevronDown,
  ChevronUp,
  Crown,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { format } from 'date-fns';

interface SubscriptionStatusProps {
  isCollapsed?: boolean;
}

function SubscriptionStatus({ isCollapsed = false }: SubscriptionStatusProps) {
  const { userProfile } = useAuthStore();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [usageStats, setUsageStats] = useState<{
    branchCount: number;
    userCount: number;
    maxBranches: number;
    maxUsers: number;
    canAddBranch: boolean;
    canAddUser: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(!isCollapsed);

  useEffect(() => {
    if (userProfile?.companyId) {
      loadSubscriptionData();
    }
  }, [userProfile?.companyId]);

  useEffect(() => {
    // Auto-expand when sidebar is expanded
    if (!isCollapsed && !expanded) {
      setExpanded(true);
    }
  }, [isCollapsed]);

  const loadSubscriptionData = async () => {
    if (!userProfile?.companyId) return;
    
    try {
      setLoading(true);
      const [subData, stats] = await Promise.all([
        getSubscription(userProfile.companyId),
        getUsageStats(userProfile.companyId),
      ]);
      
      setSubscription(subData);
      setUsageStats(stats);
    } catch (error) {
      console.error('Error loading subscription data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    if (isCollapsed) {
      return (
        <div className="border-t border-gray-200 mt-2">
          <div className="flex justify-center py-2">
            <CreditCard className="w-5 h-5 text-gray-400" />
          </div>
        </div>
      );
    }
    return (
      <div className="border-t border-gray-200 mt-2 px-3 py-2 text-xs text-gray-500">
        Loading subscription...
      </div>
    );
  }

  // If no subscription exists, show a message or default to free plan
  if (!subscription) {
    if (isCollapsed) {
      return (
        <div className="border-t border-gray-200 mt-2">
          <Link
            href="/dashboard/admin/billing"
            className="flex justify-center py-2 px-2 rounded-lg hover:bg-gray-100 transition-colors touch-manipulation"
            style={{ minHeight: '44px' }}
            title="No subscription"
          >
            <CreditCard className="w-5 h-5 text-gray-400" />
          </Link>
        </div>
      );
    }
    return (
      <div className="border-t border-gray-200 mt-2">
        <Link
          href="/dashboard/admin/billing"
          className="block px-3 py-2.5 hover:bg-gray-50 transition-colors touch-manipulation"
          style={{ minHeight: '44px' }}
        >
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-gray-400" />
            <span className="text-xs font-medium text-gray-600">No subscription</span>
          </div>
        </Link>
      </div>
    );
  }

  // Ensure usageStats exists
  if (!usageStats) {
    return null;
  }

  const planKey = subscription.plan.toUpperCase() as keyof typeof SUBSCRIPTION_PLANS;
  const planDetails = SUBSCRIPTION_PLANS[planKey] || SUBSCRIPTION_PLANS.FREE;
  const planName = planDetails.name;

  const getStatusConfig = (status: SubStatus) => {
    const configs: Record<SubStatus, { label: string; className: string; icon: typeof CheckCircle }> = {
      [SubStatus.ACTIVE]: { label: 'Active', className: 'bg-green-100 text-green-700', icon: CheckCircle },
      [SubStatus.TRIALING]: { label: 'Trial', className: 'bg-blue-100 text-blue-700', icon: CheckCircle },
      [SubStatus.PAST_DUE]: { label: 'Past Due', className: 'bg-yellow-100 text-yellow-700', icon: AlertCircle },
      [SubStatus.CANCELED]: { label: 'Canceled', className: 'bg-gray-100 text-gray-700', icon: XCircle },
      [SubStatus.UNPAID]: { label: 'Unpaid', className: 'bg-red-100 text-red-700', icon: XCircle },
    };
    return configs[status] || configs[SubStatus.ACTIVE];
  };

  const statusConfig = getStatusConfig(subscription.status);
  const StatusIcon = statusConfig.icon;

  const branchUsage = usageStats.maxBranches === Infinity 
    ? `${usageStats.branchCount} / Unlimited`
    : `${usageStats.branchCount} / ${usageStats.maxBranches}`;
  
  const userUsage = usageStats.maxUsers === Infinity
    ? `${usageStats.userCount} / Unlimited`
    : `${usageStats.userCount} / ${usageStats.maxUsers}`;

  const branchPercentage = usageStats.maxBranches === Infinity 
    ? 0 
    : Math.min((usageStats.branchCount / usageStats.maxBranches) * 100, 100);
  
  const userPercentage = usageStats.maxUsers === Infinity
    ? 0
    : Math.min((usageStats.userCount / usageStats.maxUsers) * 100, 100);

  if (isCollapsed) {
    return (
      <Link
        href="/dashboard/admin/billing"
        className="flex justify-center py-2 px-2 rounded-lg hover:bg-gray-100 transition-colors touch-manipulation"
        style={{ minHeight: '44px' }}
        title={`${planName} - ${statusConfig.label}`}
      >
        <Crown className="w-5 h-5 text-yellow-600" />
      </Link>
    );
  }

  return (
    <div className="border-t border-gray-200 mt-2">
      <Link
        href="/dashboard/admin/billing"
        className="block px-3 py-2.5 hover:bg-gray-50 transition-colors touch-manipulation"
        style={{ minHeight: '44px' }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-gray-600" />
            <span className="text-xs font-semibold text-gray-700">Subscription</span>
          </div>
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setExpanded(!expanded);
            }}
            className="p-1 rounded hover:bg-gray-200 transition-colors"
          >
            {expanded ? (
              <ChevronUp className="w-3 h-3 text-gray-600" />
            ) : (
              <ChevronDown className="w-3 h-3 text-gray-600" />
            )}
          </button>
        </div>

        {expanded && (
          <div className="space-y-2 mt-2">
            {/* Plan Name and Status */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {subscription.plan === SubscriptionPlan.ENTERPRISE && (
                  <Crown className="w-3 h-3 text-yellow-600" />
                )}
                <span className="text-xs font-medium text-gray-900">{planName}</span>
              </div>
              <span className={cn(
                'px-1.5 py-0.5 rounded text-[10px] font-medium flex items-center gap-0.5',
                statusConfig.className
              )}>
                <StatusIcon className="w-2.5 h-2.5" />
                {statusConfig.label}
              </span>
            </div>

            {/* Branch Usage */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <div className="flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-gray-500" />
                  <span className="text-gray-600">Branches</span>
                </div>
                <span className={cn(
                  'font-medium',
                  usageStats.branchCount >= usageStats.maxBranches && usageStats.maxBranches !== Infinity
                    ? 'text-red-600'
                    : 'text-gray-700'
                )}>
                  {branchUsage}
                </span>
              </div>
              {usageStats.maxBranches !== Infinity && (
                <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all',
                      branchPercentage >= 100 ? 'bg-red-500' : branchPercentage >= 80 ? 'bg-yellow-500' : 'bg-green-500'
                    )}
                    style={{ width: `${branchPercentage}%` }}
                  />
                </div>
              )}
            </div>

            {/* User Usage */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <div className="flex items-center gap-1">
                  <Users className="w-3 h-3 text-gray-500" />
                  <span className="text-gray-600">Users</span>
                </div>
                <span className={cn(
                  'font-medium',
                  usageStats.userCount >= usageStats.maxUsers && usageStats.maxUsers !== Infinity
                    ? 'text-red-600'
                    : 'text-gray-700'
                )}>
                  {userUsage}
                </span>
              </div>
              {usageStats.maxUsers !== Infinity && (
                <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all',
                      userPercentage >= 100 ? 'bg-red-500' : userPercentage >= 80 ? 'bg-yellow-500' : 'bg-green-500'
                    )}
                    style={{ width: `${userPercentage}%` }}
                  />
                </div>
              )}
            </div>

            {/* Period End Date */}
            {subscription.status === SubStatus.ACTIVE || subscription.status === SubStatus.TRIALING ? (
              <div className="text-[10px] text-gray-500 pt-1 border-t border-gray-100">
                {subscription.status === SubStatus.TRIALING ? 'Trial ends' : 'Renews'} {format(
                  subscription.currentPeriodEnd.toDate(),
                  'MMM d, yyyy'
                )}
              </div>
            ) : null}
          </div>
        )}
      </Link>
    </div>
  );
}

export default memo(SubscriptionStatus);
