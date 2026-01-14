'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { Transfer } from '@/types';
import { getCompanyTransfers, getPendingIncomingTransfers, approveTransfer, receiveTransfer, cancelTransfer } from '@/lib/services/transfers';
import TransferForm from '@/components/transfers/TransferForm';
import TransferList from '@/components/transfers/TransferList';
import Button from '@/components/ui/button';
import { useHeader } from '@/components/layout/HeaderContext';
import PageContainer from '@/components/layout/PageContainer';
import { useViewLevelStore, getEffectiveBranchFilter, useInitializeViewLevel } from '@/store/view-level-store';

/**
 * Transfers Page (authentication removed)
 * 
 * NOTE: Authentication system has been removed. userId now comes from userProfile.
 */
export default function TransfersPage() {
  const router = useRouter();
  const { userProfile, loading, initialized } = useAuthStore();
  const userId = userProfile?.id;
  const { viewLevel, selectedBranchId } = useViewLevelStore();
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [incomingTransfers, setIncomingTransfers] = useState<Transfer[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'outgoing' | 'incoming'>('all');

  // Initialize view level based on user role
  useInitializeViewLevel(userProfile?.role, userProfile?.branchId);

  useEffect(() => {
    if (userProfile) {
      loadTransfers();
    }
  }, [userProfile, loadTransfers]);

  const loadTransfers = useCallback(async () => {
    if (!userProfile?.companyId) return;

    setIsLoading(true);
    try {
      const companyId = userProfile.companyId;
      // Get effective branch filter based on user role and view level
      const effectiveBranchId = getEffectiveBranchFilter(
        userProfile.role,
        userProfile.branchId,
        viewLevel,
        selectedBranchId
      );

      if (effectiveBranchId) {
        // Load outgoing transfers for specific branch
        const outgoing = await getCompanyTransfers(companyId, effectiveBranchId);
        setTransfers(outgoing);

        // Load incoming transfers
        const incoming = await getPendingIncomingTransfers(companyId, effectiveBranchId);
        setIncomingTransfers(incoming);
      } else {
        // Company level view - see all transfers
        const all = await getCompanyTransfers(companyId);
        setTransfers(all);
        setIncomingTransfers([]);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load transfers');
    } finally {
      setIsLoading(false);
    }
  }, [userProfile, viewLevel, selectedBranchId]);

  // Reload transfers when view level changes
  useEffect(() => {
    if (userProfile) {
      loadTransfers();
    }
  }, [userProfile, loadTransfers]);

  const handleApprove = async (transferId: string) => {
    if (!userId) return;

    try {
      await approveTransfer(transferId, userId);
      await loadTransfers();
    } catch (err: any) {
      setError(err.message || 'Failed to approve transfer');
    }
  };

  const handleReceive = async (transferId: string) => {
    if (!userId) return;

    try {
      await receiveTransfer(transferId, userId);
      await loadTransfers();
    } catch (err: any) {
      setError(err.message || 'Failed to receive transfer');
    }
  };

  const handleCancel = async (transferId: string) => {
    if (!userId) return;

    if (!confirm('Are you sure you want to cancel this transfer?')) {
      return;
    }

    try {
      await cancelTransfer(transferId, userId);
      await loadTransfers();
    } catch (err: any) {
      setError(err.message || 'Failed to cancel transfer');
    }
  };

  const handleFormSuccess = async (transferId: string) => {
    setShowForm(false);
    await loadTransfers();
  };

  if (loading || !initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!userId || !userProfile) {
    return null;
  }

  const { setTitle, setActions } = useHeader();

  useEffect(() => {
    setTitle('Stock Transfers');
    setActions(
      <>
        {userProfile?.branchId && (
          <Button onClick={() => setShowForm(!showForm)}>
            {showForm ? 'Cancel' : 'Create Transfer Request'}
          </Button>
        )}
      </>
    );
    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [setTitle, setActions, showForm, userProfile?.branchId]);

  const displayTransfers = activeTab === 'incoming' ? incomingTransfers : transfers;

  return (
    <PageContainer maxWidth="xl" padding="md">
      <div className="space-y-6">
        {error && (
          <div className="rounded-md bg-red-50 p-4">
            <div className="text-sm text-red-800">{error}</div>
          </div>
        )}

        {showForm && userProfile?.branchId && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold mb-4">Create New Transfer</h2>
            <TransferForm
              companyId={userProfile.companyId}
              fromBranchId={userProfile.branchId}
              userId={userId!}
              onSuccess={handleFormSuccess}
              onCancel={() => setShowForm(false)}
            />
          </div>
        )}

        {userProfile?.branchId && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <div className="border-b border-gray-200">
              <nav className="-mb-px flex space-x-8">
                <button
                  onClick={() => setActiveTab('all')}
                  className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === 'all'
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  All Transfers
                </button>
                <button
                  onClick={() => setActiveTab('incoming')}
                  className={`whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${
                    activeTab === 'incoming'
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  Incoming ({incomingTransfers.length})
                </button>
              </nav>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow p-6">
            <TransferList
              transfers={displayTransfers}
              onApprove={handleApprove}
              onReceive={handleReceive}
              onCancel={handleCancel}
              currentBranchId={userProfile?.branchId || undefined}
              userRole={userProfile?.role}
            />
          </div>
        )}
      </div>
    </PageContainer>
  );
}

