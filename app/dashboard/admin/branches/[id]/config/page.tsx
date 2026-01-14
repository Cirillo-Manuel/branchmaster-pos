'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getBranch, updateBranch } from '@/lib/services/branches';
import { Branch, PaymentMethod } from '@/types';
import AdminGuard from '@/components/admin/AdminGuard';
import { ArrowLeft } from 'lucide-react';

export default function BranchConfigPage() {
  const { userProfile } = useAuthStore();
  const router = useRouter();
  const params = useParams();
  const branchId = params.id as string;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [formData, setFormData] = useState({
    taxId: '',
    enableReceiptPrinting: true,
    receiptPrinterName: '',
    receiptTemplate: '',
    receiptFooter: '',
    receiptHeader: '',
    printMode: 'thermal' as 'standard' | 'thermal',
    pdfTemplate: 'thermal' as 'thermal' | 'standard' | 'modern' | 'minimal' | 'classic',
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
    if (branchId) {
      loadBranch();
    }
  }, [branchId]);

  const loadBranch = async () => {
    try {
      setLoading(true);
      const data = await getBranch(branchId);
      if (data) {
        setBranch(data);
        setFormData({
          taxId: data.settings.taxId || '',
          enableReceiptPrinting: data.settings.enableReceiptPrinting,
          receiptPrinterName: data.settings.receiptPrinterName || '',
          receiptTemplate: data.settings.receiptTemplate || '',
          receiptFooter: data.settings.receiptFooter || '',
          receiptHeader: data.settings.receiptHeader || '',
          printMode: data.settings.receiptPrintingDetails?.printMode || 'thermal',
          pdfTemplate: data.settings.receiptPrintingDetails?.pdfTemplate || 'thermal',
          enableSMSNotifications: data.settings.enableSMSNotifications,
          enableEmailReceipts: data.settings.enableEmailReceipts,
          defaultPaymentMethod: data.settings.defaultPaymentMethod,
          paybillNumber: data.settings.paybillNumber || '',
          paybillAccountNumber: data.settings.paybillAccountNumber || '',
          paybillAccountName: data.settings.paybillAccountName || '',
          enablePaybill: data.settings.enablePaybill || false,
          allowNegativeStock: data.settings.allowNegativeStock || false,
        });
      }
    } catch (error) {
      console.error('Error loading branch:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branch) return;

    try {
      setSaving(true);
      await updateBranch(branchId, {
        settings: {
          taxId: formData.taxId || undefined,
          enableReceiptPrinting: formData.enableReceiptPrinting,
          receiptPrinterName: formData.receiptPrinterName || undefined,
          receiptTemplate: formData.receiptTemplate || undefined,
          receiptFooter: formData.receiptFooter || undefined,
          receiptHeader: formData.receiptHeader || undefined,
          receiptPrintingDetails: {
            headerText: formData.receiptHeader || undefined,
            footerText: formData.receiptFooter || undefined,
            printLogo: false,
            printMode: formData.printMode,
            pdfTemplate: formData.pdfTemplate,
          },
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
      alert('Configuration saved successfully!');
      router.push('/dashboard/admin/branches');
    } catch (error: any) {
      alert(error.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AdminGuard>
        <div className="p-6">
          <div className="text-center py-12 text-gray-500">Loading...</div>
        </div>
      </AdminGuard>
    );
  }

  if (!branch) {
    return (
      <AdminGuard>
        <div className="p-6">
          <div className="text-center py-12 text-gray-500">Branch not found</div>
        </div>
      </AdminGuard>
    );
  }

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

        <h1 className="text-2xl font-bold text-gray-900 mb-2">
          Configure {branch.name}
        </h1>
        <p className="text-gray-600 mb-6">Manage branch-specific settings</p>

        <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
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
                      placeholder="Company name, address, etc."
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
                      placeholder="Thank you for your business!"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Print Mode (Browser Print)
                    </label>
                    <select
                      value={formData.printMode}
                      onChange={(e) => setFormData({ ...formData, printMode: e.target.value as 'standard' | 'thermal' })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="thermal">Thermal (80mm) - For thermal printers</option>
                      <option value="standard">Standard (A4) - For regular printers</option>
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      {formData.printMode === 'thermal' 
                        ? 'Optimized for 80mm thermal receipt printers'
                        : 'Optimized for standard A4 paper printers'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      PDF Template
                    </label>
                    <select
                      value={formData.pdfTemplate}
                      onChange={(e) => setFormData({ ...formData, pdfTemplate: e.target.value as 'thermal' | 'standard' | 'modern' | 'minimal' | 'classic' })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="thermal">Thermal - Compact 80mm design</option>
                      <option value="standard">Standard - Full A4 professional design</option>
                      <option value="modern">Modern - Modern styled with colors</option>
                      <option value="minimal">Minimal - Clean and simple design</option>
                      <option value="classic">Classic - Traditional receipt style</option>
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Choose the design template for PDF receipts
                    </p>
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
                      placeholder="e.g., 123456"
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
                      placeholder="e.g., 0012345678"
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
                      placeholder="e.g., Company Name"
                    />
                  </div>
                </>
              )}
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
            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tax ID
              </label>
              <input
                type="text"
                value={formData.taxId}
                onChange={(e) => setFormData({ ...formData, taxId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="Branch-specific tax ID"
              />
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
              disabled={saving}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </div>
    </AdminGuard>
  );
}

