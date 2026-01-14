'use client';

import { useState } from 'react';
import { CustomSubscriptionConfig, SubscriptionDuration } from '@/lib/utils/custom-subscription-pricing';
import {
  calculateCustomSubscriptionPrice,
  getDurationLabel,
  getDurationDescription,
  DEFAULT_CUSTOM_PRICING,
} from '@/lib/utils/custom-subscription-pricing';
import Button from '@/components/ui/button';
import {
  Users,
  Building2,
  CheckCircle,
  XCircle,
  Calendar,
  DollarSign,
  TrendingDown,
  Settings,
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils/format';

interface CustomSubscriptionBuilderProps {
  onSubscribe: (config: CustomSubscriptionConfig, paymentMethod: 'card' | 'bank_transfer') => Promise<void>;
  loading?: boolean;
  initialConfig?: Partial<CustomSubscriptionConfig>;
}

export default function CustomSubscriptionBuilder({
  onSubscribe,
  loading = false,
  initialConfig,
}: CustomSubscriptionBuilderProps) {
  const [config, setConfig] = useState<CustomSubscriptionConfig>({
    maxUsers: initialConfig?.maxUsers || 1,
    maxBranches: initialConfig?.maxBranches || 1,
    features: {
      advancedReports: initialConfig?.features?.advancedReports || false,
      apiAccess: initialConfig?.features?.apiAccess || false,
      etimsIntegration: initialConfig?.features?.etimsIntegration || false,
      multiLocation: initialConfig?.features?.multiLocation || false,
      smsNotifications: initialConfig?.features?.smsNotifications || false,
    },
    duration: initialConfig?.duration || 'monthly',
  });

  const [paymentMethod, setPaymentMethod] = useState<'card' | 'bank_transfer'>('card');
  const pricing = calculateCustomSubscriptionPrice(config, DEFAULT_CUSTOM_PRICING);

  const handleFeatureToggle = (feature: keyof typeof config.features) => {
    setConfig({
      ...config,
      features: {
        ...config.features,
        [feature]: !config.features[feature],
      },
    });
  };

  const handleSubscribe = async () => {
    await onSubscribe(config, paymentMethod);
  };

  return (
    <div className="space-y-6">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <Settings className="w-5 h-5 text-blue-600 mt-0.5" />
          <div>
            <h3 className="font-semibold text-blue-900 mb-1">Self Build Up Subscription</h3>
            <p className="text-sm text-blue-800">
              Customize your subscription by selecting the features, users, branches, and duration that fit your needs.
            </p>
          </div>
        </div>
      </div>

      {/* Users Selection */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <label className="block text-sm font-medium text-gray-700 mb-3">
          <Users className="w-4 h-4 inline mr-2" />
          Number of Users
        </label>
        <div className="flex items-center gap-4">
          <input
            type="number"
            min={DEFAULT_CUSTOM_PRICING.minimums.users}
            value={config.maxUsers}
            onChange={(e) => setConfig({ ...config, maxUsers: Math.max(DEFAULT_CUSTOM_PRICING.minimums.users, parseInt(e.target.value) || 1) })}
            className="w-32 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          <span className="text-sm text-gray-600">
            @ {formatCurrency(DEFAULT_CUSTOM_PRICING.pricePerUser)} per user/month
          </span>
        </div>
      </div>

      {/* Branches Selection */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <label className="block text-sm font-medium text-gray-700 mb-3">
          <Building2 className="w-4 h-4 inline mr-2" />
          Number of Branches
        </label>
        <div className="flex items-center gap-4">
          <input
            type="number"
            min={DEFAULT_CUSTOM_PRICING.minimums.branches}
            value={config.maxBranches === -1 ? '' : config.maxBranches}
            onChange={(e) => {
              const value = e.target.value;
              setConfig({
                ...config,
                maxBranches: value === '' ? -1 : Math.max(DEFAULT_CUSTOM_PRICING.minimums.branches, parseInt(value) || 1),
              });
            }}
            placeholder="Unlimited"
            className="w-32 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          <span className="text-sm text-gray-600">
            @ {formatCurrency(DEFAULT_CUSTOM_PRICING.pricePerBranch)} per branch/month
          </span>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.maxBranches === -1}
              onChange={(e) => setConfig({ ...config, maxBranches: e.target.checked ? -1 : 1 })}
              className="rounded border-gray-300"
            />
            <span className="text-sm text-gray-600">Unlimited</span>
          </label>
        </div>
      </div>

      {/* Features Selection */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <label className="block text-sm font-medium text-gray-700 mb-3">Features</label>
        <div className="space-y-3">
          {Object.entries(config.features).map(([key, enabled]) => {
            const featureKey = key as keyof typeof config.features;
            const featurePrice = DEFAULT_CUSTOM_PRICING.featurePrices[featureKey];
            const featureLabels: Record<typeof featureKey, string> = {
              advancedReports: 'Advanced Reports',
              apiAccess: 'API Access',
              etimsIntegration: 'eTIMS Integration',
              multiLocation: 'Multi-Location Support',
              smsNotifications: 'SMS Notifications',
            };

            return (
              <label
                key={key}
                className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  {enabled ? (
                    <CheckCircle className="w-5 h-5 text-green-600" />
                  ) : (
                    <XCircle className="w-5 h-5 text-gray-400" />
                  )}
                  <div>
                    <span className="font-medium text-gray-900">{featureLabels[featureKey]}</span>
                    <span className="text-sm text-gray-600 ml-2">
                      (+{formatCurrency(featurePrice)}/month)
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => handleFeatureToggle(featureKey)}
                  className="rounded border-gray-300"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* Duration Selection */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <label className="block text-sm font-medium text-gray-700 mb-3">
          <Calendar className="w-4 h-4 inline mr-2" />
          Subscription Duration
        </label>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {(['monthly', 'quarterly', 'semiAnnual', 'annual'] as SubscriptionDuration[]).map((duration) => {
            const discount = DEFAULT_CUSTOM_PRICING.durationDiscounts[duration];
            return (
              <button
                key={duration}
                onClick={() => setConfig({ ...config, duration })}
                className={`p-3 border-2 rounded-lg text-left transition-colors ${
                  config.duration === duration
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="font-medium text-gray-900">{getDurationLabel(duration)}</div>
                {discount > 0 && (
                  <div className="text-sm text-green-600 mt-1 flex items-center gap-1">
                    <TrendingDown className="w-3 h-3" />
                    Save {discount}%
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Payment Method */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <label className="block text-sm font-medium text-gray-700 mb-3">Payment Method</label>
        <div className="flex gap-3">
          {(['card', 'bank_transfer'] as const).map((method) => (
            <button
              key={method}
              onClick={() => setPaymentMethod(method)}
              className={`px-4 py-2 border-2 rounded-lg capitalize transition-colors ${
                paymentMethod === method
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              {method.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Price Summary */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <DollarSign className="w-5 h-5" />
          Price Summary
        </h3>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-600">Monthly Price:</span>
            <span className="font-medium text-gray-900">{formatCurrency(pricing.monthlyPrice)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Duration:</span>
            <span className="font-medium text-gray-900">
              {pricing.durationMonths} month{pricing.durationMonths !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Total ({pricing.durationMonths} months):</span>
            <span className="font-medium text-gray-900">{formatCurrency(pricing.totalPrice)}</span>
          </div>
          {pricing.discount > 0 && (
            <>
              <div className="flex justify-between text-green-600">
                <span>Discount ({pricing.discount}%):</span>
                <span className="font-medium">-{formatCurrency(pricing.discountAmount)}</span>
              </div>
              <div className="border-t border-blue-200 pt-2 mt-2">
                <div className="flex justify-between">
                  <span className="text-lg font-semibold text-gray-900">Final Price:</span>
                  <span className="text-2xl font-bold text-blue-600">
                    {formatCurrency(pricing.finalPrice)}
                  </span>
                </div>
              </div>
            </>
          )}
          {pricing.discount === 0 && (
            <div className="border-t border-blue-200 pt-2 mt-2">
              <div className="flex justify-between">
                <span className="text-lg font-semibold text-gray-900">Total Price:</span>
                <span className="text-2xl font-bold text-blue-600">
                  {formatCurrency(pricing.finalPrice)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subscribe Button */}
      <Button
        onClick={handleSubscribe}
        disabled={loading}
        className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 text-lg font-semibold"
      >
        {loading ? 'Processing...' : `Subscribe for ${formatCurrency(pricing.finalPrice)}`}
      </Button>
    </div>
  );
}

