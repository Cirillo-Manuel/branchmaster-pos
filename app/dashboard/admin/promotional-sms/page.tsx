'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import {
  createPromotionalSMS,
  getPromotionalSMS,
  sendPromotionalSMS,
  cancelPromotionalSMS,
} from '@/lib/services/promotional-sms';
import { getCustomers } from '@/lib/services/customers';
import { hasFeatureAccess } from '@/lib/services/subscription';
import { Customer, PromotionalSMS } from '@/types';
import Button from '@/components/ui/button';
import AdminGuard from '@/components/admin/AdminGuard';
import FeatureGuard from '@/components/subscription/FeatureGuard';
import { ArrowLeft, Send, X, Calendar, Users, MessageSquare, Plus, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { format } from 'date-fns';
import SMSBillingWarning from '@/components/sms/SMSBillingWarning';

export default function PromotionalSMSPage() {
  const router = useRouter();
  const { userProfile } = useAuthStore();
  const { companyId, branchId } = useBranchFilter();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [hasSMSAccess, setHasSMSAccess] = useState(false);
  const [campaigns, setCampaigns] = useState<PromotionalSMS[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  const [formData, setFormData] = useState({
    title: '',
    message: '',
    type: 'announcement' as 'product' | 'offer' | 'announcement' | 'holiday' | 'custom',
    recipientType: 'all' as 'all' | 'selected' | 'segment',
    recipientIds: [] as string[],
    segment: {
      minPurchases: undefined as number | undefined,
      lastPurchaseDays: undefined as number | undefined,
      tags: [] as string[],
    },
    scheduledAt: '',
  });

  useEffect(() => {
    if (companyId) {
      checkAccessAndLoadData().catch((error) => {
        console.error('Error in checkAccessAndLoadData:', error);
        setError('Failed to load data. Please refresh the page.');
        setLoading(false);
      });
    }
  }, [companyId]);

  const checkAccessAndLoadData = async () => {
    if (!companyId) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Check subscription access
      const access = await hasFeatureAccess(companyId, 'smsNotifications');
      setHasSMSAccess(access);
      
      if (access) {
        await Promise.all([
          loadCampaigns(),
          loadCustomers(),
        ]);
      }
    } catch (err: any) {
      console.error('Error checking access and loading data:', err);
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const loadCampaigns = async () => {
    if (!companyId) return;
    try {
      const data = await getPromotionalSMS(companyId);
      setCampaigns(data);
    } catch (err: any) {
      console.error('Error loading campaigns:', err);
      setError(err.message || 'Failed to load campaigns');
    }
  };

  const loadCustomers = async () => {
    if (!companyId) return;
    try {
      const data = await getCustomers(companyId);
      setCustomers(data.filter(c => c.phone)); // Only customers with phone numbers
    } catch (err: any) {
      console.error('Error loading customers:', err);
      // Don't set error state for customers - it's not critical
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !userProfile?.id) return;

    if (!formData.title || !formData.message) {
      setError('Please fill in all required fields');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const smsData = {
        companyId,
        branchId: branchId || undefined, // Include branchId if available
        title: formData.title,
        message: formData.message,
        type: formData.type,
        status: formData.scheduledAt ? 'scheduled' as const : 'draft' as const,
        recipientType: formData.recipientType,
        recipientIds: formData.recipientType === 'selected' ? formData.recipientIds : undefined,
        segment: formData.recipientType === 'segment' ? formData.segment : undefined,
        scheduledAt: formData.scheduledAt ? Timestamp.fromDate(new Date(formData.scheduledAt)) : undefined,
        createdBy: userProfile.id,
        totalRecipients: 0,
        sentCount: 0,
        failedCount: 0,
      };

      await createPromotionalSMS(companyId, smsData);
      
      setSuccess('Promotional SMS campaign created successfully!');
      setShowCreateForm(false);
      resetForm();
      await loadCampaigns();
      
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to create campaign');
    } finally {
      setSaving(false);
    }
  };

  const handleSend = async (smsId: string) => {
    try {
      setSending(smsId);
      setError(null);
      setSuccess(null);
      
      console.log('[Promotional SMS Page] Starting send for campaign:', smsId);
      const result = await sendPromotionalSMS(smsId);
      
      console.log('[Promotional SMS Page] Send result:', result);
      
      if (result.success) {
        const message = `SMS sent successfully! Sent: ${result.sent}, Failed: ${result.failed}`;
        setSuccess(message);
        console.log('[Promotional SMS Page]', message);
        await loadCampaigns();
        setTimeout(() => setSuccess(null), 5000);
      } else {
        const errorMsg = result.error || 'Failed to send SMS. Check console logs for details.';
        setError(errorMsg);
        console.error('[Promotional SMS Page] Send failed:', result);
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Failed to send SMS. Check console logs for details.';
      setError(errorMsg);
      console.error('[Promotional SMS Page] Exception during send:', {
        error: err.message,
        stack: err.stack,
        name: err.name,
      });
    } finally {
      setSending(null);
    }
  };

  const handleCancel = async (smsId: string) => {
    if (!confirm('Are you sure you want to cancel this campaign?')) return;
    
    try {
      await cancelPromotionalSMS(smsId);
      setSuccess('Campaign cancelled successfully');
      await loadCampaigns();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to cancel campaign');
    }
  };

  const resetForm = () => {
    setFormData({
      title: '',
      message: '',
      type: 'announcement',
      recipientType: 'all',
      recipientIds: [],
      segment: {
        minPurchases: undefined,
        lastPurchaseDays: undefined,
        tags: [],
      },
      scheduledAt: '',
    });
  };

  const getStatusBadge = (status: string) => {
    const badges = {
      draft: { bg: 'bg-gray-100', text: 'text-gray-800', icon: Clock },
      scheduled: { bg: 'bg-blue-100', text: 'text-blue-800', icon: Calendar },
      sending: { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: Send },
      completed: { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle },
      cancelled: { bg: 'bg-red-100', text: 'text-red-800', icon: XCircle },
    };
    
    const badge = badges[status as keyof typeof badges] || badges.draft;
    const Icon = badge.icon;
    
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${badge.bg} ${badge.text}`}>
        <Icon className="w-3 h-3" />
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  if (loading) {
    return (
      <AdminGuard>
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading...</p>
          </div>
        </div>
      </AdminGuard>
    );
  }

  return (
    <AdminGuard>
      <FeatureGuard feature="smsNotifications">
        <div className="min-h-screen bg-gray-50 p-6">
          <div className="max-w-7xl mx-auto">
            {/* Header */}
            <div className="mb-6">
              <button
                onClick={() => router.back()}
                className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4"
              >
                <ArrowLeft className="w-5 h-5" />
                Back
              </button>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <MessageSquare className="w-8 h-8 text-blue-600" />
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900">Promotional SMS</h1>
                    <p className="text-gray-600 mt-1">Create and send promotional SMS campaigns to your customers</p>
                  </div>
                </div>
                <Button
                  onClick={() => setShowCreateForm(true)}
                  className="flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Create Campaign
                </Button>
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
                <p className="text-red-800">{error}</p>
              </div>
            )}

            {success && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
                <p className="text-green-800">{success}</p>
              </div>
            )}

            {/* SMS Billing Warning */}
            <SMSBillingWarning />

            {/* Create Form */}
            {showCreateForm && (
              <div className="bg-white rounded-lg shadow p-6 mb-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900">Create Promotional SMS</h2>
                  <button
                    onClick={() => {
                      setShowCreateForm(false);
                      resetForm();
                    }}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Campaign Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="e.g., Holiday Sale 2024"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Message *
                    </label>
                    <textarea
                      required
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      rows={4}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="Enter your SMS message (max 160 characters recommended)"
                      maxLength={500}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      {formData.message.length}/500 characters
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Type
                    </label>
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="announcement">Announcement</option>
                      <option value="holiday">Holiday</option>
                      <option value="offer">Special Offer</option>
                      <option value="product">Product Promotion</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Recipients
                    </label>
                    <select
                      value={formData.recipientType}
                      onChange={(e) => setFormData({ ...formData, recipientType: e.target.value as any })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="all">All Customers</option>
                      <option value="selected">Selected Customers</option>
                      <option value="segment">Customer Segment</option>
                    </select>
                  </div>

                  {formData.recipientType === 'selected' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Select Customers
                      </label>
                      <div className="max-h-48 overflow-y-auto border border-gray-300 rounded-lg p-2">
                        {customers.map(customer => (
                          <label key={customer.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded">
                            <input
                              type="checkbox"
                              checked={formData.recipientIds.includes(customer.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setFormData({
                                    ...formData,
                                    recipientIds: [...formData.recipientIds, customer.id],
                                  });
                                } else {
                                  setFormData({
                                    ...formData,
                                    recipientIds: formData.recipientIds.filter(id => id !== customer.id),
                                  });
                                }
                              }}
                              className="rounded"
                            />
                            <span className="text-sm text-gray-700">
                              {customer.name} ({customer.phone})
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {formData.recipientType === 'segment' && (
                    <div className="space-y-4 border border-gray-200 rounded-lg p-4">
                      <h3 className="font-medium text-gray-900">Segment Criteria</h3>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Minimum Purchases
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={formData.segment.minPurchases || ''}
                          onChange={(e) => setFormData({
                            ...formData,
                            segment: {
                              ...formData.segment,
                              minPurchases: e.target.value ? parseInt(e.target.value) : undefined,
                            },
                          })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                          placeholder="e.g., 5"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Last Purchase (Days)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={formData.segment.lastPurchaseDays || ''}
                          onChange={(e) => setFormData({
                            ...formData,
                            segment: {
                              ...formData.segment,
                              lastPurchaseDays: e.target.value ? parseInt(e.target.value) : undefined,
                            },
                          })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                          placeholder="e.g., 30"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Schedule (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.scheduledAt}
                      onChange={(e) => setFormData({ ...formData, scheduledAt: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Leave empty to save as draft
                    </p>
                  </div>

                  <div className="flex justify-end gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setShowCreateForm(false);
                        resetForm();
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={saving}
                    >
                      {saving ? 'Creating...' : 'Create Campaign'}
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {/* Campaigns List */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900">Campaigns</h2>
              </div>
              
              {campaigns.length === 0 ? (
                <div className="p-12 text-center">
                  <MessageSquare className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                  <p className="text-gray-600">No campaigns yet. Create your first promotional SMS campaign!</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-200">
                  {campaigns.map(campaign => (
                    <div key={campaign.id} className="p-6 hover:bg-gray-50">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-lg font-semibold text-gray-900">{campaign.title}</h3>
                            {getStatusBadge(campaign.status)}
                            <span className="text-sm text-gray-500 capitalize">({campaign.type})</span>
                          </div>
                          <p className="text-gray-700 mb-3">{campaign.message}</p>
                          <div className="flex items-center gap-4 text-sm text-gray-600">
                            <span className="flex items-center gap-1">
                              <Users className="w-4 h-4" />
                              {campaign.totalRecipients} recipients
                            </span>
                            {campaign.status === 'completed' && (
                              <>
                                <span className="text-green-600">
                                  {campaign.sentCount} sent
                                </span>
                                {campaign.failedCount > 0 && (
                                  <span className="text-red-600">
                                    {campaign.failedCount} failed
                                  </span>
                                )}
                              </>
                            )}
                            {campaign.scheduledAt && (
                              <span className="flex items-center gap-1">
                                <Calendar className="w-4 h-4" />
                                {format(campaign.scheduledAt.toDate(), 'MMM dd, yyyy HH:mm')}
                              </span>
                            )}
                            {campaign.sentAt && (
                              <span className="text-gray-500">
                                Sent: {format(campaign.sentAt.toDate(), 'MMM dd, yyyy HH:mm')}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 ml-4">
                          {campaign.status === 'draft' && (
                            <Button
                              onClick={() => handleSend(campaign.id)}
                              disabled={sending === campaign.id}
                              className="flex items-center gap-2"
                            >
                              <Send className="w-4 h-4" />
                              {sending === campaign.id ? 'Sending...' : 'Send Now'}
                            </Button>
                          )}
                          {(campaign.status === 'scheduled' || campaign.status === 'sending') && (
                            <Button
                              onClick={() => handleCancel(campaign.id)}
                              variant="outline"
                              className="flex items-center gap-2"
                            >
                              <X className="w-4 h-4" />
                              Cancel
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </FeatureGuard>
    </AdminGuard>
  );
}

