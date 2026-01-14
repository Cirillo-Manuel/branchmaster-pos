'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { getCompany, updateCompany } from '@/lib/services/companies';
import { useHeader } from '@/components/layout/HeaderContext';
import Button from '@/components/ui/button';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';

export default function AdminSettingsPage() {
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const { setTitle } = useHeader();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [settings, setSettings] = useState({
    posQuickAddItems: false,
  });
  const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');

  useEffect(() => {
    setTitle('Admin Settings');
    return () => setTitle(null);
  }, [setTitle]);

  useEffect(() => {
    const loadSettings = async () => {
      if (!companyId) {
        setIsLoading(false);
        return;
      }

      try {
        const company = await getCompany(companyId);
        if (company?.settings) {
          setSettings({
            posQuickAddItems: company.settings.posQuickAddItems || false,
          });
        }
      } catch (error) {
        console.error('Error loading settings:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadSettings();
  }, [companyId]);

  const handleSave = async () => {
    if (!companyId) {
      alert('Company ID not found');
      return;
    }

    setIsSaving(true);
    setSaveStatus('idle');

    try {
      // Get current company to preserve other settings
      const company = await getCompany(companyId);
      if (!company) {
        throw new Error('Company not found');
      }

      // Update company settings
      await updateCompany(companyId, {
        settings: {
          ...company.settings,
          posQuickAddItems: settings.posQuickAddItems,
        },
      });

      setSaveStatus('success');
      setTimeout(() => setSaveStatus('idle'), 3000);
    } catch (error: any) {
      console.error('Error saving settings:', error);
      setSaveStatus('error');
      alert(`Failed to save settings: ${error.message || 'Unknown error'}`);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!companyId) {
    return (
      <div className="p-6">
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <p className="text-yellow-800">Please select a company to view settings.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admin Settings</h1>
          <p className="text-gray-600 mt-1">Configure system-wide settings for your company</p>
        </div>

        {/* POS Settings */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">POS Settings</h2>
          
          <div className="space-y-4">
            {/* Quick Add Items Toggle */}
            <div className="flex items-start justify-between p-4 border border-gray-200 rounded-lg">
              <div className="flex-1">
                <h3 className="font-medium text-gray-900 mb-1">Quick Add Items</h3>
                <p className="text-sm text-gray-600">
                  Allow cashiers to add new products directly from the POS interface. When enabled, 
                  an "Add Item" button will appear in the POS search bar, allowing quick creation 
                  of products on the go.
                </p>
              </div>
              <div className="ml-4 flex items-center">
                <button
                  type="button"
                  onClick={() => setSettings(prev => ({ ...prev, posQuickAddItems: !prev.posQuickAddItems }))}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                    settings.posQuickAddItems ? 'bg-blue-600' : 'bg-gray-200'
                  }`}
                  role="switch"
                  aria-checked={settings.posQuickAddItems}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      settings.posQuickAddItems ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex items-center justify-between bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center gap-2">
            {saveStatus === 'success' && (
              <div className="flex items-center gap-2 text-green-600">
                <CheckCircle className="w-5 h-5" />
                <span className="text-sm font-medium">Settings saved successfully</span>
              </div>
            )}
            {saveStatus === 'error' && (
              <div className="flex items-center gap-2 text-red-600">
                <XCircle className="w-5 h-5" />
                <span className="text-sm font-medium">Failed to save settings</span>
              </div>
            )}
          </div>
          <Button
            variant="primary"
            onClick={handleSave}
            disabled={isSaving}
            icon={isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
          >
            {isSaving ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>
      </div>
    </div>
  );
}

