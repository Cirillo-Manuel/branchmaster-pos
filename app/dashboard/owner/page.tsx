'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import SuperAdminGuard from '@/components/admin/SuperAdminGuard';
import {
  getPlatformConfig,
  updatePlatformConfig,
  getSubscriptionPlanConfigs,
  updateSubscriptionPlanConfig,
  getAllSubscriptions,
  initializeSubscriptionPlans,
  PlatformConfig,
  SubscriptionPlanConfig,
} from '@/lib/services/platform';
import { getWebsiteContent, updateWebsiteContent, WebsiteContent, getDefaultContent } from '@/lib/services/website-content';
import { SubscriptionPlan, SubscriptionStatus, Company } from '@/types';
import { getAllCompanies } from '@/lib/services/companies';
import { grantAccessWithCash } from '@/lib/services/subscription';
import Button from '@/components/ui/button';
import {
  Settings,
  CreditCard,
  Users,
  Package,
  CheckCircle,
  XCircle,
  Save,
  RefreshCw,
  Eye,
  EyeOff,
  Building2,
  Calendar,
  DollarSign,
  MessageSquare,
  Key,
  Search,
  TestTube,
  Globe,
  FileText,
  Send,
} from 'lucide-react';
import { formatCurrency } from '@/lib/utils/format';
import { format } from 'date-fns';
import { sendSMS, SMSConfig, decryptSMSCredential, encryptSMSCredential } from '@/lib/services/sms';

export default function OwnerPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  
  const [activeTab, setActiveTab] = useState<'payment' | 'plans' | 'subscriptions' | 'sms' | 'access' | 'ballistics' | 'website'>('payment');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  // Payment configuration state
  const [paymentConfig, setPaymentConfig] = useState<PlatformConfig['paymentMethods']>({
    mpesa: { enabled: true, sandboxMode: true },
    lipana: { enabled: false, environment: 'sandbox' },
    stripe: { enabled: false },
    bankTransfer: { enabled: false },
  });
  
  const [showLipanaApiKey, setShowLipanaApiKey] = useState(false);
  const [showSMSApiKey, setShowSMSApiKey] = useState(false);
  const [showLipanaWebhookSecret, setShowLipanaWebhookSecret] = useState(false);
  
  // SMS configuration state
  const [smsConfig, setSmsConfig] = useState<PlatformConfig['smsProvider']>({
    umscomms: {
      enabled: true,
    },
  });
  
  // Test SMS state
  const [testSMSPhone, setTestSMSPhone] = useState('');
  const [sendingTestSMS, setSendingTestSMS] = useState(false);
  
  // Subscription plans state
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [planFormData, setPlanFormData] = useState<Partial<SubscriptionPlanConfig>>({});
  
  // Subscriptions state
  const [subscriptions, setSubscriptions] = useState<Array<{
    companyId: string;
    companyName: string;
    subscription: any;
  }>>([]);
  
  // Company Access state
  const [companies, setCompanies] = useState<Company[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [grantAccessForm, setGrantAccessForm] = useState({
    plan: SubscriptionPlan.BASIC,
    months: 1,
    amount: 0,
    notes: '',
  });
  const [grantingAccess, setGrantingAccess] = useState(false);
  
  // Website content state
  const [websiteContent, setWebsiteContent] = useState<WebsiteContent>({});
  
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile) {
      loadData();
    }
  }, [userProfile]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      // Load payment configuration
      const config = await getPlatformConfig();
      if (config) {
        // Ensure paymentMethods has all required properties
        const paymentMethods = config.paymentMethods || {};
        setPaymentConfig({
          mpesa: paymentMethods.mpesa || { enabled: false, sandboxMode: true },
          lipana: paymentMethods.lipana || { enabled: false, environment: 'sandbox' },
          stripe: paymentMethods.stripe || { enabled: false },
          bankTransfer: paymentMethods.bankTransfer || { enabled: false },
        });
        if (config.smsProvider) {
          // Set UMSComms configuration
          // Decrypt API key for display/editing if it exists
          let decryptedApiKey = '';
          if (config.smsProvider.umscomms?.defaultApiKey) {
            try {
              decryptedApiKey = decryptSMSCredential(config.smsProvider.umscomms.defaultApiKey);
            } catch (e) {
              // If decryption fails, assume it's plain text (backwards compatibility)
              decryptedApiKey = config.smsProvider.umscomms.defaultApiKey;
            }
          }
          
          setSmsConfig({
            umscomms: {
              enabled: config.smsProvider.umscomms?.enabled ?? true,
              defaultApiKey: decryptedApiKey,
              defaultAppId: config.smsProvider.umscomms?.defaultAppId,
              defaultSenderId: config.smsProvider.umscomms?.defaultSenderId,
              defaultApiUrl: config.smsProvider.umscomms?.defaultApiUrl,
            },
          });
        }
      }
      
      // Load subscription plans
      let planConfigs = await getSubscriptionPlanConfigs();
      if (planConfigs.length === 0) {
        // Initialize default plans if none exist
        await initializeSubscriptionPlans();
        planConfigs = await getSubscriptionPlanConfigs();
      }
      setPlans(planConfigs.sort((a, b) => a.plan.localeCompare(b.plan)));
      
      // Load all subscriptions
      const allSubs = await getAllSubscriptions();
      setSubscriptions(allSubs.map(sub => ({
        ...sub,
        companyName: sub.companyName || 'Unknown Company'
      })));
      
      // Load all companies
      const allCompanies = await getAllCompanies();
      setCompanies(allCompanies);
      
      // Load website content
      const content = await getWebsiteContent();
      if (content) {
        setWebsiteContent(content);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleSavePaymentConfig = async () => {
    try {
      setSaving(true);
      setError(null);
      
      await updatePlatformConfig({
        paymentMethods: paymentConfig,
      });
      
      setSuccess('Payment configuration saved successfully!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to save payment configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleEditPlan = (plan: SubscriptionPlanConfig) => {
    setEditingPlan(plan.plan);
    setPlanFormData(plan);
  };

  const handleSavePlan = async () => {
    if (!editingPlan) return;
    
    try {
      setSaving(true);
      setError(null);
      
      await updateSubscriptionPlanConfig({
        plan: editingPlan,
        name: planFormData.name || '',
        price: planFormData.price || 0,
        maxBranches: planFormData.maxBranches || 1,
        maxUsers: planFormData.maxUsers || 1,
        features: planFormData.features || {
          advancedReports: false,
          apiAccess: false,
          etimsIntegration: false,
          multiLocation: false,
        },
        isActive: planFormData.isActive !== undefined ? planFormData.isActive : true,
      });
      
      setEditingPlan(null);
      setPlanFormData({});
      await loadData();
      
      setSuccess('Subscription plan updated successfully!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to save subscription plan');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestSMS = async () => {
    if (!smsConfig.umscomms?.defaultApiKey || !smsConfig.umscomms?.defaultAppId) {
      setError('Please enter API Key and App ID before sending test SMS');
      return;
    }

    if (!testSMSPhone || !testSMSPhone.trim()) {
      setError('Please enter a phone number');
      return;
    }

    try {
      setSendingTestSMS(true);
      setError(null);
      setSuccess(null);

      // Prepare SMS config
      // Use API key directly from state (already decrypted when loaded)
      const smsConfigForSending: SMSConfig = {
        apiKey: smsConfig.umscomms.defaultApiKey, // Already decrypted in state
        appId: smsConfig.umscomms.defaultAppId,
        senderId: smsConfig.umscomms.defaultSenderId || 'UMS_SMS',
        apiUrl: smsConfig.umscomms.defaultApiUrl || 'https://comms.umeskiasoftwares.com',
      };

      const testMessage = 'This is a test message from Platform SMS Configuration. Your SMS configuration is working correctly.';

      const result = await sendSMS(smsConfigForSending, {
        to: testSMSPhone.trim(),
        message: testMessage,
        from: smsConfigForSending.senderId,
      });

      if (result.success) {
        setSuccess(`Test SMS sent successfully to ${testSMSPhone}! Message ID: ${result.messageId || 'N/A'}`);
        setTimeout(() => setSuccess(null), 5000);
      } else {
        setError(result.errorMessage || 'Failed to send test SMS');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send test SMS');
    } finally {
      setSendingTestSMS(false);
    }
  };

  const getStatusBadge = (status: SubscriptionStatus) => {
    const statusConfig = {
      [SubscriptionStatus.ACTIVE]: { color: 'bg-green-100 text-green-800', text: 'Active' },
      [SubscriptionStatus.TRIALING]: { color: 'bg-blue-100 text-blue-800', text: 'Trial' },
      [SubscriptionStatus.CANCELED]: { color: 'bg-red-100 text-red-800', text: 'Cancelled' },
      [SubscriptionStatus.PAST_DUE]: { color: 'bg-yellow-100 text-yellow-800', text: 'Past Due' },
      [SubscriptionStatus.UNPAID]: { color: 'bg-gray-100 text-gray-800', text: 'Unpaid' },
    };

    const config = statusConfig[status] || statusConfig[SubscriptionStatus.ACTIVE];

    return (
      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${config.color}`}>
        {config.text}
      </span>
    );
  };

  if (loading) {
    return (
      <SuperAdminGuard>
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading platform data...</p>
          </div>
        </div>
      </SuperAdminGuard>
    );
  }

  return (
    <SuperAdminGuard>
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Platform Owner Dashboard</h1>
                <p className="text-gray-600 mt-1">Manage payment configuration, subscription plans, and view all subscribers</p>
              </div>
              <Button
                onClick={loadData}
                variant="outline"
                className="flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh
              </Button>
            </div>
          </div>

          {/* Tabs */}
          <div className="bg-white rounded-lg shadow">
            <div className="border-b border-gray-200">
              <nav className="flex -mb-px">
                <button
                  onClick={() => setActiveTab('payment')}
                  className={`
                    px-6 py-3 text-sm font-medium border-b-2 transition-colors
                    ${activeTab === 'payment'
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }
                  `}
                >
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    Payment Configuration
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('plans')}
                  className={`
                    px-6 py-3 text-sm font-medium border-b-2 transition-colors
                    ${activeTab === 'plans'
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }
                  `}
                >
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Subscription Plans
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('subscriptions')}
                  className={`
                    px-6 py-3 text-sm font-medium border-b-2 transition-colors
                    ${activeTab === 'subscriptions'
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }
                  `}
                >
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    All Subscriptions ({subscriptions.length})
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('sms')}
                  className={`
                    px-6 py-3 text-sm font-medium border-b-2 transition-colors
                    ${activeTab === 'sms'
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }
                  `}
                >
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4" />
                    SMS Configuration
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('access')}
                  className={`
                    px-6 py-3 text-sm font-medium border-b-2 transition-colors
                    ${activeTab === 'access'
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }
                  `}
                >
                  <div className="flex items-center gap-2">
                    <Key className="w-4 h-4" />
                    Grant Access
                  </div>
                </button>
                <button
                  onClick={() => router.push('/dashboard/owner/ballistics')}
                  className="px-6 py-3 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <TestTube className="w-4 h-4" />
                    Ballistics
                  </div>
                </button>
              </nav>
            </div>

            <div className="p-6">
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
                  <p className="text-red-800">{error}</p>
                </div>
              )}

              {success && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                  <p className="text-green-800">{success}</p>
                </div>
              )}

              {/* Payment Configuration Tab */}
              {activeTab === 'payment' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Payment Methods Configuration</h2>
                    
                    {/* M-Pesa Configuration */}
                    <div className="border border-gray-200 rounded-lg p-4 mb-4">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h3 className="font-semibold text-gray-900">M-Pesa</h3>
                          <p className="text-sm text-gray-600">Configure M-Pesa payment integration</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentConfig?.mpesa?.enabled || false}
                            onChange={(e) => setPaymentConfig({
                              ...paymentConfig,
                              mpesa: { ...(paymentConfig?.mpesa || { sandboxMode: true }), enabled: e.target.checked },
                            })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>
                      {paymentConfig?.mpesa?.enabled && (
                        <div className="space-y-4">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={paymentConfig?.mpesa?.sandboxMode || false}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                mpesa: { ...(paymentConfig?.mpesa || { enabled: false }), sandboxMode: e.target.checked },
                              })}
                              className="rounded border-gray-300"
                            />
                            <span className="text-sm text-gray-700">Sandbox Mode (for testing)</span>
                          </label>
                          
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Consumer Key (Encrypted)
                            </label>
                            <input
                              type="password"
                              value={paymentConfig?.mpesa?.darajaConsumerKey || ''}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                mpesa: { ...(paymentConfig?.mpesa || { enabled: false, sandboxMode: true }), darajaConsumerKey: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              placeholder="Enter Daraja Consumer Key"
                            />
                          </div>
                          
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Consumer Secret (Encrypted)
                            </label>
                            <input
                              type="password"
                              value={paymentConfig?.mpesa?.darajaConsumerSecret || ''}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                mpesa: { ...(paymentConfig?.mpesa || { enabled: false, sandboxMode: true }), darajaConsumerSecret: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              placeholder="Enter Daraja Consumer Secret"
                            />
                          </div>
                          
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Short Code
                            </label>
                            <input
                              type="text"
                              value={paymentConfig?.mpesa?.darajaShortCode || ''}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                mpesa: { ...(paymentConfig?.mpesa || { enabled: false, sandboxMode: true }), darajaShortCode: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              placeholder="e.g., 174379"
                            />
                          </div>
                          
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Pass Key (Encrypted)
                            </label>
                            <input
                              type="password"
                              value={paymentConfig?.mpesa?.darajaPassKey || ''}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                mpesa: { ...(paymentConfig?.mpesa || { enabled: false, sandboxMode: true }), darajaPassKey: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              placeholder="Enter Daraja Pass Key"
                            />
                          </div>
                          
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Callback URL (Optional)
                            </label>
                            <input
                              type="text"
                              value={paymentConfig?.mpesa?.darajaCallbackUrl || ''}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                mpesa: { ...(paymentConfig?.mpesa || { enabled: false, sandboxMode: true }), darajaCallbackUrl: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              placeholder="https://your-domain.com/api/daraja/subscription-payment/callback"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Leave empty to use default callback URL
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Lipana Configuration */}
                    <div className="border border-gray-200 rounded-lg p-4 mb-4">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h3 className="font-semibold text-gray-900">Lipana.dev</h3>
                          <p className="text-sm text-gray-600">Configure Lipana.dev M-Pesa payment integration for subscriptions</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentConfig.lipana?.enabled || false}
                            onChange={(e) => setPaymentConfig({
                              ...paymentConfig,
                              lipana: { ...(paymentConfig.lipana || { environment: 'sandbox' }), enabled: e.target.checked },
                            })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>
                      {paymentConfig.lipana?.enabled && (
                        <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Environment
                            </label>
                            <select
                              value={paymentConfig.lipana?.environment || 'sandbox'}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                lipana: { ...(paymentConfig.lipana || { enabled: false }), environment: e.target.value as 'sandbox' | 'production' },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            >
                              <option value="sandbox">Sandbox (Testing)</option>
                              <option value="production">Production (Live)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              API Key (Encrypted)
                            </label>
                            <div className="relative">
                              <input
                                type={showLipanaApiKey ? 'text' : 'password'}
                                value={paymentConfig.lipana?.apiKey || ''}
                                onChange={(e) => setPaymentConfig({
                                  ...paymentConfig,
                                  lipana: { ...(paymentConfig.lipana || { enabled: false, environment: 'sandbox' }), apiKey: e.target.value },
                                })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 pr-10"
                                placeholder="lip_sk_test_... or lip_sk_live_..."
                              />
                              <button
                                type="button"
                                onClick={() => setShowLipanaApiKey(!showLipanaApiKey)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 text-sm"
                              >
                                {showLipanaApiKey ? 'Hide' : 'Show'}
                              </button>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                              Your Lipana.dev API key (starts with lip_sk_test_ or lip_sk_live_)
                            </p>
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Webhook Secret (Optional, Encrypted)
                            </label>
                            <div className="relative">
                              <input
                                type={showLipanaWebhookSecret ? 'text' : 'password'}
                                value={paymentConfig.lipana?.webhookSecret || ''}
                                onChange={(e) => setPaymentConfig({
                                  ...paymentConfig,
                                  lipana: { ...(paymentConfig.lipana || { enabled: false, environment: 'sandbox' }), webhookSecret: e.target.value },
                                })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 pr-10"
                                placeholder="Webhook secret for signature verification"
                              />
                              <button
                                type="button"
                                onClick={() => setShowLipanaWebhookSecret(!showLipanaWebhookSecret)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 text-sm"
                              >
                                {showLipanaWebhookSecret ? 'Hide' : 'Show'}
                              </button>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                              Optional: Webhook secret for verifying webhook signatures
                            </p>
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Webhook URL (Optional)
                            </label>
                            <input
                              type="text"
                              value={paymentConfig.lipana?.webhookUrl || ''}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                lipana: { ...(paymentConfig.lipana || { enabled: false, environment: 'sandbox' }), webhookUrl: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              placeholder={`${process.env.NEXT_PUBLIC_APP_URL || 'https://your-domain.com'}/api/lipana/subscription-callback`}
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Leave empty to use default callback URL
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Stripe Configuration */}
                    <div className="border border-gray-200 rounded-lg p-4 mb-4">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h3 className="font-semibold text-gray-900">Stripe</h3>
                          <p className="text-sm text-gray-600">Configure Stripe payment integration</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentConfig.stripe.enabled}
                            onChange={(e) => setPaymentConfig({
                              ...paymentConfig,
                              stripe: { ...paymentConfig.stripe, enabled: e.target.checked },
                            })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>
                      {paymentConfig.stripe.enabled && (
                        <div className="space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Publishable Key
                            </label>
                            <input
                              type="text"
                              value={paymentConfig.stripe.publishableKey || ''}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                stripe: { ...paymentConfig.stripe, publishableKey: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              placeholder="pk_test_..."
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Secret Key (Encrypted)
                            </label>
                            <input
                              type="password"
                              value={paymentConfig.stripe.secretKey || ''}
                              onChange={(e) => setPaymentConfig({
                                ...paymentConfig,
                                stripe: { ...paymentConfig.stripe, secretKey: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                              placeholder="sk_test_..."
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Bank Transfer Configuration */}
                    <div className="border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <h3 className="font-semibold text-gray-900">Bank Transfer</h3>
                          <p className="text-sm text-gray-600">Configure bank transfer payment option</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentConfig.bankTransfer.enabled}
                            onChange={(e) => setPaymentConfig({
                              ...paymentConfig,
                              bankTransfer: { ...paymentConfig.bankTransfer, enabled: e.target.checked },
                            })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>
                      {paymentConfig.bankTransfer.enabled && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Account Details
                          </label>
                          <textarea
                            value={paymentConfig.bankTransfer.accountDetails || ''}
                            onChange={(e) => setPaymentConfig({
                              ...paymentConfig,
                              bankTransfer: { ...paymentConfig.bankTransfer, accountDetails: e.target.value },
                            })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            rows={4}
                            placeholder="Bank Name: ...&#10;Account Number: ...&#10;Account Name: ..."
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end mt-6">
                      <Button
                        onClick={handleSavePaymentConfig}
                        disabled={saving}
                        className="flex items-center gap-2"
                      >
                        <Save className="w-4 h-4" />
                        {saving ? 'Saving...' : 'Save Payment Configuration'}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Subscription Plans Tab */}
              {activeTab === 'plans' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Manage Subscription Plans</h2>
                    <p className="text-sm text-gray-600 mb-6">
                      Configure pricing and features for each subscription plan. Changes will apply to new subscriptions.
                    </p>
                    
                    <div className="grid md:grid-cols-2 gap-4">
                      {plans.map((plan) => (
                        <div
                          key={plan.plan}
                          className={`border-2 rounded-lg p-4 ${
                            editingPlan === plan.plan
                              ? 'border-blue-500 bg-blue-50'
                              : 'border-gray-200'
                          }`}
                        >
                          {editingPlan === plan.plan ? (
                            <div className="space-y-4">
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Plan Name
                                </label>
                                <input
                                  type="text"
                                  value={planFormData.name || ''}
                                  onChange={(e) => setPlanFormData({ ...planFormData, name: e.target.value })}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Price (KES/month)
                                </label>
                                <input
                                  type="number"
                                  value={planFormData.price || 0}
                                  onChange={(e) => setPlanFormData({ ...planFormData, price: parseFloat(e.target.value) || 0 })}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                  min="0"
                                  step="0.01"
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Max Branches (-1 for unlimited)
                                  </label>
                                  <input
                                    type="number"
                                    value={planFormData.maxBranches || 1}
                                    onChange={(e) => setPlanFormData({ ...planFormData, maxBranches: parseInt(e.target.value) || 1 })}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                    min="-1"
                                  />
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Max Users (-1 for unlimited)
                                  </label>
                                  <input
                                    type="number"
                                    value={planFormData.maxUsers || 1}
                                    onChange={(e) => setPlanFormData({ ...planFormData, maxUsers: parseInt(e.target.value) || 1 })}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                    min="-1"
                                  />
                                </div>
                              </div>
                              <div className="space-y-2">
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Features
                                </label>
                                {Object.entries(planFormData.features || {}).map(([key, value]) => (
                                  <label key={key} className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={value as boolean}
                                      onChange={(e) => setPlanFormData({
                                        ...planFormData,
                                        features: {
                                          ...planFormData.features,
                                          [key]: e.target.checked,
                                        } as any,
                                      })}
                                      className="rounded border-gray-300"
                                    />
                                    <span className="text-sm text-gray-700 capitalize">
                                      {key.replace(/([A-Z])/g, ' $1').trim()}
                                    </span>
                                  </label>
                                ))}
                              </div>
                              <div className="flex items-center gap-2">
                                <label className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={planFormData.isActive !== undefined ? planFormData.isActive : true}
                                    onChange={(e) => setPlanFormData({ ...planFormData, isActive: e.target.checked })}
                                    className="rounded border-gray-300"
                                  />
                                  <span className="text-sm text-gray-700">Active</span>
                                </label>
                              </div>
                              <div className="flex gap-2">
                                <Button
                                  onClick={handleSavePlan}
                                  disabled={saving}
                                  className="flex-1"
                                >
                                  <Save className="w-4 h-4 mr-2" />
                                  Save
                                </Button>
                                <Button
                                  onClick={() => {
                                    setEditingPlan(null);
                                    setPlanFormData({});
                                  }}
                                  variant="outline"
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center justify-between mb-2">
                                <h3 className="font-semibold text-gray-900">{plan.name}</h3>
                                {plan.isActive ? (
                                  <span className="bg-green-100 text-green-800 text-xs px-2 py-1 rounded-full">Active</span>
                                ) : (
                                  <span className="bg-gray-100 text-gray-800 text-xs px-2 py-1 rounded-full">Inactive</span>
                                )}
                              </div>
                              <p className="text-2xl font-bold text-gray-900 mb-4">
                                {formatCurrency(plan.price)}
                                <span className="text-sm font-normal text-gray-500">/month</span>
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
                                {Object.entries(plan.features).map(([key, value]) => (
                                  <div key={key} className="flex items-center gap-2">
                                    {value ? (
                                      <CheckCircle className="w-4 h-4 text-green-600" />
                                    ) : (
                                      <XCircle className="w-4 h-4 text-gray-400" />
                                    )}
                                    <span className={value ? 'text-gray-900' : 'text-gray-500'}>
                                      {key.replace(/([A-Z])/g, ' $1').trim()}
                                    </span>
                                  </div>
                                ))}
                              </div>
                              <Button
                                onClick={() => handleEditPlan(plan)}
                                variant="outline"
                                className="w-full"
                              >
                                Edit Plan
                              </Button>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* SMS Configuration Tab */}
              {activeTab === 'sms' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">SMS Provider Configuration</h2>
                    <p className="text-sm text-gray-600 mb-6">
                      Configure UMSComms SMS provider settings for the platform. All companies will use these API credentials when sending SMS. Companies only control enable/disable and event preferences.
                    </p>
                    
                    <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-6">
                      {/* Enable/Disable */}
                      <div className="flex items-center justify-between pb-4 border-b border-gray-200">
                        <div>
                          <h3 className="text-md font-semibold text-gray-900">Enable SMS Provider</h3>
                          <p className="text-sm text-gray-600 mt-1">Enable or disable SMS functionality platform-wide</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={smsConfig.umscomms?.enabled ?? false}
                            onChange={(e) => setSmsConfig({
                              ...smsConfig,
                              umscomms: {
                                ...smsConfig.umscomms,
                                enabled: e.target.checked,
                              },
                            })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>

                      {smsConfig.umscomms?.enabled && (
                        <>
                          {/* Default Credentials */}
                          <div className="space-y-4">
                            <h3 className="text-md font-semibold text-gray-900">Default Credentials (Optional)</h3>
                            <p className="text-sm text-gray-600">
                              These can be used as default values for companies. Companies can override with their own credentials.
                            </p>
                            
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                Default App ID
                              </label>
                              <input
                                type="text"
                                value={smsConfig.umscomms?.defaultAppId || ''}
                                onChange={(e) => setSmsConfig({
                                  ...smsConfig,
                                  umscomms: {
                                    ...smsConfig.umscomms,
                                    enabled: smsConfig.umscomms?.enabled ?? true,
                                    defaultAppId: e.target.value,
                                  },
                                })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                placeholder="UMSC803833"
                              />
                              <p className="text-xs text-gray-500 mt-1">
                                UMSComms App ID (e.g., UMSC803833)
                              </p>
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                Default API Key (Optional)
                              </label>
                              <div className="relative">
                                <input
                                  type={showSMSApiKey ? 'text' : 'password'}
                                  value={smsConfig.umscomms?.defaultApiKey || ''}
                                  onChange={(e) => setSmsConfig({
                                    ...smsConfig,
                                    umscomms: {
                                      ...smsConfig.umscomms,
                                      enabled: smsConfig.umscomms?.enabled ?? true,
                                      defaultApiKey: e.target.value,
                                    },
                                  })}
                                  className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                  placeholder="Enter default API key"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowSMSApiKey(!showSMSApiKey)}
                                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                  title={showSMSApiKey ? 'Hide API Key' : 'Show API Key'}
                                >
                                  {showSMSApiKey ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                </button>
                              </div>
                              <p className="text-xs text-gray-500 mt-1">
                                This will be encrypted before storage
                              </p>
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                Default Sender ID (Optional)
                              </label>
                              <input
                                type="text"
                                value={smsConfig.umscomms?.defaultSenderId || ''}
                                onChange={(e) => setSmsConfig({
                                  ...smsConfig,
                                  umscomms: {
                                    ...smsConfig.umscomms,
                                    enabled: smsConfig.umscomms?.enabled ?? true,
                                    defaultSenderId: e.target.value,
                                  },
                                })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                placeholder="e.g., BranchMaster"
                                maxLength={11}
                              />
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                Default API URL (Optional)
                              </label>
                              <input
                                type="text"
                                value={smsConfig.umscomms?.defaultApiUrl || ''}
                                onChange={(e) => setSmsConfig({
                                  ...smsConfig,
                                  umscomms: {
                                    ...smsConfig.umscomms,
                                    enabled: smsConfig.umscomms?.enabled ?? true,
                                    defaultApiUrl: e.target.value,
                                  },
                                })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                placeholder="https://comms.umeskiasoftwares.com"
                              />
                              <p className="text-xs text-gray-500 mt-1">
                                Leave empty to use default UMSComms API endpoint: https://comms.umeskiasoftwares.com
                              </p>
                            </div>
                          </div>

                          {/* Test SMS Section */}
                          <div className="border-t border-gray-200 pt-6 space-y-4">
                            <h3 className="text-md font-semibold text-gray-900">Test SMS</h3>
                            <p className="text-sm text-gray-600">
                              Send a test SMS to verify your configuration is working correctly.
                            </p>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                Phone Number *
                              </label>
                              <input
                                type="tel"
                                value={testSMSPhone}
                                onChange={(e) => setTestSMSPhone(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                placeholder="e.g., 254712345678 or 0712345678"
                              />
                              <p className="text-xs text-gray-500 mt-1">
                                Phone number in international format (254712345678) or local format (0712345678)
                              </p>
                            </div>
                          </div>

                          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                            <Button
                              onClick={handleSendTestSMS}
                              disabled={sendingTestSMS || saving || !smsConfig.umscomms?.defaultApiKey || !smsConfig.umscomms?.defaultAppId || !testSMSPhone.trim()}
                              variant="outline"
                              className="flex items-center gap-2"
                            >
                              <Send className="w-4 h-4" />
                              {sendingTestSMS ? 'Sending...' : 'Send Test SMS'}
                            </Button>
                            <Button
                              onClick={async () => {
                                try {
                                  setSaving(true);
                                  const config = await getPlatformConfig();
                                  
                                  // Encrypt API key before saving
                                  const encryptedApiKey = smsConfig.umscomms?.defaultApiKey
                                    ? encryptSMSCredential(smsConfig.umscomms.defaultApiKey)
                                    : undefined;
                                  
                                  // Remove undefined values from smsConfig before saving
                                  const cleanSmsConfig = {
                                    umscomms: {
                                      enabled: smsConfig.umscomms?.enabled ?? true,
                                      ...(encryptedApiKey && { defaultApiKey: encryptedApiKey }),
                                      ...(smsConfig.umscomms?.defaultAppId && { defaultAppId: smsConfig.umscomms.defaultAppId }),
                                      ...(smsConfig.umscomms?.defaultSenderId && { defaultSenderId: smsConfig.umscomms.defaultSenderId }),
                                      ...(smsConfig.umscomms?.defaultApiUrl && { defaultApiUrl: smsConfig.umscomms.defaultApiUrl }),
                                    },
                                  };
                                  
                                  await updatePlatformConfig({
                                    ...config,
                                    smsProvider: cleanSmsConfig,
                                  });
                                  setSuccess('SMS configuration saved successfully!');
                                  setTimeout(() => setSuccess(null), 3000);
                                } catch (err: any) {
                                  setError(err.message || 'Failed to save SMS configuration');
                                } finally {
                                  setSaving(false);
                                }
                              }}
                              disabled={saving || sendingTestSMS}
                              className="flex items-center gap-2"
                            >
                              <Save className="w-4 h-4" />
                              {saving ? 'Saving...' : 'Save SMS Configuration'}
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* All Subscriptions Tab */}
              {activeTab === 'subscriptions' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">All Subscriptions</h2>
                    <p className="text-sm text-gray-600 mb-6">
                      View and manage all company subscriptions across the platform.
                    </p>
                    
                    {subscriptions.length === 0 ? (
                      <div className="text-center py-12 bg-gray-50 rounded-lg">
                        <Users className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                        <p className="text-gray-600">No subscriptions found</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Company
                              </th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Plan
                              </th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Status
                              </th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                MRR
                              </th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Payment Method
                              </th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Next Billing
                              </th>
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {subscriptions.map((item) => (
                              <tr key={item.companyId} className="hover:bg-gray-50">
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900">{item.companyName}</div>
                                  <div className="text-xs text-gray-500">{item.companyId}</div>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className="text-sm text-gray-900 capitalize">{item.subscription.plan}</span>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  {getStatusBadge(item.subscription.status)}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className="text-sm font-semibold text-gray-900">
                                    {formatCurrency(item.subscription.billing.mrr)}
                                  </span>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className="text-sm text-gray-600 capitalize">
                                    {item.subscription.billing.paymentMethod.replace('_', ' ')}
                                  </span>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className="text-sm text-gray-600">
                                    {format(item.subscription.billing.nextBillingDate.toDate(), 'MMM dd, yyyy')}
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
              )}

              {/* Company Access Tab */}
              {activeTab === 'access' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 mb-4">Grant Company Access (Cash Payment)</h2>
                    <p className="text-sm text-gray-600 mb-6">
                      Grant access to companies that have paid in cash. Set the subscription plan, duration, and payment amount.
                    </p>

                    {/* Search */}
                    <div className="mb-6">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                        <input
                          type="text"
                          placeholder="Search companies..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        />
                      </div>
                    </div>

                    {/* Companies List */}
                    <div className="grid md:grid-cols-2 gap-4 mb-6">
                      {companies
                        .filter(company =>
                          company.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          company.email.toLowerCase().includes(searchTerm.toLowerCase())
                        )
                        .map((company) => (
                          <div
                            key={company.id}
                            className={`border-2 rounded-lg p-4 cursor-pointer transition-colors ${
                              selectedCompany?.id === company.id
                                ? 'border-blue-500 bg-blue-50'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                            onClick={() => {
                              setSelectedCompany(company);
                              setGrantAccessForm({
                                plan: company.subscription.plan,
                                months: 1,
                                amount: 0,
                                notes: '',
                              });
                            }}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <h3 className="font-semibold text-gray-900">{company.name}</h3>
                                <p className="text-sm text-gray-600 mt-1">{company.email}</p>
                                <p className="text-sm text-gray-500 mt-1">{company.phone}</p>
                                <div className="mt-2 flex items-center gap-2">
                                  <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                                    company.subscription.status === SubscriptionStatus.ACTIVE
                                      ? 'bg-green-100 text-green-700'
                                      : 'bg-gray-100 text-gray-700'
                                  }`}>
                                    {company.subscription.status}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    {company.subscription.plan}
                                  </span>
                                </div>
                              </div>
                              {selectedCompany?.id === company.id && (
                                <CheckCircle className="w-5 h-5 text-blue-600" />
                              )}
                            </div>
                          </div>
                        ))}
                    </div>

                    {/* Grant Access Form */}
                    {selectedCompany && (
                      <div className="bg-white border border-gray-200 rounded-lg p-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-4">
                          Grant Access: {selectedCompany.name}
                        </h3>

                        <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Subscription Plan *
                            </label>
                            <select
                              value={grantAccessForm.plan}
                              onChange={(e) => setGrantAccessForm({
                                ...grantAccessForm,
                                plan: e.target.value as SubscriptionPlan,
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                            >
                              <option value={SubscriptionPlan.FREE}>Free</option>
                              <option value={SubscriptionPlan.BASIC}>Basic</option>
                              <option value={SubscriptionPlan.PROFESSIONAL}>Professional</option>
                              <option value={SubscriptionPlan.ENTERPRISE}>Enterprise</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                Duration (Months) *
                              </label>
                              <input
                                type="number"
                                min="1"
                                value={grantAccessForm.months}
                                onChange={(e) => setGrantAccessForm({
                                  ...grantAccessForm,
                                  months: parseInt(e.target.value) || 1,
                                })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                              />
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                Amount Paid (KES) *
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={grantAccessForm.amount}
                                onChange={(e) => setGrantAccessForm({
                                  ...grantAccessForm,
                                  amount: parseFloat(e.target.value) || 0,
                                })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Notes (Optional)
                            </label>
                            <textarea
                              value={grantAccessForm.notes}
                              onChange={(e) => setGrantAccessForm({
                                ...grantAccessForm,
                                notes: e.target.value,
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                              rows={3}
                              placeholder="Payment reference, receipt number, etc."
                            />
                          </div>

                          <div className="flex gap-4 pt-4">
                            <Button
                              onClick={async () => {
                                if (!selectedCompany) return;
                                
                                try {
                                  setGrantingAccess(true);
                                  setError(null);
                                  
                                  await grantAccessWithCash(
                                    selectedCompany.id,
                                    grantAccessForm.plan,
                                    grantAccessForm.months,
                                    grantAccessForm.amount,
                                    grantAccessForm.notes
                                  );
                                  
                                  setSuccess(`Access granted to ${selectedCompany.name} successfully!`);
                                  setTimeout(() => setSuccess(null), 3000);
                                  
                                  // Reload data
                                  await loadData();
                                  
                                  // Reset form
                                  setGrantAccessForm({
                                    plan: SubscriptionPlan.BASIC,
                                    months: 1,
                                    amount: 0,
                                    notes: '',
                                  });
                                } catch (err: any) {
                                  setError(err.message || 'Failed to grant access');
                                } finally {
                                  setGrantingAccess(false);
                                }
                              }}
                              disabled={grantingAccess || !selectedCompany}
                              className="flex items-center gap-2"
                            >
                              <Key className="w-4 h-4" />
                              {grantingAccess ? 'Granting Access...' : 'Grant Access'}
                            </Button>
                            
                            <Button
                              onClick={() => {
                                setSelectedCompany(null);
                                setGrantAccessForm({
                                  plan: SubscriptionPlan.BASIC,
                                  months: 1,
                                  amount: 0,
                                  notes: '',
                                });
                              }}
                              variant="outline"
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {companies.length === 0 && (
                      <div className="text-center py-12 bg-gray-50 rounded-lg">
                        <Building2 className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                        <p className="text-gray-600">No companies found</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Website Content Tab */}
              {activeTab === 'website' && (
                <WebsiteContentEditor
                  websiteContent={websiteContent}
                  onUpdate={async (content) => {
                    try {
                      setSaving(true);
                      setWebsiteContent(content);
                      await updateWebsiteContent(content);
                      setSuccess('Website content saved successfully!');
                      setTimeout(() => setSuccess(null), 3000);
                    } catch (error: any) {
                      setError(error.message || 'Failed to save website content');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  saving={saving}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </SuperAdminGuard>
  );
}

// Website Content Editor Component
function WebsiteContentEditor({ 
  websiteContent, 
  onUpdate,
  saving
}: { 
  websiteContent: WebsiteContent; 
  onUpdate: (content: WebsiteContent) => Promise<void>;
  saving: boolean;
}) {
  const [selectedPage, setSelectedPage] = useState<'product' | 'pricing' | 'about' | 'contact' | 'support'>('product');

  const pages = [
    { id: 'product' as const, label: 'Product', icon: Package },
    { id: 'pricing' as const, label: 'Pricing', icon: DollarSign },
    { id: 'about' as const, label: 'About', icon: FileText },
    { id: 'contact' as const, label: 'Contact', icon: MessageSquare },
    { id: 'support' as const, label: 'Support', icon: Settings },
  ];

  const currentPageContent = websiteContent[selectedPage] || {};
  const defaultContent = getDefaultContent(selectedPage);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Website Content Management</h2>
        <p className="text-sm text-gray-600 mb-6">
          Manage the content displayed on your public website pages. If left empty, default content will be shown.
        </p>

        {/* Page Selection */}
        <div className="flex flex-wrap gap-2 mb-6">
          {pages.map((page) => {
            const Icon = page.icon;
            return (
              <button
                key={page.id}
                onClick={() => setSelectedPage(page.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg border-2 transition-colors ${
                  selectedPage === page.id
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-200 text-gray-700 hover:border-gray-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                {page.label}
              </button>
            );
          })}
        </div>

        {/* Content Editor */}
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Edit {pages.find(p => p.id === selectedPage)?.label} Page
          </h3>

          {selectedPage === 'product' && (
            <ProductPageEditor
              content={currentPageContent as any}
              defaultContent={defaultContent}
              onChange={(content) => onUpdate({ ...websiteContent, product: content })}
            />
          )}

          {selectedPage === 'pricing' && (
            <PricingPageEditor
              content={currentPageContent as any}
              defaultContent={defaultContent}
              onChange={(content) => onUpdate({ ...websiteContent, pricing: content })}
            />
          )}

          {selectedPage === 'about' && (
            <AboutPageEditor
              content={currentPageContent as any}
              defaultContent={defaultContent}
              onChange={(content) => onUpdate({ ...websiteContent, about: content })}
            />
          )}

          {selectedPage === 'contact' && (
            <ContactPageEditor
              content={currentPageContent as any}
              defaultContent={defaultContent}
              onChange={(content) => onUpdate({ ...websiteContent, contact: content })}
            />
          )}

          {selectedPage === 'support' && (
            <SupportPageEditor
              content={currentPageContent as any}
              defaultContent={defaultContent}
              onChange={(content) => onUpdate({ ...websiteContent, support: content })}
            />
          )}

          <div className="mt-6 flex justify-end">
            <Button
              onClick={() => onUpdate(websiteContent)}
              disabled={saving}
              className="flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Individual Page Editors (simplified - you can expand these)
function ProductPageEditor({ 
  content, 
  defaultContent, 
  onChange 
}: { 
  content: any; 
  defaultContent: any; 
  onChange: (content: any) => void;
}) {
  const [formData, setFormData] = useState({
    title: content?.title || defaultContent?.title || '',
    content: content?.content || defaultContent?.content || '',
    features: content?.features || defaultContent?.features || [],
  });

  const updateFormData = (updates: any) => {
    const newData = { ...formData, ...updates };
    setFormData(newData);
    onChange(newData);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
        <input
          type="text"
          value={formData.title}
          onChange={(e) => updateFormData({ title: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          placeholder="Page title"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Content (HTML allowed)</label>
        <textarea
          value={formData.content}
          onChange={(e) => updateFormData({ content: e.target.value })}
          rows={8}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
          placeholder="HTML content"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Features (one per line)</label>
        <textarea
          value={formData.features.join('\n')}
          onChange={(e) => updateFormData({ features: e.target.value.split('\n').filter(f => f.trim()) })}
          rows={6}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          placeholder="Feature 1&#10;Feature 2&#10;..."
        />
      </div>
    </div>
  );
}

function PricingPageEditor({ 
  content, 
  defaultContent, 
  onChange 
}: { 
  content: any; 
  defaultContent: any; 
  onChange: (content: any) => void;
}) {
  const [formData, setFormData] = useState({
    title: content?.title || defaultContent?.title || '',
    subtitle: content?.subtitle || defaultContent?.subtitle || '',
    content: content?.content || defaultContent?.content || '',
  });

  const updateFormData = (updates: any) => {
    const newData = { ...formData, ...updates };
    setFormData(newData);
    onChange(newData);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
        <input
          type="text"
          value={formData.title}
          onChange={(e) => updateFormData({ title: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Subtitle</label>
        <input
          type="text"
          value={formData.subtitle}
          onChange={(e) => updateFormData({ subtitle: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Content (HTML allowed)</label>
        <textarea
          value={formData.content}
          onChange={(e) => updateFormData({ content: e.target.value })}
          rows={8}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
        />
      </div>
    </div>
  );
}

function AboutPageEditor({ 
  content, 
  defaultContent, 
  onChange 
}: { 
  content: any; 
  defaultContent: any; 
  onChange: (content: any) => void;
}) {
  const [formData, setFormData] = useState({
    title: content?.title || defaultContent?.title || '',
    content: content?.content || defaultContent?.content || '',
    mission: content?.mission || defaultContent?.mission || '',
    vision: content?.vision || defaultContent?.vision || '',
    values: content?.values || defaultContent?.values || [],
  });

  const updateFormData = (updates: any) => {
    const newData = { ...formData, ...updates };
    setFormData(newData);
    onChange(newData);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
        <input
          type="text"
          value={formData.title}
          onChange={(e) => updateFormData({ title: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Content (HTML allowed)</label>
        <textarea
          value={formData.content}
          onChange={(e) => updateFormData({ content: e.target.value })}
          rows={6}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Mission</label>
        <textarea
          value={formData.mission}
          onChange={(e) => updateFormData({ mission: e.target.value })}
          rows={3}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Vision</label>
        <textarea
          value={formData.vision}
          onChange={(e) => updateFormData({ vision: e.target.value })}
          rows={3}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Values (one per line)</label>
        <textarea
          value={formData.values.join('\n')}
          onChange={(e) => updateFormData({ values: e.target.value.split('\n').filter(v => v.trim()) })}
          rows={5}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
    </div>
  );
}

function ContactPageEditor({ 
  content, 
  defaultContent, 
  onChange 
}: { 
  content: any; 
  defaultContent: any; 
  onChange: (content: any) => void;
}) {
  const [formData, setFormData] = useState({
    title: content?.title || defaultContent?.title || '',
    content: content?.content || defaultContent?.content || '',
    email: content?.email || defaultContent?.email || '',
    phone: content?.phone || defaultContent?.phone || '',
    address: content?.address || defaultContent?.address || '',
    officeHours: content?.officeHours || defaultContent?.officeHours || '',
  });

  const updateFormData = (updates: any) => {
    const newData = { ...formData, ...updates };
    setFormData(newData);
    onChange(newData);
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
        <input
          type="text"
          value={formData.title}
          onChange={(e) => updateFormData({ title: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Content (HTML allowed)</label>
        <textarea
          value={formData.content}
          onChange={(e) => updateFormData({ content: e.target.value })}
          rows={4}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
        />
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input
            type="email"
            value={formData.email}
            onChange={(e) => updateFormData({ email: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
          <input
            type="tel"
            value={formData.phone}
            onChange={(e) => updateFormData({ phone: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
        <input
          type="text"
          value={formData.address}
          onChange={(e) => updateFormData({ address: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Office Hours</label>
        <input
          type="text"
          value={formData.officeHours}
          onChange={(e) => updateFormData({ officeHours: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          placeholder="e.g., Monday - Friday: 9:00 AM - 5:00 PM"
        />
      </div>
    </div>
  );
}

function SupportPageEditor({ 
  content, 
  defaultContent, 
  onChange 
}: { 
  content: any; 
  defaultContent: any; 
  onChange: (content: any) => void;
}) {
  const [formData, setFormData] = useState({
    title: content?.title || defaultContent?.title || '',
    content: content?.content || defaultContent?.content || '',
    email: content?.email || defaultContent?.email || '',
    phone: content?.phone || defaultContent?.phone || '',
    faq: content?.faq || defaultContent?.faq || [],
  });

  const updateFormData = (updates: any) => {
    const newData = { ...formData, ...updates };
    setFormData(newData);
    onChange(newData);
  };

  const updateFaq = (index: number, field: 'question' | 'answer', value: string) => {
    const newFaq = [...formData.faq];
    newFaq[index] = { ...newFaq[index], [field]: value };
    updateFormData({ faq: newFaq });
  };

  const addFaq = () => {
    updateFormData({ faq: [...formData.faq, { question: '', answer: '' }] });
  };

  const removeFaq = (index: number) => {
    updateFormData({ faq: formData.faq.filter((_: any, i: number) => i !== index) });
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
        <input
          type="text"
          value={formData.title}
          onChange={(e) => updateFormData({ title: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Content (HTML allowed)</label>
        <textarea
          value={formData.content}
          onChange={(e) => updateFormData({ content: e.target.value })}
          rows={4}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
        />
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Support Email</label>
          <input
            type="email"
            value={formData.email}
            onChange={(e) => updateFormData({ email: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Support Phone</label>
          <input
            type="tel"
            value={formData.phone}
            onChange={(e) => updateFormData({ phone: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
      </div>
      <div>
        <div className="flex justify-between items-center mb-2">
          <label className="block text-sm font-medium text-gray-700">FAQ Items</label>
          <button
            type="button"
            onClick={addFaq}
            className="text-sm text-blue-600 hover:text-blue-700"
          >
            + Add FAQ
          </button>
        </div>
        <div className="space-y-3">
          {formData.faq.map((item: any, index: number) => (
            <div key={index} className="border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium text-gray-700">FAQ #{index + 1}</span>
                <button
                  type="button"
                  onClick={() => removeFaq(index)}
                  className="text-sm text-red-600 hover:text-red-700"
                >
                  Remove
                </button>
              </div>
              <input
                type="text"
                value={item.question}
                onChange={(e) => updateFaq(index, 'question', e.target.value)}
                placeholder="Question"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg mb-2"
              />
              <textarea
                value={item.answer}
                onChange={(e) => updateFaq(index, 'answer', e.target.value)}
                placeholder="Answer"
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
          ))}
          {formData.faq.length === 0 && (
            <p className="text-sm text-gray-500 text-center py-4">No FAQ items. Click "Add FAQ" to add one.</p>
          )}
        </div>
      </div>
    </div>
  );
}

