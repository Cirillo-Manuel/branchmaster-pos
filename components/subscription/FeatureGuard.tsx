'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { hasFeatureAccess } from '@/lib/services/subscription';
import { SubscriptionFeatures } from '@/types';
import { AlertCircle, Lock } from 'lucide-react';

interface FeatureGuardProps {
  feature: keyof SubscriptionFeatures;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export default function FeatureGuard({ feature, children, fallback }: FeatureGuardProps) {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAccess = async () => {
      if (!companyId) {
        setHasAccess(false);
        setLoading(false);
        return;
      }

      try {
        const access = await hasFeatureAccess(companyId, feature);
        setHasAccess(access);
      } catch (error) {
        console.error('Error checking feature access:', error);
        setHasAccess(false);
      } finally {
        setLoading(false);
      }
    };

    checkAccess();
  }, [companyId, feature]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500">Checking access...</div>
      </div>
    );
  }

  if (!hasAccess) {
    if (fallback) {
      return <>{fallback}</>;
    }

    const featureLabels: Record<keyof SubscriptionFeatures, string> = {
      maxBranches: 'Branch Limit',
      maxUsers: 'User Limit',
      advancedReports: 'Advanced Reports',
      apiAccess: 'API Access',
      etimsIntegration: 'eTIMS Integration',
      multiLocation: 'Multi-Location',
      smsNotifications: 'SMS Notifications',
      smsCredits: 'SMS Credits',
    };

    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center justify-center w-12 h-12 bg-red-100 rounded-full mx-auto mb-4">
            <Lock className="w-6 h-6 text-red-600" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 text-center mb-2">
            Feature Not Available
          </h2>
          <p className="text-gray-600 text-center mb-4">
            {featureLabels[feature]} is not included in your current subscription plan.
          </p>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
              <div>
                <p className="text-sm text-blue-800">
                  To access this feature, please upgrade your subscription plan.
                </p>
              </div>
            </div>
          </div>
          <button
            onClick={() => router.push('/dashboard/admin/billing')}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            View Subscription Plans
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

