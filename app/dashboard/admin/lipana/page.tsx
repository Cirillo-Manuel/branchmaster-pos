'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getCompany, updateCompany } from '@/lib/services/companies';
import { 
  encryptLipanaCredential, 
  validateLipanaConfiguration, 
  isLipanaCredentialsComplete,
  decryptLipanaCredential 
} from '@/lib/services/lipana';
import { LipanaConfiguration, Company } from '@/types';
import Button from '@/components/ui/button';
import AdminGuard from '@/components/admin/AdminGuard';
import { ArrowLeft, Save, TestTube, AlertCircle, CheckCircle, Eye, EyeOff, CreditCard, FileText } from 'lucide-react';
import PageContainer from '@/components/layout/PageContainer';

export default function LipanaConfigPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Get webhook URL from current deployment
  const getWebhookUrl = () => {
    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      return `${origin}/api/lipana/callback`;
    }
    return process.env.NEXT_PUBLIC_APP_URL 
      ? `${process.env.NEXT_PUBLIC_APP_URL}/api/lipana/callback`
      : 'https://branchmaster-pos.vercel.app/api/lipana/callback';
  };

  const [config, setConfig] = useState<LipanaConfiguration>({
    apiKey: '',
    environment: 'sandbox',
    isActive: false,
    webhookUrl: getWebhookUrl(),
    webhookSecret: '',
  });

  useEffect(() => {
    if (companyId) {
      loadCompanyData();
    }
  }, [companyId]);

  const loadCompanyData = async () => {
    if (!companyId) return;
    
    try {
      setLoading(true);
      const company = await getCompany(companyId);
      
      if (!company) {
        setError('Company not found');
        return;
      }

      const lipanaSettings = company.settings.lipana;
      
      if (lipanaSettings) {
        setConfig({
          ...lipanaSettings,
          apiKey: lipanaSettings.apiKey ? '••••••••' : '',
          webhookSecret: lipanaSettings.webhookSecret ? '••••••••' : '',
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load company data');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof LipanaConfiguration, value: any) => {
    setConfig(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleCredentialChange = (field: 'apiKey' | 'webhookSecret', value: string) => {
    if (value !== '••••••••') {
      handleInputChange(field, value);
    }
  };

  const handleToggleVisibility = (field: 'apiKey' | 'webhookSecret') => {
    if (field === 'apiKey') setShowApiKey(!showApiKey);
    if (field === 'webhookSecret') setShowWebhookSecret(!showWebhookSecret);
  };

  const handleTestConnection = async () => {
    if (!companyId) return;
    
    try {
      setTesting(true);
      setTestResult(null);
      setError(null);

      const company = await getCompany(companyId);
      if (!company) {
        setError('Company not found');
        return;
      }

      const testConfig: LipanaConfiguration = {
        ...config,
        apiKey: config.apiKey === '••••••••' 
          ? (company.settings.lipana?.apiKey || '') 
          : config.apiKey,
      };

      // Test by attempting to decrypt and validate API key format
      const decryptedKey = decryptLipanaCredential(testConfig.apiKey);
      if (!decryptedKey || !decryptedKey.startsWith('lip_sk_')) {
        setTestResult({
          success: false,
          message: 'Invalid API key format. Must start with lip_sk_live_ or lip_sk_test_',
        });
        return;
      }

      // For now, just validate format (can add actual API test later)
      setTestResult({
        success: true,
        message: 'API key format is valid. Configuration looks good!',
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Failed to test configuration',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    if (!companyId) return;
    
    try {
      setSaving(true);
      setError(null);

      const company = await getCompany(companyId);
      if (!company) {
        setError('Company not found');
        return;
      }

      // Create config with actual values (not masked) for validation
      const validationConfig: LipanaConfiguration = {
        ...config,
        apiKey: config.apiKey === '••••••••' 
          ? (company.settings.lipana?.apiKey || '') 
          : config.apiKey,
        webhookSecret: config.webhookSecret === '••••••••'
          ? (company.settings.lipana?.webhookSecret || '')
          : config.webhookSecret,
      };

      // If isActive is true, validate that API key is complete
      if (config.isActive && !isLipanaCredentialsComplete(validationConfig)) {
        setError('Cannot enable Lipana payments: API Key must be configured.');
        return;
      }

      // Validate configuration
      const validation = validateLipanaConfiguration(validationConfig);

      if (!validation.valid) {
        setError(`Validation failed: ${validation.errors.join(', ')}`);
        return;
      }

      // Encrypt credentials before saving
      const encryptedConfig: LipanaConfiguration = {
        ...config,
        apiKey: config.apiKey === '••••••••' 
          ? company.settings.lipana?.apiKey || '' 
          : encryptLipanaCredential(config.apiKey),
        webhookSecret: config.webhookSecret === '••••••••'
          ? company.settings.lipana?.webhookSecret || ''
          : config.webhookSecret ? encryptLipanaCredential(config.webhookSecret) : '',
      };

      // If isActive is true, ensure credentials are complete after encryption
      if (encryptedConfig.isActive && !isLipanaCredentialsComplete(encryptedConfig)) {
        setError('Cannot enable Lipana payments: Credentials are incomplete. Please ensure API Key is filled.');
        return;
      }

      // Update company settings
      await updateCompany(companyId, {
        settings: {
          ...company.settings,
          lipana: encryptedConfig,
        },
      });

      // Reload to show updated data
      await loadCompanyData();
      
      alert('Lipana API configuration saved successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AdminGuard>
        <PageContainer>
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        </PageContainer>
      </AdminGuard>
    );
  }

  return (
    <AdminGuard>
      <PageContainer maxWidth="md" padding="lg">
          {/* Header */}
          <div className="mb-6">
            <button
              onClick={() => router.back()}
              className="flex items-center text-gray-600 hover:text-gray-900 mb-4"
            >
              <ArrowLeft className="w-5 h-5 mr-2" />
              Back
            </button>
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-lg">
                <CreditCard className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Lipana M-Pesa Send Money</h1>
                <p className="text-sm text-gray-600">Configure M-Pesa Send Money payments via Lipana API</p>
              </div>
            </div>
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
                  {testResult.success ? 'Configuration Valid' : 'Configuration Error'}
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
                <label className="text-sm font-medium text-gray-900">Enable Lipana M-Pesa Send Money</label>
                <p className="text-sm text-gray-500 mt-1">
                  Activate STK Push payment functionality for POS
                </p>
                {config.isActive && !isLipanaCredentialsComplete(config) && (
                  <p className="text-sm text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-4 h-4" />
                    API Key must be configured before enabling Lipana payments
                  </p>
                )}
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.isActive}
                  onChange={async (e) => {
                    const newValue = e.target.checked;
                    if (newValue) {
                      const company = await getCompany(companyId!);
                      const currentConfig = company?.settings.lipana;
                      
                      const checkConfig: LipanaConfiguration = {
                        ...config,
                        apiKey: config.apiKey === '••••••••' 
                          ? (currentConfig?.apiKey || '') 
                          : config.apiKey,
                      };
                      
                      if (!isLipanaCredentialsComplete(checkConfig)) {
                        setError('Please configure API Key before enabling Lipana payments.');
                        return;
                      }
                    }
                    handleInputChange('isActive', newValue);
                  }}
                  className="sr-only peer"
                  disabled={config.isActive && !isLipanaCredentialsComplete(config)}
                />
                <div className={`w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 ${config.isActive && !isLipanaCredentialsComplete(config) ? 'opacity-50 cursor-not-allowed' : ''}`}></div>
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
                Use Sandbox for testing. Switch to Production only after Lipana approval.
              </p>
            </div>

            {/* API Key */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                API Key (Secret Key) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={config.apiKey}
                  onChange={(e) => handleCredentialChange('apiKey', e.target.value)}
                  placeholder="lip_sk_live_... or lip_sk_test_..."
                  className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => handleToggleVisibility('apiKey')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showApiKey ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Your Lipana API secret key (encrypted when stored). Get it from your Lipana dashboard.
              </p>
            </div>

            {/* Webhook URL */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Webhook Callback URL
              </label>
              <input
                type="url"
                value={config.webhookUrl || getWebhookUrl()}
                onChange={(e) => handleInputChange('webhookUrl', e.target.value)}
                placeholder={getWebhookUrl()}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                URL where Lipana will send payment status updates. Configure this in your Lipana dashboard.
              </p>
            </div>

            {/* Webhook Secret */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Webhook Secret (Optional)
              </label>
              <div className="relative">
                <input
                  type={showWebhookSecret ? 'text' : 'password'}
                  value={config.webhookSecret}
                  onChange={(e) => handleCredentialChange('webhookSecret', e.target.value)}
                  placeholder="Enter webhook secret for signature verification"
                  className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => handleToggleVisibility('webhookSecret')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showWebhookSecret ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Optional: Webhook secret for signature verification. Get it from your Lipana dashboard webhook settings.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={handleTestConnection}
                disabled={testing || !config.isActive}
              >
                <TestTube className="w-4 h-4 mr-2" />
                {testing ? 'Testing...' : 'Test Configuration'}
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
                  <li>API keys are encrypted before storage</li>
                  <li>Only authorized administrators can view/edit Lipana configuration</li>
                  <li>Test your configuration in Sandbox before switching to Production</li>
                  <li>Keep your API keys secure and never share them</li>
                  <li>Ensure webhook URL is publicly accessible for payment callbacks</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Documentation */}
          <div className="mt-6 bg-gray-50 border border-gray-200 rounded-lg p-4">
            <div className="flex items-start">
              <FileText className="w-5 h-5 text-gray-600 mr-3 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-900">Documentation</p>
                <p className="text-sm text-gray-600 mt-1">
                  For detailed integration guide, visit{' '}
                  <a 
                    href="https://docs.lipana.dev" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline"
                  >
                    Lipana API Documentation
                  </a>
                </p>
              </div>
            </div>
          </div>
      </PageContainer>
    </AdminGuard>
  );
}

