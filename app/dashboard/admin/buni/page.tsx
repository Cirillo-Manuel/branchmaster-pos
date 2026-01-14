'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getCompany, updateCompany } from '@/lib/services/companies';
import { getCompanyBranches } from '@/lib/services/branches';
import { testBuniConnection, encryptBuniCredential, validateBuniConfiguration, isBuniCredentialsComplete, getBuniConfigForBranch } from '@/lib/services/buni';
import { BuniConfiguration, BuniBranchConfig, Company, Branch } from '@/types';
import Button from '@/components/ui/button';
import AdminGuard from '@/components/admin/AdminGuard';
import { ArrowLeft, Save, TestTube, AlertCircle, CheckCircle, Eye, EyeOff, Building2, Plus, Trash2, Edit2 } from 'lucide-react';
import PageContainer from '@/components/layout/PageContainer';

export default function BuniConfigPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showConsumerKey, setShowConsumerKey] = useState(false);
  const [showConsumerSecret, setShowConsumerSecret] = useState(false);
  const [showPassKey, setShowPassKey] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [configScope, setConfigScope] = useState<'company' | 'branch'>('company');
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchConfigs, setBranchConfigs] = useState<BuniBranchConfig[]>([]);
  
  // Get callback URL from current deployment (works for both sandbox and production)
  const getCallbackUrl = () => {
    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      // Use current origin (works for both sandbox testing and production)
        return `${origin}/api/buni/callback`;
      }
    // Fallback to environment variable or default
    return process.env.NEXT_PUBLIC_APP_URL 
      ? `${process.env.NEXT_PUBLIC_APP_URL}/api/buni/callback`
      : 'https://branchmaster-pos.vercel.app/api/buni/callback';
  };

  const [config, setConfig] = useState<BuniConfiguration>({
    consumerKey: '',
    consumerSecret: '',
    shortCode: '',
    passKey: '',
    environment: 'sandbox',
    isActive: false,
    callbackUrl: getCallbackUrl(),
    accountReference: 'POS',
    transactionDesc: 'POS Payment',
    branchId: undefined,
    syncStatus: 'disabled',
  });

  useEffect(() => {
    if (companyId) {
      loadCompanyData();
      loadBranches();
    }
  }, [companyId]);

  const loadBranches = async () => {
    if (!companyId) return;
    try {
      const branchesList = await getCompanyBranches(companyId);
      setBranches(branchesList);
    } catch (err) {
      console.error('Error loading branches:', err);
    }
  };

  const loadCompanyData = async () => {
    if (!companyId) return;
    
    try {
      setLoading(true);
      const company = await getCompany(companyId);
      
      if (!company) {
        setError('Company not found');
        return;
      }

      const buniSettings = company.settings.buni;
      
      if (buniSettings) {
        // Load company-wide config
        setConfig({
          ...buniSettings,
          consumerKey: buniSettings.consumerKey ? '••••••••' : '',
          consumerSecret: buniSettings.consumerSecret ? '••••••••' : '',
          passKey: buniSettings.passKey ? '••••••••' : '',
          branchConfigs: undefined, // Don't load branchConfigs into main config
        });

        // Load branch configs array
        if (buniSettings.branchConfigs && buniSettings.branchConfigs.length > 0) {
          setBranchConfigs(buniSettings.branchConfigs.map(bc => ({
            ...bc,
            consumerKey: bc.consumerKey ? '••••••••' : '',
            consumerSecret: bc.consumerSecret ? '••••••••' : '',
            passKey: bc.passKey ? '••••••••' : '',
          })));
          setConfigScope('branch');
        } else if (buniSettings.branchId) {
          // Legacy: single branch config - convert to new format
          const legacyBranchConfig: BuniBranchConfig = {
            branchId: buniSettings.branchId,
            consumerKey: buniSettings.consumerKey ? '••••••••' : '',
            consumerSecret: buniSettings.consumerSecret ? '••••••••' : '',
            shortCode: buniSettings.shortCode,
            passKey: buniSettings.passKey ? '••••••••' : '',
            environment: buniSettings.environment,
            isActive: buniSettings.isActive,
            callbackUrl: buniSettings.callbackUrl,
            accountReference: buniSettings.accountReference,
            transactionDesc: buniSettings.transactionDesc,
          };
          setBranchConfigs([legacyBranchConfig]);
          setConfigScope('branch');
        } else {
          setConfigScope('company');
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load company data');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: keyof BuniConfiguration, value: any) => {
    setConfig(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleCredentialChange = (field: 'consumerKey' | 'consumerSecret' | 'passKey', value: string) => {
    // If user is typing (not masked), update the value
    if (value !== '••••••••') {
      handleInputChange(field, value);
    }
  };

  const handleToggleVisibility = (field: 'consumerKey' | 'consumerSecret' | 'passKey') => {
    if (field === 'consumerKey') setShowConsumerKey(!showConsumerKey);
    if (field === 'consumerSecret') setShowConsumerSecret(!showConsumerSecret);
    if (field === 'passKey') setShowPassKey(!showPassKey);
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

      const testConfig: BuniConfiguration = {
        ...config,
        consumerKey: config.consumerKey === '••••••••' 
          ? (company.settings.buni?.consumerKey || '') 
          : config.consumerKey,
        consumerSecret: config.consumerSecret === '••••••••'
          ? (company.settings.buni?.consumerSecret || '')
          : config.consumerSecret,
        passKey: config.passKey === '••••••••'
          ? (company.settings.buni?.passKey || '')
          : config.passKey,
      };

      const result = await testBuniConnection(testConfig);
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
    if (!companyId) return;
    
    try {
      setSaving(true);
      setError(null);

      const company = await getCompany(companyId);
      if (!company) {
        setError('Company not found');
        return;
      }

      if (configScope === 'company') {
        // Save company-wide configuration
      const validationConfig: BuniConfiguration = {
        ...config,
        consumerKey: config.consumerKey === '••••••••' 
          ? (company.settings.buni?.consumerKey || '') 
          : config.consumerKey,
        consumerSecret: config.consumerSecret === '••••••••'
          ? (company.settings.buni?.consumerSecret || '')
          : config.consumerSecret,
        passKey: config.passKey === '••••••••'
          ? (company.settings.buni?.passKey || '')
          : config.passKey,
          branchId: undefined, // Clear legacy branchId
          branchConfigs: undefined, // Clear branch configs for company-wide
      };

      if (config.isActive && !isBuniCredentialsComplete(validationConfig)) {
          setError('Cannot enable Buni payments: All required credentials must be configured.');
        return;
      }

      const validation = validateBuniConfiguration(validationConfig);
      if (!validation.valid) {
        setError(`Validation failed: ${validation.errors.join(', ')}`);
        return;
      }

      const encryptedConfig: BuniConfiguration = {
        ...config,
        consumerKey: config.consumerKey === '••••••••' 
          ? company.settings.buni?.consumerKey || '' 
          : encryptBuniCredential(config.consumerKey),
        consumerSecret: config.consumerSecret === '••••••••'
          ? company.settings.buni?.consumerSecret || ''
          : encryptBuniCredential(config.consumerSecret),
        passKey: config.passKey === '••••••••'
          ? company.settings.buni?.passKey || ''
          : encryptBuniCredential(config.passKey),
          branchId: undefined,
          branchConfigs: undefined,
        };

        await updateCompany(companyId, {
          settings: {
            ...company.settings,
            buni: encryptedConfig,
          },
        });
      } else {
        // Save branch-specific configurations
        // Validate all branch configs
        for (const branchConfig of branchConfigs) {
          const validationConfig: BuniConfiguration = {
            ...branchConfig,
            consumerKey: branchConfig.consumerKey === '••••••••'
              ? (company.settings.buni?.branchConfigs?.find(bc => bc.branchId === branchConfig.branchId)?.consumerKey || '')
              : branchConfig.consumerKey,
            consumerSecret: branchConfig.consumerSecret === '••••••••'
              ? (company.settings.buni?.branchConfigs?.find(bc => bc.branchId === branchConfig.branchId)?.consumerSecret || '')
              : branchConfig.consumerSecret,
            passKey: branchConfig.passKey === '••••••••'
              ? (company.settings.buni?.branchConfigs?.find(bc => bc.branchId === branchConfig.branchId)?.passKey || '')
              : branchConfig.passKey,
          };

          if (branchConfig.isActive && !isBuniCredentialsComplete(validationConfig)) {
            const branchName = branches.find(b => b.id === branchConfig.branchId)?.name || branchConfig.branchId;
            setError(`Cannot enable Buni payments for ${branchName}: All required credentials must be configured.`);
        return;
      }

          const validation = validateBuniConfiguration(validationConfig);
          if (!validation.valid) {
            const branchName = branches.find(b => b.id === branchConfig.branchId)?.name || branchConfig.branchId;
            setError(`Validation failed for ${branchName}: ${validation.errors.join(', ')}`);
            return;
          }
        }

        // Encrypt all branch configs
        const encryptedBranchConfigs: BuniBranchConfig[] = branchConfigs.map(bc => {
          const existingConfig = company.settings.buni?.branchConfigs?.find(ebc => ebc.branchId === bc.branchId);
          return {
            ...bc,
            consumerKey: bc.consumerKey === '••••••••'
              ? (existingConfig?.consumerKey || '')
              : encryptBuniCredential(bc.consumerKey),
            consumerSecret: bc.consumerSecret === '••••••••'
              ? (existingConfig?.consumerSecret || '')
              : encryptBuniCredential(bc.consumerSecret),
            passKey: bc.passKey === '••••••••'
              ? (existingConfig?.passKey || '')
              : encryptBuniCredential(bc.passKey),
          };
        });

        // Save company-wide config (for branches without specific config) and branch configs
        const encryptedConfig: BuniConfiguration = {
          ...config,
          consumerKey: config.consumerKey === '••••••••' 
            ? company.settings.buni?.consumerKey || '' 
            : encryptBuniCredential(config.consumerKey),
          consumerSecret: config.consumerSecret === '••••••••'
            ? company.settings.buni?.consumerSecret || ''
            : encryptBuniCredential(config.consumerSecret),
          passKey: config.passKey === '••••••••'
            ? company.settings.buni?.passKey || ''
            : encryptBuniCredential(config.passKey),
          branchId: undefined, // Clear legacy branchId
          branchConfigs: encryptedBranchConfigs,
        };

      await updateCompany(companyId, {
        settings: {
          ...company.settings,
          buni: encryptedConfig,
        },
      });
      }

      // Reload to show updated data
      await loadCompanyData();
      
      alert('Buni API configuration saved successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const [selectedBranchForConfig, setSelectedBranchForConfig] = useState<string>('');

  const handleAddBranchConfig = () => {
    const branchIdToAdd = selectedBranchForConfig || branchId;
    
    if (!branchIdToAdd) {
      alert('Please select a branch first');
      return;
    }

    // Check if branch config already exists
    if (branchConfigs.some(bc => bc.branchId === branchIdToAdd)) {
      alert('This branch already has a configuration. Please edit the existing one.');
      return;
    }

    const newBranchConfig: BuniBranchConfig = {
      branchId: branchIdToAdd,
      consumerKey: '',
      consumerSecret: '',
      shortCode: config.shortCode || '',
      passKey: '',
      environment: config.environment || 'sandbox',
      isActive: false,
      callbackUrl: config.callbackUrl || getCallbackUrl(),
      accountReference: config.accountReference || 'POS',
      transactionDesc: config.transactionDesc || 'POS Payment',
    };

    setBranchConfigs([...branchConfigs, newBranchConfig]);
    setEditingBranchId(branchIdToAdd);
    setConfigScope('branch');
    setSelectedBranchForConfig(''); // Reset selection
  };

  const handleEditBranchConfig = (branchIdToEdit: string) => {
    setEditingBranchId(branchIdToEdit);
  };

  const handleDeleteBranchConfig = (branchIdToDelete: string) => {
    if (confirm('Are you sure you want to delete this branch configuration? The branch will use the company-wide configuration.')) {
      setBranchConfigs(branchConfigs.filter(bc => bc.branchId !== branchIdToDelete));
      if (editingBranchId === branchIdToDelete) {
        setEditingBranchId(null);
      }
    }
  };

  const handleUpdateBranchConfig = (branchIdToUpdate: string, field: keyof BuniBranchConfig, value: any) => {
    setBranchConfigs(branchConfigs.map(bc => 
      bc.branchId === branchIdToUpdate ? { ...bc, [field]: value } : bc
    ));
  };

  const handleBranchCredentialChange = (branchIdToUpdate: string, field: 'consumerKey' | 'consumerSecret' | 'passKey', value: string) => {
    if (value !== '••••••••') {
      handleUpdateBranchConfig(branchIdToUpdate, field, value);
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
              <Building2 className="w-8 h-8 text-blue-600" />
              <div>
                <h1 className="text-3xl font-bold text-gray-900">KCB Buni API Configuration</h1>
                <p className="mt-2 text-gray-600">
                  Configure KCB Buni STK Push payments for your POS. All credentials are encrypted and stored securely.
                </p>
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
            {/* Configuration Scope Selection */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <label className="block text-sm font-medium text-gray-900 mb-3">
                Configuration Type
              </label>
              <div className="space-y-3">
                <label className="flex items-start cursor-pointer">
                  <input
                    type="radio"
                    name="configScope"
                    value="company"
                    checked={configScope === 'company'}
                    onChange={() => {
                      setConfigScope('company');
                      setEditingBranchId(null);
                    }}
                    className="mt-1 mr-3"
                  />
                  <div className="flex-1">
                    <div className="font-medium text-gray-900">Company-Wide Configuration</div>
                    <div className="text-sm text-gray-600 mt-1">
                      All branches will use the same BUNI API credentials. Perfect for companies with a single BUNI account.
                    </div>
                  </div>
                </label>
                <label className="flex items-start cursor-pointer">
                  <input
                    type="radio"
                    name="configScope"
                    value="branch"
                    checked={configScope === 'branch'}
                    onChange={() => setConfigScope('branch')}
                    className="mt-1 mr-3"
                  />
                  <div className="flex-1">
                    <div className="font-medium text-gray-900">Branch-Specific Configurations</div>
                    <div className="text-sm text-gray-600 mt-1">
                      Configure different BUNI API credentials for specific branches. Branches without specific configs will use the company-wide default.
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {/* Company-Wide Configuration Form */}
            {configScope === 'company' && (
              <div className="space-y-6 border-t border-gray-200 pt-6">
                <h3 className="text-lg font-semibold text-gray-900">Company-Wide Settings</h3>

            {/* Active Toggle */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-200">
              <div>
                <label className="text-sm font-medium text-gray-900">Enable KCB Buni Push Payments</label>
                <p className="text-sm text-gray-500 mt-1">
                  Activate STK Push payment functionality for POS
                </p>
                {config.isActive && !isBuniCredentialsComplete(config) && (
                  <p className="text-sm text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-4 h-4" />
                    All credentials must be configured before enabling Buni payments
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
                      const currentConfig = company?.settings.buni;
                      
                      const checkConfig: BuniConfiguration = {
                        ...config,
                        consumerKey: config.consumerKey === '••••••••' 
                          ? (currentConfig?.consumerKey || '') 
                          : config.consumerKey,
                        consumerSecret: config.consumerSecret === '••••••••'
                          ? (currentConfig?.consumerSecret || '')
                          : config.consumerSecret,
                        passKey: config.passKey === '••••••••'
                          ? (currentConfig?.passKey || '')
                          : config.passKey,
                      };
                      
                      if (!isBuniCredentialsComplete(checkConfig)) {
                        setError('Please configure all required credentials (Consumer Key, Consumer Secret, Short Code, and Pass Key) before enabling Buni payments.');
                        return;
                      }
                    }
                    handleInputChange('isActive', newValue);
                  }}
                  className="sr-only peer"
                  disabled={config.isActive && !isBuniCredentialsComplete(config)}
                />
                <div className={`w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600 ${config.isActive && !isBuniCredentialsComplete(config) ? 'opacity-50 cursor-not-allowed' : ''}`}></div>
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
                Use Sandbox for testing. Switch to Production only after KCB approval.
              </p>
            </div>

            {/* Short Code */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Business Short Code <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={config.shortCode}
                onChange={(e) => handleInputChange('shortCode', e.target.value)}
                placeholder="Enter business short code"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Your KCB Buni business short code
              </p>
            </div>

            {/* Consumer Key */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Consumer Key <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConsumerKey ? 'text' : 'password'}
                  value={config.consumerKey}
                  onChange={(e) => handleCredentialChange('consumerKey', e.target.value)}
                  placeholder="Enter Buni Consumer Key"
                  className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => handleToggleVisibility('consumerKey')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showConsumerKey ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Your Buni API consumer key (encrypted when stored)
              </p>
            </div>

            {/* Consumer Secret */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Consumer Secret <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConsumerSecret ? 'text' : 'password'}
                  value={config.consumerSecret}
                  onChange={(e) => handleCredentialChange('consumerSecret', e.target.value)}
                  placeholder="Enter Buni Consumer Secret"
                  className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => handleToggleVisibility('consumerSecret')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showConsumerSecret ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Your Buni API consumer secret (encrypted when stored)
              </p>
            </div>

            {/* Pass Key */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                STK Push Pass Key <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassKey ? 'text' : 'password'}
                  value={config.passKey}
                  onChange={(e) => handleCredentialChange('passKey', e.target.value)}
                  placeholder="Enter STK Push Pass Key"
                  className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => handleToggleVisibility('passKey')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassKey ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Your STK Push passkey from KCB (encrypted when stored)
              </p>
            </div>

            {/* Callback URL */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                STK Push Callback URL <span className="text-red-500">*</span>
              </label>
              <input
                type="url"
                value={config.callbackUrl || getCallbackUrl()}
                onChange={(e) => handleInputChange('callbackUrl', e.target.value)}
                placeholder={getCallbackUrl()}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                <strong>Required:</strong> Must be a publicly accessible HTTPS URL. KCB will send payment status updates here.
              </p>
            </div>

            {/* Account Reference */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Account Reference
              </label>
              <input
                type="text"
                value={config.accountReference || 'POS'}
                onChange={(e) => handleInputChange('accountReference', e.target.value)}
                placeholder="POS"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Default account reference for payments
              </p>
            </div>

            {/* Transaction Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Transaction Description
              </label>
              <input
                type="text"
                value={config.transactionDesc || 'POS Payment'}
                onChange={(e) => handleInputChange('transactionDesc', e.target.value)}
                placeholder="POS Payment"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">
                Default transaction description shown to customers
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
            )}

            {/* Branch-Specific Configurations */}
            {configScope === 'branch' && (
              <div className="space-y-6 border-t border-gray-200 pt-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-gray-900">Branch-Specific Configurations</h3>
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedBranchForConfig}
                      onChange={(e) => setSelectedBranchForConfig(e.target.value)}
                      className="px-3 py-2 text-sm border border-gray-300 rounded-lg"
                    >
                      <option value="">Select branch...</option>
                      {branches
                        .filter(b => !branchConfigs.some(bc => bc.branchId === b.id))
                        .map(b => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                    </select>
                    <Button
                      size="sm"
                      onClick={handleAddBranchConfig}
                      disabled={!selectedBranchForConfig && !branchId}
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Branch Config
                    </Button>
                  </div>
                </div>

                {/* Company-Wide Default (for branches without specific config) */}
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <h4 className="text-sm font-medium text-gray-900 mb-2">Company-Wide Default</h4>
                  <p className="text-xs text-gray-600 mb-3">
                    This configuration will be used by branches that don't have a specific configuration.
                  </p>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Environment</label>
                      <select
                        value={config.environment}
                        onChange={(e) => handleInputChange('environment', e.target.value)}
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                      >
                        <option value="sandbox">Sandbox</option>
                        <option value="production">Production</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Short Code</label>
                      <input
                        type="text"
                        value={config.shortCode}
                        onChange={(e) => handleInputChange('shortCode', e.target.value)}
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                        placeholder="Default short code"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">Callback URL</label>
                      <input
                        type="url"
                        value={config.callbackUrl || getCallbackUrl()}
                        onChange={(e) => handleInputChange('callbackUrl', e.target.value)}
                        className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                    </div>
                  </div>
                </div>

                {/* Branch Configs List */}
                {branchConfigs.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <Building2 className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                    <p className="text-sm">No branch-specific configurations yet.</p>
                    <p className="text-xs mt-1">Click "Add Branch Config" to create one.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {branchConfigs.map((branchConfig) => {
                      const branch = branches.find(b => b.id === branchConfig.branchId);
                      const isEditing = editingBranchId === branchConfig.branchId;
                      
                      return (
                        <div key={branchConfig.branchId} className="border border-gray-200 rounded-lg p-4">
                          <div className="flex items-center justify-between mb-4">
                            <div>
                              <h4 className="font-medium text-gray-900">
                                {branch?.name || branchConfig.branchId}
                              </h4>
                              <p className="text-xs text-gray-500">Branch-specific configuration</p>
                            </div>
                            <div className="flex items-center gap-2">
                              {!isEditing && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleEditBranchConfig(branchConfig.branchId)}
                                >
                                  <Edit2 className="w-4 h-4 mr-1" />
                                  Edit
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleDeleteBranchConfig(branchConfig.branchId)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>

                          {isEditing ? (
                            <div className="space-y-4">
                              {/* Environment */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Environment <span className="text-red-500">*</span>
                                </label>
                                <select
                                  value={branchConfig.environment}
                                  onChange={(e) => handleUpdateBranchConfig(branchConfig.branchId, 'environment', e.target.value)}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                                >
                                  <option value="sandbox">Sandbox</option>
                                  <option value="production">Production</option>
                                </select>
                              </div>

                              {/* Short Code */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Short Code <span className="text-red-500">*</span>
                                </label>
                                <input
                                  type="text"
                                  value={branchConfig.shortCode}
                                  onChange={(e) => handleUpdateBranchConfig(branchConfig.branchId, 'shortCode', e.target.value)}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                                />
                              </div>

                              {/* Consumer Key */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Consumer Key <span className="text-red-500">*</span>
                                </label>
                                <input
                                  type="password"
                                  value={branchConfig.consumerKey}
                                  onChange={(e) => handleBranchCredentialChange(branchConfig.branchId, 'consumerKey', e.target.value)}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                                  placeholder="Enter Consumer Key"
                                />
                              </div>

                              {/* Consumer Secret */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Consumer Secret <span className="text-red-500">*</span>
                                </label>
                                <input
                                  type="password"
                                  value={branchConfig.consumerSecret}
                                  onChange={(e) => handleBranchCredentialChange(branchConfig.branchId, 'consumerSecret', e.target.value)}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                                  placeholder="Enter Consumer Secret"
                                />
                              </div>

                              {/* Pass Key */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Pass Key <span className="text-red-500">*</span>
                                </label>
                                <input
                                  type="password"
                                  value={branchConfig.passKey}
                                  onChange={(e) => handleBranchCredentialChange(branchConfig.branchId, 'passKey', e.target.value)}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                                  placeholder="Enter Pass Key"
                                />
                              </div>

                              {/* Callback URL */}
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                  Callback URL
                                </label>
                                <input
                                  type="url"
                                  value={branchConfig.callbackUrl || getCallbackUrl()}
                                  onChange={(e) => handleUpdateBranchConfig(branchConfig.branchId, 'callbackUrl', e.target.value)}
                                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                                />
                              </div>

                              {/* Active Toggle */}
                              <div className="flex items-center justify-between">
                                <label className="text-sm font-medium text-gray-900">Enable for this branch</label>
                                <label className="relative inline-flex items-center cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={branchConfig.isActive}
                                    onChange={(e) => handleUpdateBranchConfig(branchConfig.branchId, 'isActive', e.target.checked)}
                                    className="sr-only peer"
                                  />
                                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                </label>
                              </div>

                              <div className="flex justify-end gap-2 pt-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEditingBranchId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2 text-sm">
                              <div className="flex justify-between">
                                <span className="text-gray-600">Environment:</span>
                                <span className="font-medium">{branchConfig.environment}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-gray-600">Short Code:</span>
                                <span className="font-medium">{branchConfig.shortCode || 'Not set'}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-gray-600">Status:</span>
                                <span className={`font-medium ${branchConfig.isActive ? 'text-green-600' : 'text-gray-400'}`}>
                                  {branchConfig.isActive ? 'Active' : 'Inactive'}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Action Buttons for Branch Mode */}
                <div className="flex items-center justify-end pt-4 border-t border-gray-200">
                  <Button
                    onClick={handleSave}
                    disabled={saving}
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {saving ? 'Saving...' : 'Save All Configurations'}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Security Notice */}
          <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start">
              <AlertCircle className="w-5 h-5 text-blue-600 mr-3 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-blue-900">Security Notice</p>
                <ul className="text-sm text-blue-700 mt-2 space-y-1 list-disc list-inside">
                  <li>All API credentials are encrypted before storage</li>
                  <li>Only authorized administrators can view/edit Buni configuration</li>
                  <li>Test your connection in Sandbox before switching to Production</li>
                  <li>Keep your API credentials secure and never share them</li>
                  <li>Ensure callback URL is publicly accessible for payment callbacks</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Sandbox Info */}
          {config.environment === 'sandbox' && (
            <div className="mt-6 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-start">
                <AlertCircle className="w-5 h-5 text-yellow-600 mr-3 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-yellow-900">Sandbox Testing</p>
                  <p className="text-sm text-yellow-700 mt-1">
                    In sandbox mode, use test credentials from KCB Buni Developer Portal. 
                    Test payments will not charge real money. Switch to Production only after 
                    receiving approval from KCB.
                  </p>
                </div>
              </div>
            </div>
          )}
      </PageContainer>
    </AdminGuard>
  );
}

