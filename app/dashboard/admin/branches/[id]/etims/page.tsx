'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getBranch, updateBranch } from '@/lib/services/branches';
import { testETIMSConnection, encryptETIMSCredentials, validateETIMSConfiguration } from '@/lib/services/etims';
import { ETIMSConfiguration } from '@/types';
import Button from '@/components/ui/button';
import AdminGuard from '@/components/admin/AdminGuard';
import FeatureGuard from '@/components/subscription/FeatureGuard';
import { ArrowLeft, Save, TestTube, AlertCircle, CheckCircle, Eye, EyeOff } from 'lucide-react';

export default function BranchETIMSPage() {
  const router = useRouter();
  const params = useParams();
  const branchId = params.id as string;
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showApiSecret, setShowApiSecret] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const [config, setConfig] = useState<ETIMSConfiguration>({
    deviceId: '',
    controlUnitId: '',
    apiKey: '',
    apiSecret: '',
    environment: 'sandbox',
    isActive: false,
    syncStatus: 'disabled',
  });

  useEffect(() => {
    loadBranchData();
  }, [branchId]);

  const loadBranchData = async () => {
    try {
      setLoading(true);
      const branch = await getBranch(branchId);
      
      if (!branch) {
        setError('Branch not found');
        return;
      }

      if (branch.settings.etims) {
        // Decrypt credentials for display (only if user has permission)
        setConfig({
          ...branch.settings.etims,
          apiKey: branch.settings.etims.apiKey ? '••••••••' : '',
          apiSecret: branch.settings.etims.apiSecret ? '••••••••' : '',
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load branch data');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof ETIMSConfiguration, value: any) => {
    setConfig(prev => ({
      ...prev,
      [field]: value,
    }));
    setTestResult(null);
    setError(null);
  };

  const handleApiKeyChange = (value: string) => {
    // If showing masked value, don't update
    if (config.apiKey === '••••••••' && !showApiKey) {
      return;
    }
    handleInputChange('apiKey', value);
  };

  const handleApiSecretChange = (value: string) => {
    // If showing masked value, don't update
    if (config.apiSecret === '••••••••' && !showApiSecret) {
      return;
    }
    handleInputChange('apiSecret', value);
  };

  const handleTestConnection = async () => {
    try {
      setTesting(true);
      setTestResult(null);
      setError(null);

      // Prepare config for testing (encrypt if new values)
      const testConfig: ETIMSConfiguration = {
        ...config,
        apiKey: config.apiKey === '••••••••' ? '' : encryptETIMSCredentials(config.apiKey),
        apiSecret: config.apiSecret === '••••••••' ? '' : encryptETIMSCredentials(config.apiSecret),
      };

      const result = await testETIMSConnection(testConfig);
      setTestResult(result);
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Failed to test connection',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);

      // Validate configuration
      const validation = validateETIMSConfiguration({
        ...config,
        apiKey: config.apiKey === '••••••••' ? '' : config.apiKey,
        apiSecret: config.apiSecret === '••••••••' ? '' : config.apiSecret,
      });

      if (!validation.valid) {
        setError(`Validation failed: ${validation.errors.join(', ')}`);
        return;
      }

      // Get current branch
      const branch = await getBranch(branchId);
      if (!branch) {
        setError('Branch not found');
        return;
      }

      // Encrypt credentials before saving
      const encryptedConfig: ETIMSConfiguration = {
        ...config,
        apiKey: config.apiKey === '••••••••' 
          ? branch.settings.etims?.apiKey || '' 
          : encryptETIMSCredentials(config.apiKey),
        apiSecret: config.apiSecret === '••••••••'
          ? branch.settings.etims?.apiSecret || ''
          : encryptETIMSCredentials(config.apiSecret),
      };

      // Update branch settings
      await updateBranch(branchId, {
        settings: {
          ...branch.settings,
          etims: encryptedConfig,
        },
      });

      // Reload to show updated data
      await loadBranchData();
      
      alert('eTIMS configuration saved successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AdminGuard>
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </AdminGuard>
    );
  }

  return (
    <AdminGuard>
      <FeatureGuard feature="etimsIntegration">
        <div className="min-h-screen bg-gray-50">
        <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-6">
            <button
              onClick={() => router.back()}
              className="flex items-center text-gray-600 hover:text-gray-900 mb-4"
            >
              <ArrowLeft className="w-5 h-5 mr-2" />
              Back
            </button>
            <h1 className="text-3xl font-bold text-gray-900">eTIMS Configuration</h1>
            <p className="mt-2 text-gray-600">
              Configure eTIMS integration for this branch. All credentials are encrypted and stored securely.
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start">
              <AlertCircle className="w-5 h-5 text-red-600 mr-3 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-900">Error</p>
                <p className="text-sm text-red-700 mt-1">{error}</p>
              </div>
            </div>
          )}

          {/* Test Result */}
          {testResult && (
            <div className={`mb-6 border rounded-lg p-4 flex items-start ${
              testResult.success 
                ? 'bg-green-50 border-green-200' 
                : 'bg-red-50 border-red-200'
            }`}>
              {testResult.success ? (
                <CheckCircle className="w-5 h-5 text-green-600 mr-3 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600 mr-3 flex-shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <p className={`text-sm font-medium ${
                  testResult.success ? 'text-green-900' : 'text-red-900'
                }`}>
                  {testResult.success ? 'Connection Successful' : 'Connection Failed'}
                </p>
                <p className={`text-sm mt-1 ${
                  testResult.success ? 'text-green-700' : 'text-red-700'
                }`}>
                  {testResult.message}
                </p>
              </div>
            </div>
          )}

          {/* Configuration Form */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 space-y-6">
            {/* Active Toggle */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-200">
              <div>
                <label className="text-sm font-medium text-gray-900">Enable eTIMS</label>
                <p className="text-sm text-gray-500 mt-1">
                  Activate eTIMS fiscalization for this branch
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.isActive}
                  onChange={(e) => handleInputChange('isActive', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {/* Environment */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Environment <span className="text-red-500">*</span>
              </label>
              <select
                value={config.environment}
                onChange={(e) => handleInputChange('environment', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="sandbox">Sandbox (Testing)</option>
                <option value="production">Production</option>
              </select>
              <p className="mt-1 text-xs text-gray-500">
                Use Sandbox for testing. Switch to Production only after KRA certification.
              </p>
            </div>

            {/* Device ID */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Device ID <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={config.deviceId}
                onChange={(e) => handleInputChange('deviceId', e.target.value)}
                placeholder="Enter eTIMS Device ID"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Your eTIMS registered device identifier
              </p>
            </div>

            {/* Control Unit ID */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Control Unit ID (VSCU ID) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={config.controlUnitId}
                onChange={(e) => handleInputChange('controlUnitId', e.target.value)}
                placeholder="Enter Control Unit ID"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Virtual Sales Control Unit identifier from KRA
              </p>
            </div>

            {/* API Key */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                API Key <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={config.apiKey}
                  onChange={(e) => handleApiKeyChange(e.target.value)}
                  placeholder="Enter eTIMS API Key"
                  className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showApiKey ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Your eTIMS API key (encrypted when stored)
              </p>
            </div>

            {/* API Secret */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                API Secret <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showApiSecret ? 'text' : 'password'}
                  value={config.apiSecret}
                  onChange={(e) => handleApiSecretChange(e.target.value)}
                  placeholder="Enter eTIMS API Secret"
                  className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowApiSecret(!showApiSecret)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showApiSecret ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Your eTIMS API secret (encrypted when stored)
              </p>
            </div>

            {/* Sync Status */}
            {config.syncStatus && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Sync Status
                </label>
                <div className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
                  config.syncStatus === 'active' ? 'bg-green-100 text-green-800' :
                  config.syncStatus === 'error' ? 'bg-red-100 text-red-800' :
                  'bg-gray-100 text-gray-800'
                }`}>
                  {config.syncStatus === 'active' && <CheckCircle className="w-4 h-4 mr-2" />}
                  {config.syncStatus === 'error' && <AlertCircle className="w-4 h-4 mr-2" />}
                  {config.syncStatus.charAt(0).toUpperCase() + config.syncStatus.slice(1)}
                </div>
                {config.errorMessage && (
                  <p className="mt-2 text-sm text-red-600">{config.errorMessage}</p>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={handleTestConnection}
                disabled={testing || !config.isActive}
              >
                <TestTube className="w-4 h-4 mr-2" />
                {testing ? 'Testing...' : 'Test Connection'}
              </Button>
              
              <Button
                onClick={handleSave}
                disabled={saving}
              >
                <Save className="w-4 h-4 mr-2" />
                {saving ? 'Saving...' : 'Save Configuration'}
              </Button>
            </div>
          </div>

          {/* Security Notice */}
          <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start">
              <AlertCircle className="w-5 h-5 text-blue-600 mr-3 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-blue-900">Security Notice</p>
                <ul className="text-sm text-blue-700 mt-2 space-y-1 list-disc list-inside">
                  <li>All API credentials are encrypted before storage</li>
                  <li>Only authorized administrators can view/edit eTIMS configuration</li>
                  <li>Test your connection in Sandbox before switching to Production</li>
                  <li>Keep your API credentials secure and never share them</li>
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

