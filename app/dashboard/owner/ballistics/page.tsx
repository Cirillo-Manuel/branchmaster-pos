'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import SuperAdminGuard from '@/components/admin/SuperAdminGuard';
import { sendSMS, testSMSConnection, SMSConfig } from '@/lib/services/sms';
import Button from '@/components/ui/button';
import { ArrowLeft, Send, TestTube, Eye, EyeOff, Save, MessageSquare, Key, CheckCircle, AlertCircle } from 'lucide-react';

export default function BallisticsPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  
  const [credentials, setCredentials] = useState<SMSConfig>({
    apiKey: '',
    appId: '',
    senderId: 'UMS_SMS',
    apiUrl: 'https://comms.umeskiasoftwares.com',
  });

  const [smsForm, setSmsForm] = useState({
    phone: '',
    message: '',
  });

  const handleCredentialChange = (field: keyof SMSConfig, value: string) => {
    setCredentials(prev => ({
      ...prev,
      [field]: value,
    }));
    setError(null);
    setSuccess(null);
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
    if (!credentials.apiKey || !credentials.appId) {
      setError('Please enter API Key and App ID');
      return;
    }

    try {
      setTesting(true);
      setError(null);
      setSuccess(null);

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

  const handleSendTestMessage = async () => {
    if (!credentials.apiKey || !credentials.appId) {
      setError('Please enter API Key and App ID');
      return;
    }

    if (!smsForm.phone) {
      setError('Please enter a phone number in the "Send SMS" section below');
      return;
    }

    try {
      setSendingTest(true);
      setError(null);
      setSuccess(null);

      const testMessage = 'This is a test message from UMSComm SMS Ballistics. Your SMS configuration is working correctly.';

      const result = await sendSMS(credentials, {
        to: smsForm.phone,
        message: testMessage,
        from: credentials.senderId,
      });

      if (result.success) {
        setSuccess(`Test message sent successfully to ${smsForm.phone}! Message ID: ${result.messageId || 'N/A'}`);
      } else {
        setError(result.errorMessage || 'Failed to send test message');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send test message');
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendSMS = async () => {
    if (!credentials.apiKey || !credentials.appId) {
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

      const result = await sendSMS(credentials, {
        to: smsForm.phone,
        message: smsForm.message,
        from: credentials.senderId,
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

  return (
    <SuperAdminGuard>
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-4xl mx-auto space-y-6">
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
              <TestTube className="w-8 h-8 text-blue-600" />
              <div>
                <h1 className="text-2xl font-bold text-gray-900">UMSComm SMS Ballistics</h1>
                <p className="text-gray-600 mt-1">
                  Configure UMSComm credentials and send test SMS messages
                </p>
              </div>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                <p className="text-red-800">{error}</p>
              </div>
            </div>
          )}

          {/* Success Message */}
          {success && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                <p className="text-green-800">{success}</p>
              </div>
            </div>
          )}

          {/* Credentials Configuration */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3 mb-6">
              <Key className="w-6 h-6 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">UMSComm Credentials</h2>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  App ID *
                </label>
                <input
                  type="text"
                  required
                  value={credentials.appId}
                  onChange={(e) => handleCredentialChange('appId', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., UMSC803833"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Your UMSComm App ID
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  API Key *
                </label>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    required
                    value={credentials.apiKey}
                    onChange={(e) => handleCredentialChange('apiKey', e.target.value)}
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
                  Your UMSComm API Key (will be encrypted in production)
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sender ID (Optional)
                </label>
                <input
                  type="text"
                  value={credentials.senderId}
                  onChange={(e) => handleCredentialChange('senderId', e.target.value)}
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
                  value={credentials.apiUrl}
                  onChange={(e) => handleCredentialChange('apiUrl', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="https://comms.umeskiasoftwares.com"
                />
                <p className="text-xs text-gray-500 mt-1">
                  UMSComm API endpoint URL (default: https://comms.umeskiasoftwares.com)
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <Button
                  onClick={handleSendTestMessage}
                  disabled={sendingTest || testing || !credentials.apiKey || !credentials.appId || !smsForm.phone}
                  variant="outline"
                  className="flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {sendingTest ? 'Sending...' : 'Send Test Message'}
                </Button>
                <Button
                  onClick={handleTestConnection}
                  disabled={testing || sendingTest || !credentials.apiKey || !credentials.appId}
                  variant="outline"
                  className="flex items-center gap-2"
                >
                  <TestTube className="w-4 h-4" />
                  {testing ? 'Testing...' : 'Test Connection'}
                </Button>
              </div>
              {!smsForm.phone && (
                <p className="text-xs text-gray-500 mt-2 text-right">
                  Enter a phone number in the "Send SMS" section below to enable test message
                </p>
              )}
            </div>
          </div>

          {/* Send SMS Form */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3 mb-6">
              <MessageSquare className="w-6 h-6 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">Send SMS</h2>
            </div>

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

              <div className="flex justify-end pt-4 border-t border-gray-200">
                <Button
                  onClick={handleSendSMS}
                  disabled={sending || !credentials.apiKey || !credentials.appId || !smsForm.phone || !smsForm.message}
                  className="flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {sending ? 'Sending...' : 'Send SMS'}
                </Button>
              </div>
            </div>
          </div>

          {/* Info Box */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h4 className="font-medium text-blue-900 mb-2">About UMSComm SMS</h4>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>• Enter your UMSComm credentials to configure SMS sending</li>
              <li>• Test your connection before sending SMS</li>
              <li>• Phone numbers should be in international format (254712345678) or local format (0712345678)</li>
              <li>• SMS messages are limited to 160 characters per SMS</li>
              <li>• Long messages may be split into multiple SMS and charged accordingly</li>
            </ul>
          </div>
        </div>
      </div>
    </SuperAdminGuard>
  );
}

