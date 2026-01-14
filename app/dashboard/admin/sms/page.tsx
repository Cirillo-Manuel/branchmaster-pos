'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getCompany, updateCompany } from '@/lib/services/companies';
import { hasFeatureAccess } from '@/lib/services/subscription';
import { Company, SMSConfiguration } from '@/types';
import Button from '@/components/ui/button';
import AdminGuard from '@/components/admin/AdminGuard';
import FeatureGuard from '@/components/subscription/FeatureGuard';
import { ArrowLeft, Save, AlertCircle, CheckCircle, MessageSquare, Key, TestTube, Send, Eye, EyeOff } from 'lucide-react';
import SMSBillingWarning from '@/components/sms/SMSBillingWarning';
import { sendSMS, testSMSConnection, SMSConfig } from '@/lib/services/sms';

export default function SMSPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [hasSMSAccess, setHasSMSAccess] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  
  const [config, setConfig] = useState<SMSConfiguration>({
    enabled: false,
    subscribed: false,
    apiKey: '',
    appId: '',
    senderId: 'UMS_SMS',
    apiUrl: 'https://comms.umeskiasoftwares.com',
    events: {
      saleCompleted: true,
      paymentReceived: false,
      invoiceGenerated: false,
      lowStockAlert: false,
      orderPlaced: false,
      deliveryCompleted: false,
    },
  });

  const [smsForm, setSmsForm] = useState({
    phone: '',
    message: '',
  });

  useEffect(() => {
    if (companyId) {
      checkAccessAndLoadConfig();
    }
  }, [companyId]);

  const checkAccessAndLoadConfig = async () => {
    if (!companyId) return;
    
    try {
      setLoading(true);
      
      // Check subscription access
      const access = await hasFeatureAccess(companyId, 'smsNotifications');
      setHasSMSAccess(access);
      
      if (access) {
        await loadConfig();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load SMS configuration');
    } finally {
      setLoading(false);
    }
  };

  const loadConfig = async () => {
    if (!companyId) return;
    
    try {
      const company = await getCompany(companyId);
      if (company && company.settings.sms) {
        // Ensure subscribed property is set based on subscription status
        const { isSMSBillingActive } = await import('@/lib/services/sms-usage');
        const isSubscribed = await isSMSBillingActive(companyId);
        
        setConfig({
          ...company.settings.sms,
          subscribed: isSubscribed,
          apiKey: company.settings.sms.apiKey || '',
          appId: company.settings.sms.appId || '',
          senderId: company.settings.sms.senderId || 'UMS_SMS',
          apiUrl: company.settings.sms.apiUrl || 'https://comms.umeskiasoftwares.com',
        });
      } else {
        // If no SMS config exists, check subscription status for default
        const { isSMSBillingActive } = await import('@/lib/services/sms-usage');
        const isSubscribed = await isSMSBillingActive(companyId);
        
        setConfig(prev => ({
          ...prev,
          subscribed: isSubscribed,
          apiKey: prev.apiKey || '',
          appId: prev.appId || '',
          senderId: prev.senderId || 'UMS_SMS',
          apiUrl: prev.apiUrl || 'https://comms.umeskiasoftwares.com',
        }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load SMS configuration');
    }
  };

  const handleInputChange = (field: keyof SMSConfiguration, value: any) => {
    setConfig(prev => ({
      ...prev,
      [field]: value,
    }));
    setError(null);
  };

  const handleEventToggle = (event: keyof SMSConfiguration['events']) => {
    setConfig(prev => ({
      ...prev,
      events: {
        ...prev.events,
        [event]: !prev.events[event],
      },
    }));
  };

  const handleSMSFormChange = (field: 'phone' | 'message', value: string) => {
    setSmsForm(prev => ({
      ...prev,
      [field]: value,
    }));
    setError(null);
    setSuccess(null);
  };

  const handleTestConnection = async () => {
    if (!config.apiKey || !config.appId) {
      setError('Please enter API Key and App ID');
      return;
    }

    try {
      setTesting(true);
      setError(null);
      setSuccess(null);

      const credentials: SMSConfig = {
        apiKey: config.apiKey,
        appId: config.appId,
        senderId: config.senderId,
        apiUrl: config.apiUrl,
      };

      const result = await testSMSConnection(credentials);

      if (result.success) {
        setSuccess(result.message);
      } else {
        setError(result.message);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to test connection');
    } finally {
      setTesting(false);
    }
  };

  const handleSendSMS = async () => {
    if (!config.apiKey || !config.appId) {
      setError('Please enter API Key and App ID');
      return;
    }

    if (!smsForm.phone || !smsForm.message) {
      setError('Please enter phone number and message');
      return;
    }

    try {
      setSending(true);
      setError(null);
      setSuccess(null);

      const credentials: SMSConfig = {
        apiKey: config.apiKey,
        appId: config.appId,
        senderId: config.senderId,
        apiUrl: config.apiUrl,
      };

      const result = await sendSMS(credentials, {
        to: smsForm.phone,
        message: smsForm.message,
        from: config.senderId,
      });

      if (result.success) {
        setSuccess(`SMS sent successfully! Message ID: ${result.messageId || 'N/A'}`);
        setSmsForm({ phone: '', message: '' });
      } else {
        setError(result.errorMessage || 'Failed to send SMS');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send SMS');
    } finally {
      setSending(false);
    }
  };

  const handleSave = async () => {
    if (!companyId) return;

    try {
      setSaving(true);
      setError(null);
      setSuccess(null);

      const company = await getCompany(companyId);
      if (!company) {
        setError('Company not found');
        return;
      }

      await updateCompany(companyId, {
        settings: {
          ...company.settings,
          sms: config,
        },
      });

      setSuccess('SMS configuration saved successfully!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to save SMS configuration');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AdminGuard>
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading SMS configuration...</p>
          </div>
        </div>
      </AdminGuard>
    );
  }

  return (
    <AdminGuard>
      <FeatureGuard feature="smsNotifications">
        <div className="min-h-screen bg-gray-50">
          <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
            {/* Header */}
            <div className="mb-6">
              <button
                onClick={() => router.back()}
                className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4"
              >
                <ArrowLeft className="w-5 h-5" />
                Back
              </button>
              <div className="flex items-center gap-3">
                <MessageSquare className="w-8 h-8 text-blue-600" />
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">SMS Notifications</h1>
                  <p className="text-gray-600 mt-1">
                    Enable SMS notifications and configure which events trigger SMS. 
                    SMS API is managed by the platform owner.
                  </p>
                </div>
              </div>
            </div>

            {/* SMS Billing Warning */}
            <SMSBillingWarning />

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
                  <p className="text-red-800">{error}</p>
                </div>
              </div>
            )}

            {success && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
                <div className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
                  <p className="text-green-800">{success}</p>
                </div>
              </div>
            )}

            {/* Configuration Form */}
            <div className="bg-white rounded-lg shadow p-6 space-y-6">
              {/* Enable/Disable Toggle */}
              <div className="flex items-center justify-between pb-4 border-b border-gray-200">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Enable SMS Notifications</h2>
                  <p className="text-sm text-gray-600 mt-1">
                    Turn SMS notifications on or off. Requires active SMS subscription.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.enabled}
                    onChange={(e) => handleInputChange('enabled', e.target.checked)}
                    className="sr-only peer"
                    disabled={!hasSMSAccess}
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 peer-disabled:opacity-50"></div>
                </label>
              </div>

              {!hasSMSAccess && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <p className="text-sm text-yellow-800">
                    SMS notifications require an active SMS subscription. 
                    <a href="/dashboard/admin/sms-billing" className="underline ml-1">Subscribe to SMS service</a>
                  </p>
                </div>
              )}

              {config.enabled && hasSMSAccess && (
                <>
                  {/* UMSComm Credentials Configuration */}
                  <div className="border-t border-gray-200 pt-6">
                    <div className="flex items-center gap-3 mb-4">
                      <Key className="w-5 h-5 text-blue-600" />
                      <h3 className="text-md font-semibold text-gray-900">UMSComm Credentials</h3>
                    </div>
                    <p className="text-sm text-gray-600 mb-4">
                      Configure your UMSComm API credentials. Leave empty to use platform defaults.
                    </p>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          App ID (Optional)
                        </label>
                        <input
                          type="text"
                          value={config.appId || ''}
                          onChange={(e) => handleInputChange('appId', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="e.g., UMSC803833"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Your UMSComm App ID (leave empty to use platform default)
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          API Key (Optional)
                        </label>
                        <div className="relative">
                          <input
                            type={showApiKey ? 'text' : 'password'}
                            value={config.apiKey || ''}
                            onChange={(e) => handleInputChange('apiKey', e.target.value)}
                            className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="Enter your API Key"
                          />
                          <button
                            type="button"
                            onClick={() => setShowApiKey(!showApiKey)}
                            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                            {showApiKey ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                          </button>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          Your UMSComm API Key (will be encrypted, leave empty to use platform default)
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Sender ID (Optional)
                        </label>
                        <input
                          type="text"
                          value={config.senderId || 'UMS_SMS'}
                          onChange={(e) => handleInputChange('senderId', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="UMS_SMS"
                          maxLength={11}
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Sender ID for SMS (default: UMS_SMS, max 11 characters)
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          API URL (Optional)
                        </label>
                        <input
                          type="text"
                          value={config.apiUrl || 'https://comms.umeskiasoftwares.com'}
                          onChange={(e) => handleInputChange('apiUrl', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="https://comms.umeskiasoftwares.com"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          UMSComm API endpoint URL (default: https://comms.umeskiasoftwares.com)
                        </p>
                      </div>

                      <div className="flex justify-end pt-2">
                        <Button
                          onClick={handleTestConnection}
                          disabled={testing || !config.apiKey || !config.appId}
                          variant="outline"
                          className="flex items-center gap-2"
                        >
                          <TestTube className="w-4 h-4" />
                          {testing ? 'Testing...' : 'Test Connection'}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Send SMS Form */}
                  <div className="border-t border-gray-200 pt-6">
                    <div className="flex items-center gap-3 mb-4">
                      <MessageSquare className="w-5 h-5 text-blue-600" />
                      <h3 className="text-md font-semibold text-gray-900">Send SMS</h3>
                    </div>
                    <p className="text-sm text-gray-600 mb-4">
                      Send a test SMS message using your configured credentials
                    </p>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Phone Number *
                        </label>
                        <input
                          type="tel"
                          required
                          value={smsForm.phone}
                          onChange={(e) => handleSMSFormChange('phone', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="e.g., 254712345678 or 0712345678"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          Phone number in international format (254712345678) or local format (0712345678)
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Message *
                        </label>
                        <textarea
                          required
                          value={smsForm.message}
                          onChange={(e) => handleSMSFormChange('message', e.target.value)}
                          rows={4}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          placeholder="Enter your SMS message (max 160 characters recommended)"
                          maxLength={500}
                        />
                        <p className="text-xs text-gray-500 mt-1">
                          {smsForm.message.length}/500 characters
                        </p>
                      </div>

                      <div className="flex justify-end pt-2">
                        <Button
                          onClick={handleSendSMS}
                          disabled={sending || (!config.apiKey || !config.appId) || !smsForm.phone || !smsForm.message}
                          className="flex items-center gap-2"
                        >
                          <Send className="w-4 h-4" />
                          {sending ? 'Sending...' : 'Send SMS'}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* SMS Events Configuration */}
                  <div className="border-t border-gray-200 pt-6">
                    <h3 className="text-md font-semibold text-gray-900 mb-4">SMS Event Triggers</h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Select which events should trigger SMS notifications to customers
                    </p>
                    
                    <div className="space-y-3">
                      {Object.entries(config.events).map(([event, enabled]) => (
                        <label
                          key={event}
                          className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
                        >
                          <div>
                            <p className="font-medium text-gray-900 capitalize">
                              {event.replace(/([A-Z])/g, ' $1').trim()}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                              {event === 'saleCompleted' && 'Send SMS when a sale transaction is completed'}
                              {event === 'paymentReceived' && 'Send SMS when a payment is received'}
                              {event === 'invoiceGenerated' && 'Send SMS when an invoice is generated'}
                              {event === 'lowStockAlert' && 'Send SMS for low stock alerts'}
                              {event === 'orderPlaced' && 'Send SMS when an order is placed'}
                              {event === 'deliveryCompleted' && 'Send SMS when delivery is completed'}
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() => handleEventToggle(event as keyof SMSConfiguration['events'])}
                            className="rounded"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Info Box */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h4 className="font-medium text-blue-900 mb-2">About SMS Service</h4>
                    <ul className="text-sm text-blue-800 space-y-1">
                      <li>• Configure your own UMSComm credentials or use platform defaults</li>
                      <li>• Test your connection before sending SMS</li>
                      <li>• Select which events should trigger SMS notifications</li>
                      <li>• Phone numbers should be in international format (254712345678) or local format (0712345678)</li>
                      <li>• SMS messages are limited to 160 characters per SMS</li>
                      <li>• SMS usage is tracked and billed monthly</li>
                      <li>• View usage and billing at <a href="/dashboard/admin/sms-billing" className="underline">SMS Billing</a></li>
                    </ul>
                  </div>
                </>
              )}

              {/* Save Button */}
              <div className="flex justify-end pt-4 border-t border-gray-200">
                <Button
                  onClick={handleSave}
                  disabled={saving || !hasSMSAccess}
                  className="flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Configuration'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </FeatureGuard>
    </AdminGuard>
  );
}
