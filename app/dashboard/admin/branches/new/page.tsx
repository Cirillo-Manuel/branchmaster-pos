'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';
import { createBranch } from '@/lib/services/branches';
import { canAddBranch } from '@/lib/services/subscription';
import { PaymentMethod } from '@/types';
import AdminGuard from '@/components/admin/AdminGuard';
import { ArrowLeft, AlertCircle } from 'lucide-react';

export default function NewBranchPage() {
  const { userProfile } = useAuthStore();
  const { companyId } = useBranchFilter();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [canAdd, setCanAdd] = useState<boolean | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    address: '',
    city: '',
    phone: '',
    email: '',
    managerId: '',
    taxId: '',
    enableReceiptPrinting: true,
    receiptPrinterName: '',
    receiptTemplate: '',
    receiptFooter: '',
    receiptHeader: '',
    enableSMSNotifications: false,
    enableEmailReceipts: true,
    defaultPaymentMethod: PaymentMethod.CASH,
    paybillNumber: '',
    paybillAccountNumber: '',
    paybillAccountName: '',
    enablePaybill: false,
    allowNegativeStock: false,
  });

  useEffect(() => {
    const checkLimit = async () => {
      if (companyId) {
        const allowed = await canAddBranch(companyId);
        setCanAdd(allowed);
      }
    };
    checkLimit();
  }, [companyId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile?.companyId) return;

    try {
      setLoading(true);
      await createBranch({
        companyId: userProfile.companyId,
        name: formData.name,
        code: formData.code.toUpperCase(),
        address: formData.address,
        city: formData.city,
        phone: formData.phone,
        email: formData.email || undefined,
        managerId: formData.managerId || undefined,
        isActive: true,
        settings: {
          taxId: formData.taxId || undefined,
          enableReceiptPrinting: formData.enableReceiptPrinting,
          receiptPrinterName: formData.receiptPrinterName || undefined,
          receiptTemplate: formData.receiptTemplate || undefined,
          receiptFooter: formData.receiptFooter || undefined,
          receiptHeader: formData.receiptHeader || undefined,
          enableSMSNotifications: formData.enableSMSNotifications,
          enableEmailReceipts: formData.enableEmailReceipts,
          defaultPaymentMethod: formData.defaultPaymentMethod,
          paybillNumber: formData.paybillNumber || undefined,
          paybillAccountNumber: formData.paybillAccountNumber || undefined,
          paybillAccountName: formData.paybillAccountName || undefined,
          enablePaybill: formData.enablePaybill,
          allowNegativeStock: formData.allowNegativeStock,
        },
      });
      router.push('/dashboard/admin/branches');
    } catch (error: any) {
      alert(error.message || 'Failed to create branch');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminGuard>
      <div className="p-6">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6"
        >
          <ArrowLeft className="w-5 h-5" />
          Back
        </button>

        <h1 className="text-2xl font-bold text-gray-900 mb-6">Create New Branch</h1>

        {canAdd === false && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
              <div>
                <h3 className="font-semibold text-red-900 mb-1">Branch Limit Reached</h3>
                <p className="text-sm text-red-800 mb-3">
                  You have reached the maximum number of branches allowed by your subscription plan.
                </p>
                <button
                  onClick={() => router.push('/dashboard/admin/billing')}
                  className="text-sm font-medium text-red-900 hover:text-red-700 underline"
                >
                  Upgrade your subscription to add more branches
                </button>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
          {/* Basic Information */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h2 className="text-lg font-semibold mb-4">Basic Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Branch Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Branch Code *
                </label>
                <input
                  type="text"
                  required
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., BR001"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Address *
                </label>
                <input
                  type="text"
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Phone
                </label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tax ID
                </label>
                <input
                  type="text"
                  value={formData.taxId}
                  onChange={(e) => setFormData({ ...formData, taxId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Receipt Settings */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h2 className="text-lg font-semibold mb-4">Receipt Settings</h2>
            <div className="space-y-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.enableReceiptPrinting}
                  onChange={(e) => setFormData({ ...formData, enableReceiptPrinting: e.target.checked })}
                  className="w-4 h-4"
                />
                <span className="text-sm font-medium">Enable Receipt Printing</span>
              </label>
              {formData.enableReceiptPrinting && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Printer Name
                    </label>
                    <input
                      type="text"
                      value={formData.receiptPrinterName}
                      onChange={(e) => setFormData({ ...formData, receiptPrinterName: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Receipt Header
                    </label>
                    <textarea
                      value={formData.receiptHeader}
                      onChange={(e) => setFormData({ ...formData, receiptHeader: e.target.value })}
                      rows={2}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Receipt Footer
                    </label>
                    <textarea
                      value={formData.receiptFooter}
                      onChange={(e) => setFormData({ ...formData, receiptFooter: e.target.value })}
                      rows={2}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </>
              )}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.enableEmailReceipts}
                  onChange={(e) => setFormData({ ...formData, enableEmailReceipts: e.target.checked })}
                  className="w-4 h-4"
                />
                <span className="text-sm font-medium">Enable Email Receipts</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.enableSMSNotifications}
                  onChange={(e) => setFormData({ ...formData, enableSMSNotifications: e.target.checked })}
                  className="w-4 h-4"
                />
                <span className="text-sm font-medium">Enable SMS Notifications</span>
              </label>
            </div>
          </div>

          {/* Paybill Settings */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h2 className="text-lg font-semibold mb-4">Paybill Settings</h2>
            <div className="space-y-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.enablePaybill}
                  onChange={(e) => setFormData({ ...formData, enablePaybill: e.target.checked })}
                  className="w-4 h-4"
                />
                <span className="text-sm font-medium">Enable Paybill</span>
              </label>
              {formData.enablePaybill && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Paybill Number
                    </label>
                    <input
                      type="text"
                      value={formData.paybillNumber}
                      onChange={(e) => setFormData({ ...formData, paybillNumber: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Account Number
                    </label>
                    <input
                      type="text"
                      value={formData.paybillAccountNumber}
                      onChange={(e) => setFormData({ ...formData, paybillAccountNumber: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Account Name
                    </label>
                    <input
                      type="text"
                      value={formData.paybillAccountName}
                      onChange={(e) => setFormData({ ...formData, paybillAccountName: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Stock Management Settings */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h2 className="text-lg font-semibold mb-4">Stock Management</h2>
            <div className="space-y-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.allowNegativeStock}
                  onChange={(e) => setFormData({ ...formData, allowNegativeStock: e.target.checked })}
                  className="w-4 h-4"
                />
                <div>
                  <span className="text-sm font-medium">Allow Negative Stock Sales</span>
                  <p className="text-xs text-gray-500 mt-1">
                    When enabled, sales can proceed even when inventory is zero or negative (backorders).
                    Stock can be balanced later through purchases or stocktake.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Payment Settings */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h2 className="text-lg font-semibold mb-4">Payment Settings</h2>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Default Payment Method
              </label>
              <select
                value={formData.defaultPaymentMethod}
                onChange={(e) => setFormData({ ...formData, defaultPaymentMethod: e.target.value as PaymentMethod })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value={PaymentMethod.CASH}>Cash</option>
                <option value={PaymentMethod.MPESA}>M-Pesa</option>
                <option value={PaymentMethod.CARD}>Card</option>
                <option value={PaymentMethod.BANK_TRANSFER}>Bank Transfer</option>
              </select>
            </div>
          </div>

          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => router.back()}
              className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || canAdd === false}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Branch'}
            </button>
          </div>
        </form>
      </div>
    </AdminGuard>
  );
}

