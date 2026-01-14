'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getSubscription, updateSubscriptionPlan, getUsageStats, updatePaymentMethod, createInitialSubscription } from '@/lib/services/subscription';
import { createCustomSubscription } from '@/lib/services/custom-subscription';
import { getBillingHistory } from '@/lib/services/billing';
import { BillingHistory } from '@/types';
import { Subscription, SubscriptionPlan, SubscriptionStatus } from '@/types';
import { SUBSCRIPTION_PLANS } from '@/lib/utils/constants';
import CustomSubscriptionBuilder from '@/components/subscription/CustomSubscriptionBuilder';
import { CustomSubscriptionConfig } from '@/lib/utils/custom-subscription-pricing';
import Button from '@/components/ui/button';
import AdminGuard from '@/components/admin/AdminGuard';
import { 
  CreditCard, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  Calendar,
  Users,
  Building2,
  TrendingUp,
  FileText,
  ArrowUpCircle,
  ArrowDownCircle
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import PaymentButton from '@/components/billing/PaymentButton';

export default function BillingPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [usageStats, setUsageStats] = useState<{
    branchCount: number;
    userCount: number;
    maxBranches: number;
    maxUsers: number;
    canAddBranch: boolean;
    canAddUser: boolean;
  } | null>(null);
  const [billingHistory, setBillingHistory] = useState<BillingHistory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [updatingPaymentMethod, setUpdatingPaymentMethod] = useState(false);
  const [creatingSubscription, setCreatingSubscription] = useState(false);
  const [showCustomBuilder, setShowCustomBuilder] = useState(false);

  useEffect(() => {
    if (companyId) {
      // Wrap in error handler to prevent unhandled promise rejections
      loadBillingData().catch((err) => {
        console.error('Error loading billing data:', err);
        setError(err.message || 'Failed to load billing data');
      });
    }
  }, [companyId]);

  const loadBillingData = async () => {
    if (!companyId) return;
    
    try {
      setLoading(true);
      const [subData, stats, history] = await Promise.all([
        getSubscription(companyId),
        getUsageStats(companyId),
        getBillingHistory(companyId, 20),
      ]);
      
      setSubscription(subData);
      setUsageStats(stats);
      setBillingHistory(history);
    } catch (err: any) {
      setError(err.message || 'Failed to load billing data');
    } finally {
      setLoading(false);
    }
  };

  const getPlanOrder = (plan: SubscriptionPlan): number => {
    const order: Record<SubscriptionPlan, number> = {
      [SubscriptionPlan.FREE]: 0,
      [SubscriptionPlan.BASIC]: 1,
      [SubscriptionPlan.PROFESSIONAL]: 2,
      [SubscriptionPlan.ENTERPRISE]: 3,
      [SubscriptionPlan.CUSTOM]: 4, // Custom plans are treated as highest tier
    };
    return order[plan] ?? 0;
  };

  const handlePlanChange = async (newPlan: SubscriptionPlan) => {
    if (!companyId || !subscription) return;
    
    if (newPlan === subscription.plan) {
      return; // Already on this plan
    }

    const isUpgrade = getPlanOrder(newPlan) > getPlanOrder(subscription.plan);
    const planName = Object.entries(SubscriptionPlan).find(([_, value]) => value === newPlan)?.[0] || newPlan;

    if (!confirm(`Are you sure you want to ${isUpgrade ? 'upgrade' : 'downgrade'} to ${planName} plan?`)) {
      return;
    }

    try {
      setUpdating(true);
      setError(null);
      
      await updateSubscriptionPlan(companyId, newPlan);
      
      // Reload data
      await loadBillingData();
      
      const planName = Object.entries(SubscriptionPlan).find(([_, value]) => value === newPlan)?.[0] || newPlan;
      const isUpgrade = getPlanOrder(newPlan) > getPlanOrder(subscription.plan);
      alert(`Successfully ${isUpgrade ? 'upgraded' : 'downgraded'} to ${planName} plan!`);
    } catch (err: any) {
      setError(err.message || 'Failed to update subscription plan');
    } finally {
      setUpdating(false);
    }
  };

  const handlePaymentMethodChange = async (newMethod: 'card' | 'bank_transfer') => {
    if (!companyId || !subscription) return;
    
    if (newMethod === subscription.billing.paymentMethod) {
      return; // Already using this method
    }

    try {
      setUpdatingPaymentMethod(true);
      setError(null);
      
      await updatePaymentMethod(companyId, newMethod);
      
      // Reload data
      await loadBillingData();
      
      alert('Payment method updated successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to update payment method');
    } finally {
      setUpdatingPaymentMethod(false);
    }
  };

  const handleCreateSubscription = async (plan: SubscriptionPlan) => {
    if (!companyId) return;

    // If custom plan, show builder instead
    if (plan === SubscriptionPlan.CUSTOM) {
      setShowCustomBuilder(true);
      return;
    }

    const planName = Object.entries(SubscriptionPlan).find(([_, value]) => value === plan)?.[0] || plan;
    
    if (!confirm(`Are you sure you want to subscribe to the ${planName} plan?`)) {
      return;
    }

    try {
      setCreatingSubscription(true);
      setError(null);
      
      // Create initial subscription (FREE plan)
      await createInitialSubscription(companyId);
      
      // If user selected a different plan, upgrade it
      if (plan !== SubscriptionPlan.FREE) {
        await updateSubscriptionPlan(companyId, plan);
      }
      
      // Reload data
      await loadBillingData();
      
      alert(`Successfully subscribed to ${planName} plan!`);
    } catch (err: any) {
      setError(err.message || 'Failed to create subscription');
    } finally {
      setCreatingSubscription(false);
    }
  };

  const handleCustomSubscribe = async (config: CustomSubscriptionConfig, paymentMethod: 'card' | 'bank_transfer') => {
    if (!companyId) return;

    try {
      setCreatingSubscription(true);
      setError(null);
      
      await createCustomSubscription(companyId, config, paymentMethod);
      
      // Reload data
      await loadBillingData();
      setShowCustomBuilder(false);
      
      alert('Successfully subscribed to Self Build Up plan!');
    } catch (err: any) {
      setError(err.message || 'Failed to create custom subscription');
    } finally {
      setCreatingSubscription(false);
    }
  };

  const getStatusBadge = (status: SubscriptionStatus) => {
    const statusConfig: Record<SubscriptionStatus, { color: string; icon: any; text: string }> = {
      [SubscriptionStatus.ACTIVE]: { color: 'bg-green-100 text-green-800', icon: CheckCircle, text: 'Active' },
      [SubscriptionStatus.TRIALING]: { color: 'bg-blue-100 text-blue-800', icon: Calendar, text: 'Trial' },
      [SubscriptionStatus.CANCELED]: { color: 'bg-red-100 text-red-800', icon: XCircle, text: 'Cancelled' },
      [SubscriptionStatus.PAST_DUE]: { color: 'bg-yellow-100 text-yellow-800', icon: AlertCircle, text: 'Past Due' },
      [SubscriptionStatus.UNPAID]: { color: 'bg-orange-100 text-orange-800', icon: AlertCircle, text: 'Unpaid' },
    };

    const config = statusConfig[status] || statusConfig[SubscriptionStatus.ACTIVE];
    const Icon = config.icon;

    return (
      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${config.color}`}>
        <Icon className="w-4 h-4" />
        {config.text}
      </span>
    );
  };

  const getPlanInfo = (plan: SubscriptionPlan) => {
    if (plan === SubscriptionPlan.CUSTOM) {
      // For custom plans, return info from subscription itself
      if (subscription) {
        return {
          name: 'Self Build Up',
          price: subscription.billing.mrr,
          maxBranches: subscription.features.maxBranches,
          maxUsers: subscription.features.maxUsers,
          features: {
            advancedReports: subscription.features.advancedReports,
            apiAccess: subscription.features.apiAccess,
            etimsIntegration: subscription.features.etimsIntegration,
            multiLocation: subscription.features.multiLocation,
            smsNotifications: subscription.features.smsNotifications,
          },
        };
      }
      return {
        name: 'Self Build Up',
        price: 0,
        maxBranches: 1,
        maxUsers: 1,
        features: {
          advancedReports: false,
          apiAccess: false,
          etimsIntegration: false,
          multiLocation: false,
          smsNotifications: false,
        },
      };
    }
    const planKey = plan.toUpperCase() as keyof typeof SUBSCRIPTION_PLANS;
    return SUBSCRIPTION_PLANS[planKey];
  };

  if (loading) {
    return (
      <AdminGuard>
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading billing information...</p>
          </div>
        </div>
      </AdminGuard>
    );
  }

  if (!subscription) {
    const allPlans = Object.entries(SUBSCRIPTION_PLANS);
    
    return (
      <AdminGuard>
        <div className="min-h-screen bg-gray-50 p-6">
          <div className="max-w-6xl mx-auto space-y-6">
            {/* Header */}
            <div className="bg-white rounded-lg shadow p-6">
              <h1 className="text-2xl font-bold text-gray-900 mb-2">Billing & Subscription</h1>
              <p className="text-gray-600">Choose a subscription plan to get started</p>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-red-800">{error}</p>
              </div>
            )}

            {/* No Subscription Message */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-blue-800">
                <strong>No active subscription found.</strong> Please select a plan below to get started.
              </p>
            </div>

            {/* Available Plans */}
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Choose Your Plan</h2>
              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                {allPlans.map(([key, plan]) => {
                  const planEnum = SubscriptionPlan[key.toLowerCase() as keyof typeof SubscriptionPlan];

                  return (
                    <div
                      key={key}
                      className="border-2 rounded-lg p-4 border-gray-200 hover:border-blue-300 transition-colors"
                    >
                      <div className="mb-2">
                        <h3 className="font-semibold text-gray-900">{plan.name}</h3>
                      </div>
                      <p className="text-2xl font-bold text-gray-900 mb-4">
                        {formatCurrency(plan.price)}
                        <span className="text-sm font-normal text-gray-500">/mo</span>
                      </p>
                      <div className="space-y-2 mb-4 text-sm">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-gray-400" />
                          <span className="text-gray-600">
                            {plan.maxBranches === -1 ? 'Unlimited' : `${plan.maxBranches} Branch${plan.maxBranches !== 1 ? 'es' : ''}`}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-gray-400" />
                          <span className="text-gray-600">
                            {plan.maxUsers === -1 ? 'Unlimited' : `${plan.maxUsers} User${plan.maxUsers !== 1 ? 's' : ''}`}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {plan.features.etimsIntegration ? (
                            <CheckCircle className="w-4 h-4 text-green-600" />
                          ) : (
                            <XCircle className="w-4 h-4 text-gray-400" />
                          )}
                          <span className={plan.features.etimsIntegration ? 'text-gray-900' : 'text-gray-500'}>
                            eTIMS Integration
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {plan.features.advancedReports ? (
                            <CheckCircle className="w-4 h-4 text-green-600" />
                          ) : (
                            <XCircle className="w-4 h-4 text-gray-400" />
                          )}
                          <span className={plan.features.advancedReports ? 'text-gray-900' : 'text-gray-500'}>
                            Advanced Reports
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {plan.features.apiAccess ? (
                            <CheckCircle className="w-4 h-4 text-green-600" />
                          ) : (
                            <XCircle className="w-4 h-4 text-gray-400" />
                          )}
                          <span className={plan.features.apiAccess ? 'text-gray-900' : 'text-gray-500'}>
                            API Access
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {plan.features.smsNotifications ? (
                            <CheckCircle className="w-4 h-4 text-green-600" />
                          ) : (
                            <XCircle className="w-4 h-4 text-gray-400" />
                          )}
                          <span className={plan.features.smsNotifications ? 'text-gray-900' : 'text-gray-500'}>
                            SMS Notifications ({plan.smsCredits} credits/month)
                          </span>
                        </div>
                      </div>
                      <Button
                        onClick={() => handleCreateSubscription(planEnum)}
                        disabled={creatingSubscription}
                        className="w-full bg-blue-600 hover:bg-blue-700"
                      >
                        {creatingSubscription ? 'Subscribing...' : 'Subscribe'}
                      </Button>
                    </div>
                  );
                })}
              </div>
              
              {/* Self Build Up Option */}
              <div className="mt-6 pt-6 border-t border-gray-200">
                <div className="bg-gradient-to-r from-purple-50 to-blue-50 border-2 border-purple-200 rounded-lg p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-xl font-bold text-gray-900 mb-1">Self Build Up</h3>
                      <p className="text-sm text-gray-600">
                        Customize your subscription - choose features, users, branches, and duration
                      </p>
                    </div>
                    {!showCustomBuilder && (
                      <Button
                        onClick={() => setShowCustomBuilder(true)}
                        className="bg-purple-600 hover:bg-purple-700"
                      >
                        Build Your Plan
                      </Button>
                    )}
                  </div>
                  
                  {showCustomBuilder && (
                    <div className="mt-4">
                      <CustomSubscriptionBuilder
                        onSubscribe={handleCustomSubscribe}
                        loading={creatingSubscription}
                      />
                      <div className="mt-4 flex justify-end">
                        <Button
                          onClick={() => setShowCustomBuilder(false)}
                          variant="outline"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </AdminGuard>
    );
  }

  const currentPlanInfo = getPlanInfo(subscription.plan);
  const allPlans = Object.entries(SUBSCRIPTION_PLANS);

  return (
    <AdminGuard>
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Header */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Billing & Subscription</h1>
                <p className="text-gray-600 mt-1">Manage your subscription and billing information</p>
              </div>
              {getStatusBadge(subscription.status)}
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {paymentError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-800">{paymentError}</p>
            </div>
          )}

          {/* Current Plan */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Current Plan</h2>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">{currentPlanInfo.name}</h3>
                    <p className="text-3xl font-bold text-blue-600 mt-2">
                      {formatCurrency(currentPlanInfo.price)}
                      <span className="text-sm font-normal text-gray-500">/month</span>
                    </p>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Building2 className="w-4 h-4" />
                    <span>
                      {subscription.features.maxBranches === -1 
                        ? 'Unlimited' 
                        : `${subscription.features.maxBranches} Branch${subscription.features.maxBranches !== 1 ? 'es' : ''}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Users className="w-4 h-4" />
                    <span>
                      {subscription.features.maxUsers === -1 
                        ? 'Unlimited' 
                        : `${subscription.features.maxUsers} User${subscription.features.maxUsers !== 1 ? 's' : ''}`}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-3">Features</h4>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    {subscription.features.advancedReports ? (
                      <CheckCircle className="w-4 h-4 text-green-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-gray-400" />
                    )}
                    <span className={subscription.features.advancedReports ? 'text-gray-900' : 'text-gray-500'}>
                      Advanced Reports
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    {subscription.features.etimsIntegration ? (
                      <CheckCircle className="w-4 h-4 text-green-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-gray-400" />
                    )}
                    <span className={subscription.features.etimsIntegration ? 'text-gray-900' : 'text-gray-500'}>
                      eTIMS Integration
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    {subscription.features.multiLocation ? (
                      <CheckCircle className="w-4 h-4 text-green-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-gray-400" />
                    )}
                    <span className={subscription.features.multiLocation ? 'text-gray-900' : 'text-gray-500'}>
                      Multi-Location
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    {subscription.features.apiAccess ? (
                      <CheckCircle className="w-4 h-4 text-green-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-gray-400" />
                    )}
                    <span className={subscription.features.apiAccess ? 'text-gray-900' : 'text-gray-500'}>
                      API Access
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    {subscription.features.smsNotifications ? (
                      <CheckCircle className="w-4 h-4 text-green-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-gray-400" />
                    )}
                    <span className={subscription.features.smsNotifications ? 'text-gray-900' : 'text-gray-500'}>
                      SMS Notifications ({subscription.features.smsCredits || 0} credits/month)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Usage Statistics */}
          {usageStats && (
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Usage Statistics</h2>
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">Branches</span>
                    <span className="text-sm text-gray-600">
                      {usageStats.branchCount} / {usageStats.maxBranches === Infinity ? '∞' : usageStats.maxBranches}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        usageStats.branchCount >= usageStats.maxBranches
                          ? 'bg-red-500'
                          : usageStats.branchCount >= usageStats.maxBranches * 0.8
                          ? 'bg-yellow-500'
                          : 'bg-green-500'
                      }`}
                      style={{
                        width: `${Math.min(
                          (usageStats.branchCount / (usageStats.maxBranches === Infinity ? 1 : usageStats.maxBranches)) * 100,
                          100
                        )}%`,
                      }}
                    ></div>
                  </div>
                  {!usageStats.canAddBranch && (
                    <p className="text-xs text-red-600 mt-1">Branch limit reached</p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-700">Users</span>
                    <span className="text-sm text-gray-600">
                      {usageStats.userCount} / {usageStats.maxUsers === Infinity ? '∞' : usageStats.maxUsers}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        usageStats.userCount >= usageStats.maxUsers
                          ? 'bg-red-500'
                          : usageStats.userCount >= usageStats.maxUsers * 0.8
                          ? 'bg-yellow-500'
                          : 'bg-green-500'
                      }`}
                      style={{
                        width: `${Math.min(
                          (usageStats.userCount / (usageStats.maxUsers === Infinity ? 1 : usageStats.maxUsers)) * 100,
                          100
                        )}%`,
                      }}
                    ></div>
                  </div>
                  {!usageStats.canAddUser && (
                    <p className="text-xs text-red-600 mt-1">User limit reached</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Payment Section - Show if subscription is past due or near expiry */}
          {(subscription.status === SubscriptionStatus.PAST_DUE || 
            subscription.status === SubscriptionStatus.CANCELED ||
            (subscription.currentPeriodEnd.toDate().getTime() - new Date().getTime()) < 7 * 24 * 60 * 60 * 1000) && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Payment Required</h2>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-700 mb-2">
                    {subscription.status === SubscriptionStatus.PAST_DUE 
                      ? 'Your subscription is past due. Please make a payment to continue using the service.'
                      : subscription.status === SubscriptionStatus.CANCELED
                      ? 'Your subscription has been cancelled. Make a payment to reactivate.'
                      : 'Your subscription expires soon. Renew now to avoid interruption.'}
                  </p>
                  <p className="text-lg font-semibold text-gray-900">
                    Amount Due: {formatCurrency(subscription.billing.mrr)}
                  </p>
                </div>
                <PaymentButton 
                  companyId={companyId!}
                  amount={subscription.billing.mrr}
                  onPaymentInitiated={() => {
                    setPaymentError(null);
                    alert('Payment prompt sent to your phone. Please complete the payment on your phone.');
                    // Reload subscription data after a delay
                    setTimeout(() => {
                      loadBillingData().catch((err) => {
                        console.error('Error reloading billing data:', err);
                      });
                    }, 5000);
                  }}
                  onPaymentError={(error) => {
                    setPaymentError(error);
                  }}
                />
              </div>
            </div>
          )}

          {/* Billing Information */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Billing Information</h2>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <div className="space-y-3">
                  <div>
                    <p className="text-sm text-gray-600">Monthly Recurring Revenue</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {formatCurrency(subscription.billing.mrr)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600 mb-2">Payment Method</p>
                    <div className="flex items-center gap-2">
                      <select
                        value={subscription.billing.paymentMethod}
                        onChange={(e) => handlePaymentMethodChange(e.target.value as 'card' | 'bank_transfer')}
                        disabled={updatingPaymentMethod}
                        className="text-lg font-semibold text-gray-900 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 capitalize"
                      >
                        <option value="card">Card</option>
                        <option value="bank_transfer">Bank Transfer</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
              <div>
                <div className="space-y-3">
                  <div>
                    <p className="text-sm text-gray-600">Next Billing Date</p>
                    <p className="text-lg font-semibold text-gray-900">
                      {format(subscription.billing.nextBillingDate.toDate(), 'MMM dd, yyyy')}
                    </p>
                  </div>
                  {subscription.billing.lastPaymentDate && (
                    <div>
                      <p className="text-sm text-gray-600">Last Payment</p>
                      <p className="text-lg font-semibold text-gray-900">
                        {format(subscription.billing.lastPaymentDate.toDate(), 'MMM dd, yyyy')}
                        {subscription.billing.lastPaymentAmount && (
                          <span className="text-sm font-normal text-gray-600 ml-2">
                            ({formatCurrency(subscription.billing.lastPaymentAmount)})
                          </span>
                        )}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Available Plans */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Available Plans</h2>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
              {allPlans.map(([key, plan]) => {
                const planEnum = SubscriptionPlan[key.toLowerCase() as keyof typeof SubscriptionPlan];
                const isCurrentPlan = subscription.plan === planEnum;
                const isUpgrade = getPlanOrder(planEnum) > getPlanOrder(subscription.plan);
                const isDowngrade = getPlanOrder(planEnum) < getPlanOrder(subscription.plan);

                return (
                  <div
                    key={key}
                    className={`border-2 rounded-lg p-4 ${
                      isCurrentPlan
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-gray-900">{plan.name}</h3>
                      {isCurrentPlan && (
                        <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="text-2xl font-bold text-gray-900 mb-4">
                      {formatCurrency(plan.price)}
                      <span className="text-sm font-normal text-gray-500">/mo</span>
                    </p>
                    <div className="space-y-2 mb-4 text-sm">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-600">
                          {plan.maxBranches === -1 ? 'Unlimited' : `${plan.maxBranches} Branch${plan.maxBranches !== 1 ? 'es' : ''}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-600">
                          {plan.maxUsers === -1 ? 'Unlimited' : `${plan.maxUsers} User${plan.maxUsers !== 1 ? 's' : ''}`}
                        </span>
                      </div>
                    </div>
                    {!isCurrentPlan && (
                      <Button
                        onClick={() => handlePlanChange(planEnum)}
                        disabled={updating}
                        className={`w-full ${
                          isUpgrade
                            ? 'bg-blue-600 hover:bg-blue-700'
                            : 'bg-gray-600 hover:bg-gray-700'
                        }`}
                      >
                        {isUpgrade ? (
                          <>
                            <ArrowUpCircle className="w-4 h-4 mr-2" />
                            Upgrade
                          </>
                        ) : (
                          <>
                            <ArrowDownCircle className="w-4 h-4 mr-2" />
                            Downgrade
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Billing History */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Billing History</h2>
            {billingHistory.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <FileText className="w-12 h-12 mx-auto mb-2 text-gray-400" />
                <p>No billing history found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Invoice
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Plan
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Amount
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Payment Method
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {billingHistory.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                          {item.invoiceNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {format(item.createdAt.toDate(), 'MMM dd, yyyy')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600 capitalize">
                          {item.plan}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-gray-900">
                          {formatCurrency(item.amount)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600 capitalize">
                          {item.paymentMethod.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              item.paymentStatus === 'completed'
                                ? 'bg-green-100 text-green-800'
                                : item.paymentStatus === 'pending'
                                ? 'bg-yellow-100 text-yellow-800'
                                : item.paymentStatus === 'failed'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-gray-100 text-gray-800'
                            }`}
                          >
                            {item.paymentStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminGuard>
  );
}

