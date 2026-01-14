'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getCompany, updateCompany } from '@/lib/services/companies';
import { getAutomationConfig, updateAutomationConfig, sendBalanceReminders, sendPreDeliveryOrderRequests } from '@/lib/services/automation';
import { hasFeatureAccess } from '@/lib/services/subscription';
import { AutomationConfig } from '@/types';
import Button from '@/components/ui/button';
import AdminGuard from '@/components/admin/AdminGuard';
import FeatureGuard from '@/components/subscription/FeatureGuard';
import { ArrowLeft, Save, TestTube, AlertCircle, CheckCircle, Settings, Bell, Clock, Users, Truck } from 'lucide-react';

export default function AutomationPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ type: string; success: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasSMSAccess, setHasSMSAccess] = useState(false);
  
  const [config, setConfig] = useState<AutomationConfig>({
    enabled: false,
    balanceReminders: {
      enabled: false,
      frequency: 'daily',
      minBalance: 1000,
      maxDaysSinceLastReminder: 7,
      sendTime: '09:00',
    },
    preDeliveryOrderRequests: {
      enabled: false,
      daysBeforeDelivery: 1,
      sendTime: '08:00',
      onlyRemoteCustomers: true,
    },
    lowStockAlerts: {
      enabled: false,
      checkFrequency: 'daily',
      sendTime: '10:00',
    },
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
      setError(err.message || 'Failed to load automation configuration');
    } finally {
      setLoading(false);
    }
  };

  const loadConfig = async () => {
    if (!companyId) return;
    
    try {
      const automationConfig = await getAutomationConfig(companyId);
      if (automationConfig) {
        setConfig(automationConfig);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load automation configuration');
    }
  };

  const handleSave = async () => {
    if (!companyId) return;

    try {
      setSaving(true);
      setError(null);

      await updateAutomationConfig(companyId, config);
      
      alert('Automation configuration saved successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to save automation configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleTestBalanceReminders = async () => {
    if (!companyId) return;

    try {
      setTesting(true);
      setError(null);
      setTestResult(null);

      const result = await sendBalanceReminders(companyId);
      
      setTestResult({
        type: 'balanceReminders',
        success: result.sent > 0,
        message: `Test completed: ${result.sent} sent, ${result.failed} failed. ${result.errors.length > 0 ? 'Errors: ' + result.errors.join(', ') : ''}`,
      });
    } catch (err: any) {
      setTestResult({
        type: 'balanceReminders',
        success: false,
        message: err.message || 'Failed to test balance reminders',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleTestPreDelivery = async () => {
    if (!companyId) return;

    try {
      setTesting(true);
      setError(null);
      setTestResult(null);

      const result = await sendPreDeliveryOrderRequests(companyId);
      
      setTestResult({
        type: 'preDelivery',
        success: result.sent > 0,
        message: `Test completed: ${result.sent} sent, ${result.failed} failed. ${result.errors.length > 0 ? 'Errors: ' + result.errors.join(', ') : ''}`,
      });
    } catch (err: any) {
      setTestResult({
        type: 'preDelivery',
        success: false,
        message: err.message || 'Failed to test pre-delivery requests',
      });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <AdminGuard>
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading automation configuration...</p>
          </div>
        </div>
      </AdminGuard>
    );
  }

  return (
    <AdminGuard>
      <FeatureGuard feature="smsNotifications">
        <div className="min-h-screen bg-gray-50 p-6">
          <div className="max-w-4xl mx-auto">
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
                <Settings className="w-8 h-8 text-blue-600" />
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Automation Settings</h1>
                  <p className="text-gray-600 mt-1">Configure automated SMS reminders and notifications</p>
                </div>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
                  <p className="text-red-800">{error}</p>
                </div>
              </div>
            )}

            {testResult && (
              <div className={`border rounded-lg p-4 mb-6 ${
                testResult.success 
                  ? 'bg-green-50 border-green-200' 
                  : 'bg-red-50 border-red-200'
              }`}>
                <div className="flex items-start gap-3">
                  {testResult.success ? (
                    <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
                  )}
                  <p className={testResult.success ? 'text-green-800' : 'text-red-800'}>
                    {testResult.message}
                  </p>
                </div>
              </div>
            )}

            {/* Main Configuration */}
            <div className="bg-white rounded-lg shadow p-6 space-y-6 mb-6">
              {/* Enable/Disable Toggle */}
              <div className="flex items-center justify-between pb-4 border-b border-gray-200">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Enable Automation</h2>
                  <p className="text-sm text-gray-600 mt-1">Turn all automated tasks on or off</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.enabled}
                    onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {config.enabled && (
                <>
                  {/* Balance Reminders */}
                  <div className="border border-gray-200 rounded-lg p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <Bell className="w-5 h-5 text-blue-600" />
                        <div>
                          <h3 className="text-md font-semibold text-gray-900">Balance Reminders</h3>
                          <p className="text-sm text-gray-600">Automatically send SMS reminders to customers with outstanding balances</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.balanceReminders.enabled}
                          onChange={(e) => setConfig({
                            ...config,
                            balanceReminders: { ...config.balanceReminders, enabled: e.target.checked },
                          })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>

                    {config.balanceReminders.enabled && (
                      <div className="space-y-4 mt-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Frequency
                            </label>
                            <select
                              value={config.balanceReminders.frequency}
                              onChange={(e) => setConfig({
                                ...config,
                                balanceReminders: { ...config.balanceReminders, frequency: e.target.value as any },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                            >
                              <option value="daily">Daily</option>
                              <option value="weekly">Weekly</option>
                              <option value="monthly">Monthly</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Send Time
                            </label>
                            <input
                              type="time"
                              value={config.balanceReminders.sendTime}
                              onChange={(e) => setConfig({
                                ...config,
                                balanceReminders: { ...config.balanceReminders, sendTime: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Minimum Balance (KES)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={config.balanceReminders.minBalance}
                            onChange={(e) => setConfig({
                              ...config,
                              balanceReminders: { ...config.balanceReminders, minBalance: parseFloat(e.target.value) || 0 },
                            })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Message Template (Optional)
                          </label>
                          <textarea
                            value={config.balanceReminders.messageTemplate || ''}
                            onChange={(e) => setConfig({
                              ...config,
                              balanceReminders: { ...config.balanceReminders, messageTemplate: e.target.value },
                            })}
                            rows={3}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                            placeholder="Dear {name}, You have an outstanding balance of {balance}. Please settle at your earliest convenience."
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            Use {'{name}'} for customer name and {'{balance}'} for balance amount
                          </p>
                        </div>
                        <Button
                          onClick={handleTestBalanceReminders}
                          disabled={testing}
                          variant="outline"
                          className="flex items-center gap-2"
                        >
                          <TestTube className="w-4 h-4" />
                          {testing ? 'Testing...' : 'Test Balance Reminders'}
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Pre-Delivery Order Requests */}
                  <div className="border border-gray-200 rounded-lg p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <Truck className="w-5 h-5 text-blue-600" />
                        <div>
                          <h3 className="text-md font-semibold text-gray-900">Pre-Delivery Order Requests</h3>
                          <p className="text-sm text-gray-600">Send order reminders to remote customers before delivery day</p>
                        </div>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.preDeliveryOrderRequests.enabled}
                          onChange={(e) => setConfig({
                            ...config,
                            preDeliveryOrderRequests: { ...config.preDeliveryOrderRequests, enabled: e.target.checked },
                          })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>

                    {config.preDeliveryOrderRequests.enabled && (
                      <div className="space-y-4 mt-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Days Before Delivery
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={config.preDeliveryOrderRequests.daysBeforeDelivery}
                              onChange={(e) => setConfig({
                                ...config,
                                preDeliveryOrderRequests: { ...config.preDeliveryOrderRequests, daysBeforeDelivery: parseInt(e.target.value) || 1 },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Send Time
                            </label>
                            <input
                              type="time"
                              value={config.preDeliveryOrderRequests.sendTime}
                              onChange={(e) => setConfig({
                                ...config,
                                preDeliveryOrderRequests: { ...config.preDeliveryOrderRequests, sendTime: e.target.value },
                              })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={config.preDeliveryOrderRequests.onlyRemoteCustomers}
                              onChange={(e) => setConfig({
                                ...config,
                                preDeliveryOrderRequests: { ...config.preDeliveryOrderRequests, onlyRemoteCustomers: e.target.checked },
                              })}
                              className="rounded"
                            />
                            <span className="text-sm text-gray-700">Only send to remote customers</span>
                          </label>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Message Template (Optional)
                          </label>
                          <textarea
                            value={config.preDeliveryOrderRequests.messageTemplate || ''}
                            onChange={(e) => setConfig({
                              ...config,
                              preDeliveryOrderRequests: { ...config.preDeliveryOrderRequests, messageTemplate: e.target.value },
                            })}
                            rows={3}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                            placeholder="Dear {name}, Please place your order for delivery on {deliveryDate}. Contact us to place your order."
                          />
                          <p className="text-xs text-gray-500 mt-1">
                            Use {'{name}'} for customer name and {'{deliveryDate}'} for delivery date
                          </p>
                        </div>
                        <Button
                          onClick={handleTestPreDelivery}
                          disabled={testing}
                          variant="outline"
                          className="flex items-center gap-2"
                        >
                          <TestTube className="w-4 h-4" />
                          {testing ? 'Testing...' : 'Test Pre-Delivery Requests'}
                        </Button>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Save Button */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <Button
                  onClick={() => router.back()}
                  variant="outline"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Configuration'}
                </Button>
              </div>
            </div>

            {/* Information Section */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-blue-900 mb-2">About Automation</p>
                  <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
                    <li>Automations run automatically via scheduled cron jobs</li>
                    <li>Balance reminders are sent to customers with outstanding balances</li>
                    <li>Pre-delivery requests are sent to remote customers before delivery day</li>
                    <li>All automations respect your SMS notification settings</li>
                    <li>Use the test buttons to verify your configuration before enabling</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </FeatureGuard>
    </AdminGuard>
  );
}

