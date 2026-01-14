'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { getSubscription, purchaseSMSCredits } from '@/lib/services/subscription';
import { getSMSUsage } from '@/lib/services/sms-usage';
import { formatCurrency } from '@/lib/utils/format';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { MessageSquare, AlertTriangle, Plus, ShoppingCart } from 'lucide-react';
import Button from '@/components/ui/button';
import { Subscription, SubscriptionStatus } from '@/types';
import AdminGuard from '@/components/admin/AdminGuard';
import { SUBSCRIPTION_PLANS } from '@/lib/utils/constants';

// SMS credit pricing (per SMS)
const SMS_CREDIT_PRICE = 1; // KSH 1 per SMS

export default function SMSBillingPage() {
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const { setTitle } = useHeader();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [purchaseCredits, setPurchaseCredits] = useState(100);
  const [smsUsage, setSmsUsage] = useState<{
    used: number;
    usedThisMonth: number;
    credits?: number;
    remaining?: number;
    hasCredits: boolean;
    isLow: boolean;
    isExceeded: boolean;
  } | null>(null);

  useEffect(() => {
    setTitle('SMS Credits & Usage');
    return () => setTitle(null);
  }, [setTitle]);

  useEffect(() => {
    const loadData = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const sub = await getSubscription(companyId);
        setSubscription(sub);
        
        // Load SMS usage
        const usage = await getSMSUsage(companyId);
        setSmsUsage(usage);
      } catch (error) {
        console.error('Error loading subscription:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [companyId]);

  const handlePurchase = async () => {
    if (!companyId || !subscription) {
      alert('Subscription not found');
      return;
    }

    if (purchaseCredits < 10) {
      alert('Minimum purchase is 10 SMS credits');
      return;
    }

    const amount = purchaseCredits * SMS_CREDIT_PRICE;
    if (!confirm(`Purchase ${purchaseCredits} SMS credits for ${formatCurrency(amount)}?`)) {
      return;
    }

    setIsPurchasing(true);
    try {
      await purchaseSMSCredits(companyId, purchaseCredits, amount, 'cash');

      // Reload subscription and usage
      const updated = await getSubscription(companyId);
      setSubscription(updated);
      const usage = await getSMSUsage(companyId);
      setSmsUsage(usage);
      
      setShowPurchaseModal(false);
      setPurchaseCredits(100);
      alert('SMS credits purchased successfully!');
    } catch (error: any) {
      console.error('Error purchasing SMS credits:', error);
      alert(error.message || 'Failed to purchase SMS credits. Please try again.');
    } finally {
      setIsPurchasing(false);
    }
  };

  const getPlanSmsCredits = (): number => {
    if (!subscription) return 0;
    const planKey = subscription.plan.toUpperCase() as keyof typeof SUBSCRIPTION_PLANS;
    return SUBSCRIPTION_PLANS[planKey]?.smsCredits || 0;
  };

  const includedCredits = getPlanSmsCredits();
  const purchasedCredits = subscription?.billing?.smsUsage?.purchasedCredits || 0;
  const totalCredits = includedCredits + purchasedCredits;
  const hasSMSAccess = subscription?.features?.smsNotifications === true;
  const isActive = subscription?.status === SubscriptionStatus.ACTIVE || subscription?.status === SubscriptionStatus.TRIALING;

  if (isLoading) {
    return (
      <PageContainer maxWidth="xl" padding="md">
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      </PageContainer>
    );
  }

  return (
    <AdminGuard>
      <PageContainer maxWidth="xl" padding="md">
        <div className="space-y-6">
          {/* Header */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-4 mb-4">
              <div className="p-3 bg-blue-100 rounded-lg">
                <MessageSquare className="w-8 h-8 text-blue-600" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-900">SMS Credits & Usage</h2>
                <p className="text-gray-600 mt-1">
                  Manage your SMS credits and purchase additional credits when needed
                </p>
              </div>
            </div>
          </div>

          {!hasSMSAccess && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5" />
                <div>
                  <p className="font-medium text-yellow-900">SMS Not Available</p>
                  <p className="text-sm text-yellow-800 mt-1">
                    Your current plan ({subscription?.plan || 'Free'}) does not include SMS credits. 
                    Upgrade to Basic, Professional, or Enterprise plan to get SMS credits.
                  </p>
                </div>
              </div>
            </div>
          )}

          {hasSMSAccess && !isActive && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5" />
                <p className="text-sm text-red-800">
                  Your subscription is not active. Please renew your subscription to use SMS credits.
                </p>
              </div>
            </div>
          )}

          {/* SMS Usage Statistics */}
          {hasSMSAccess && isActive && smsUsage && (
            <>
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Current Usage</h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="p-4 bg-blue-50 rounded-lg">
                    <p className="text-sm font-medium text-gray-700 mb-1">Included Credits</p>
                    <p className="text-2xl font-bold text-blue-600">{includedCredits}</p>
                    <p className="text-xs text-gray-500 mt-1">From {subscription?.plan} plan</p>
                  </div>
                  <div className="p-4 bg-green-50 rounded-lg">
                    <p className="text-sm font-medium text-gray-700 mb-1">Purchased Credits</p>
                    <p className="text-2xl font-bold text-green-600">{purchasedCredits}</p>
                    <p className="text-xs text-gray-500 mt-1">Additional credits</p>
                  </div>
                  <div className={`p-4 rounded-lg ${
                    smsUsage.isExceeded ? 'bg-red-50' : 
                    smsUsage.isLow ? 'bg-yellow-50' : 
                    'bg-gray-50'
                  }`}>
                    <p className="text-sm font-medium text-gray-700 mb-1">Remaining</p>
                    <p className={`text-2xl font-bold ${
                      smsUsage.isExceeded ? 'text-red-600' : 
                      smsUsage.isLow ? 'text-yellow-600' : 
                      'text-gray-900'
                    }`}>
                      {smsUsage.remaining || 0}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">of {totalCredits} total</p>
                  </div>
                  <div className="p-4 bg-purple-50 rounded-lg">
                    <p className="text-sm font-medium text-gray-700 mb-1">Used This Month</p>
                    <p className="text-2xl font-bold text-purple-600">{smsUsage.usedThisMonth}</p>
                    <p className="text-xs text-gray-500 mt-1">Total used: {smsUsage.used}</p>
                  </div>
                </div>

                {smsUsage.isExceeded && (
                  <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                    <p className="text-sm text-red-800 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      You have exceeded your SMS credits. Please purchase additional credits to continue sending SMS.
                    </p>
                  </div>
                )}

                {smsUsage.isLow && !smsUsage.isExceeded && (
                  <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <p className="text-sm text-yellow-800 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      You are running low on SMS credits ({smsUsage.remaining} remaining). Consider purchasing more.
                    </p>
                  </div>
                )}
              </div>

              {/* Purchase Additional Credits */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">Purchase Additional Credits</h3>
                    <p className="text-sm text-gray-600 mt-1">
                      Buy extra SMS credits at {formatCurrency(SMS_CREDIT_PRICE)} per SMS
                    </p>
                  </div>
                  <Button
                    onClick={() => setShowPurchaseModal(true)}
                    className="flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Purchase Credits
                  </Button>
                </div>

                {showPurchaseModal && (
                  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
                      <h4 className="text-lg font-semibold text-gray-900 mb-4">Purchase SMS Credits</h4>
                      
                      <div className="space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Number of Credits
                          </label>
                          <input
                            type="number"
                            min="10"
                            step="10"
                            value={purchaseCredits}
                            onChange={(e) => setPurchaseCredits(parseInt(e.target.value) || 0)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                          <p className="text-xs text-gray-500 mt-1">Minimum: 10 credits</p>
                        </div>

                        <div className="p-4 bg-blue-50 rounded-lg">
                          <div className="flex justify-between items-center">
                            <span className="text-sm font-medium text-gray-700">Total Amount</span>
                            <span className="text-xl font-bold text-blue-600">
                              {formatCurrency(purchaseCredits * SMS_CREDIT_PRICE)}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-1">
                            {purchaseCredits} credits × {formatCurrency(SMS_CREDIT_PRICE)} = {formatCurrency(purchaseCredits * SMS_CREDIT_PRICE)}
                          </p>
                        </div>

                        <div className="flex gap-3">
                          <Button
                            onClick={handlePurchase}
                            disabled={isPurchasing || purchaseCredits < 10}
                            className="flex-1 flex items-center justify-center gap-2"
                          >
                            <ShoppingCart className="w-4 h-4" />
                            {isPurchasing ? 'Processing...' : 'Purchase'}
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => {
                              setShowPurchaseModal(false);
                              setPurchaseCredits(100);
                            }}
                            disabled={isPurchasing}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Plan Information */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Your Plan</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                      <p className="font-medium text-gray-900">{subscription?.plan} Plan</p>
                      <p className="text-sm text-gray-600">
                        Includes {includedCredits} SMS credits per month
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">
                        {formatCurrency(SUBSCRIPTION_PLANS[subscription?.plan?.toUpperCase() as keyof typeof SUBSCRIPTION_PLANS]?.price || 0)}
                      </p>
                      <p className="text-sm text-gray-500">per month</p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </PageContainer>
    </AdminGuard>
  );
}
