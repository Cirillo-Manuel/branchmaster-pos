'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getActiveCompanyMembers } from '@/lib/services/company-members';
import { getPendingInvitations } from '@/lib/services/user-invitations';
import { getCompanyBranches } from '@/lib/services/branches';
import { getUserIdentity } from '@/lib/services/user-identities';
import { CompanyMember, CompanyMemberRole, MembershipStatus } from '@/types/membership';
import { UserInvitation } from '@/types/membership';
import { Branch } from '@/types';
import { UserIdentity } from '@/types/membership';
import AdminGuard from '@/components/admin/AdminGuard';
import { Plus, Users, Mail, UserX, RefreshCw, Search, X, Edit2, Shield, AlertCircle, CheckCircle, Key, Copy, Check, UserCheck, UserMinus, ArrowUp, ArrowDown, Building2 } from 'lucide-react';
import InviteUserModal from '@/components/admin/InviteUserModal';
import EditRoleModal from '@/components/admin/EditRoleModal';

interface MemberWithIdentity extends CompanyMember {
  identity?: UserIdentity;
}

export default function UsersPageV2() {
  const { userProfile } = useAuthStore();
  const router = useRouter();
  const [members, setMembers] = useState<MemberWithIdentity[]>([]);
  const [invitations, setInvitations] = useState<UserInvitation[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [editRoleModalOpen, setEditRoleModalOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<MemberWithIdentity | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'members' | 'invitations' | 'companyUsers'>('companyUsers');
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [syncingIdentities, setSyncingIdentities] = useState(false);

  useEffect(() => {
    if (userProfile?.companyId) {
      loadData();
    }
  }, [userProfile]);

  const loadData = async () => {
    if (!userProfile?.companyId) return;

    try {
      setLoading(true);
      
      // Fetch members with better error handling for permission errors
      let membersData: CompanyMember[] = [];
      setPermissionError(null); // Clear previous permission errors
      try {
        console.log('[UsersPageV2] About to call getActiveCompanyMembers with companyId:', userProfile.companyId);
        membersData = await getActiveCompanyMembers(userProfile.companyId);
        console.log('[UsersPageV2] ✅ Loaded active members:', membersData.length);
      } catch (memberError: any) {
        console.error('[UsersPageV2] Error fetching members:', memberError);
        if (memberError?.code === 'permission-denied' || 
            memberError?.message?.includes('permission') || 
            memberError?.message?.includes('Missing or insufficient permissions')) {
          console.error('[UsersPageV2] Permission denied - Firestore security rules are blocking access to companyMembers collection');
          console.error('[UsersPageV2] This is a security rules issue. Members cannot be loaded from the client.');
          setPermissionError('Cannot load members: Missing or insufficient permissions. Please check Firestore security rules for the companyMembers collection.');
          // Set empty array and continue - invitations might still work
          membersData = [];
        } else {
          // Re-throw other errors
          throw memberError;
        }
      }
      
      const [invitationsData, branchesData] = await Promise.all([
        getPendingInvitations(userProfile.companyId),
        getCompanyBranches(userProfile.companyId),
      ]);

      console.log('[UsersPageV2] Loaded data:', {
        membersCount: membersData.length,
        invitationsCount: invitationsData.length,
        invitations: invitationsData,
        companyId: userProfile.companyId,
      });
      
      // Debug: If we have 0 invitations but should have some, log more details
      if (invitationsData.length === 0) {
        console.warn('[UsersPageV2] No invitations found. This might indicate a query issue.');
      }

      // Debug: Log members data
      console.log('[UsersPageV2] Members data from getActiveCompanyMembers:', {
        count: membersData.length,
        members: membersData.map(m => ({ id: m.id, userId: m.userId, status: m.status, role: m.role })),
      });

      // Enrich members with identity data - make it resilient to individual failures
      console.log('[UsersPageV2] Starting to enrich members with identity data...');
      const membersWithIdentity: MemberWithIdentity[] = await Promise.all(
        membersData.map(async (member) => {
          try {
            let identity = await getUserIdentity(member.userId);
            
            // If identity is missing or incomplete, check if email is invalid (looks like user ID)
            const hasInvalidEmail = identity?.email && !identity.email.includes('@');
            const isMissingData = !identity || !identity.email || hasInvalidEmail || !identity.displayName || identity.displayName === 'Unknown';
            
            if (isMissingData) {
              console.warn(`[UsersPageV2] Identity missing or incomplete for user ${member.userId}:`, {
                hasIdentity: !!identity,
                email: identity?.email,
                displayName: identity?.displayName,
                hasInvalidEmail,
              });
              
              // Try to sync from Auth (only works for current user)
              const { syncUserIdentityFromAuth } = await import('@/lib/services/user-identities');
              const syncedIdentity = await syncUserIdentityFromAuth(member.userId);
              if (syncedIdentity && syncedIdentity.email && syncedIdentity.email.includes('@')) {
                identity = syncedIdentity;
                console.log(`[UsersPageV2] ✅ Successfully synced identity for user ${member.userId}`);
              } else {
                console.warn(`[UsersPageV2] ⚠️ Could not sync identity for user ${member.userId} - click "Sync Identities" button to fix`);
              }
            }
            
            return { ...member, identity: identity ?? undefined };
          } catch (identityError) {
            console.error(`[UsersPageV2] Error fetching identity for user ${member.userId}:`, identityError);
            // Return member without identity if lookup fails
            return { ...member, identity: undefined };
          }
        })
      );

      console.log('[UsersPageV2] Enriched members:', {
        count: membersWithIdentity.length,
        membersWithIdentity: membersWithIdentity.map(m => ({ 
          id: m.id, 
          userId: m.userId, 
          hasIdentity: !!m.identity,
          identityEmail: m.identity?.email,
          hasValidEmail: m.identity?.email?.includes('@'),
        })),
      });

      // Check if any members have missing or invalid identities
      const membersWithMissingData = membersWithIdentity.filter(m => {
        const email = m.identity?.email || '';
        return !m.identity || !email || !email.includes('@') || !m.identity.displayName || m.identity.displayName === 'Unknown';
      });
      
      if (membersWithMissingData.length > 0) {
        console.warn(`[UsersPageV2] ⚠️ Found ${membersWithMissingData.length} members with missing or invalid identity data`);
        console.warn('[UsersPageV2] Members needing sync:', membersWithMissingData.map(m => ({
          userId: m.userId,
          email: m.identity?.email,
          displayName: m.identity?.displayName,
        })));
      }

      setMembers(membersWithIdentity);
      setInvitations(invitationsData);
      setBranches(branchesData);
      
      // If on invitations tab and we have invitations, ensure tab is visible
      if (invitationsData.length > 0 && activeTab === 'members') {
        // Don't auto-switch, but log for debugging
        console.log('[UsersPageV2] Loaded invitations:', invitationsData.length);
      }
    } catch (error: any) {
      console.error('[UsersPageV2] Error loading data:', error);
      console.error('[UsersPageV2] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        code: error?.code,
        stack: error instanceof Error ? error.stack : undefined,
      });
      
      // Check if it's a permission error for invitations/branches
      if (error?.code === 'permission-denied' || error?.message?.includes('permission')) {
        console.error('[UsersPageV2] Permission denied error detected');
      }
      
      // Ensure members are set even on error (to empty array) so UI doesn't get stuck
      setMembers([]);
      setInvitations([]);
      setBranches([]);
    } finally {
      setLoading(false);
    }
  };

  const getBranchName = (branchId: string | undefined): string => {
    if (!branchId) return 'Company-wide';
    const branch = branches.find(b => b.id === branchId);
    return (branch as Branch)?.name || branchId;
  };

  const getRoleLabel = (role: CompanyMemberRole): string => {
    const labels: Record<CompanyMemberRole, string> = {
      [CompanyMemberRole.OWNER]: 'Owner',
      [CompanyMemberRole.ADMIN]: 'Admin',
      [CompanyMemberRole.MANAGER]: 'Manager',
      [CompanyMemberRole.CASHIER]: 'Cashier',
      [CompanyMemberRole.VIEWER]: 'Viewer',
    };
    return labels[role] || role;
  };

  const getRoleBadgeColor = (role: CompanyMemberRole): string => {
    const colors: Record<CompanyMemberRole, string> = {
      [CompanyMemberRole.OWNER]: 'bg-purple-100 text-purple-700',
      [CompanyMemberRole.ADMIN]: 'bg-blue-100 text-blue-700',
      [CompanyMemberRole.MANAGER]: 'bg-green-100 text-green-700',
      [CompanyMemberRole.CASHIER]: 'bg-orange-100 text-orange-700',
      [CompanyMemberRole.VIEWER]: 'bg-gray-100 text-gray-700',
    };
    return colors[role] || 'bg-gray-100 text-gray-700';
  };

  const getStatusBadge = (status: MembershipStatus): { label: string; color: string } => {
    switch (status) {
      case MembershipStatus.ACTIVE:
        return { label: 'Active', color: 'bg-green-100 text-green-700' };
      case MembershipStatus.PENDING:
        return { label: 'Pending', color: 'bg-yellow-100 text-yellow-700' };
      case MembershipStatus.SUSPENDED:
        return { label: 'Suspended', color: 'bg-red-100 text-red-700' };
      default:
        return { label: status, color: 'bg-gray-100 text-gray-700' };
    }
  };

  const handleEditRole = (member: MemberWithIdentity) => {
    setSelectedMember(member);
    setEditRoleModalOpen(true);
  };

  // Role hierarchy for grant/revoke access
  const roleHierarchy: CompanyMemberRole[] = [
    CompanyMemberRole.VIEWER,
    CompanyMemberRole.CASHIER,
    CompanyMemberRole.MANAGER,
    CompanyMemberRole.ADMIN,
    CompanyMemberRole.OWNER,
  ];

  const handleGrantAccess = async (member: MemberWithIdentity) => {
    const currentIndex = roleHierarchy.indexOf(member.role);
    if (currentIndex >= roleHierarchy.length - 2) {
      alert('Cannot grant more access. User already has maximum role.');
      return;
    }
    const newRole = roleHierarchy[currentIndex + 1];
    
    if (!confirm(`Grant ${member.identity?.displayName || member.userId} access from ${getRoleLabel(member.role)} to ${getRoleLabel(newRole)}?`)) {
      return;
    }

    try {
      const { auth } = await import('@/lib/firebase/config');
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      const idToken = await currentUser.getIdToken();
      const response = await fetch(`/api/v2/members/${member.id}/role`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: newRole }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update role');
      }

      await loadData();
      alert(`Access granted! Role updated to ${getRoleLabel(newRole)}`);
    } catch (error: any) {
      alert(error.message || 'Failed to grant access');
    }
  };

  const handleRevokeAccess = async (member: MemberWithIdentity) => {
    const currentIndex = roleHierarchy.indexOf(member.role);
    if (currentIndex <= 0 || member.role === CompanyMemberRole.OWNER) {
      alert('Cannot revoke access. User has minimum role or is the owner.');
      return;
    }
    const newRole = roleHierarchy[currentIndex - 1];
    
    if (!confirm(`Revoke access from ${member.identity?.displayName || member.userId}? Change role from ${getRoleLabel(member.role)} to ${getRoleLabel(newRole)}?`)) {
      return;
    }

    try {
      const { auth } = await import('@/lib/firebase/config');
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      const idToken = await currentUser.getIdToken();
      const response = await fetch(`/api/v2/members/${member.id}/role`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: newRole }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update role');
      }

      await loadData();
      alert(`Access revoked. Role updated to ${getRoleLabel(newRole)}`);
    } catch (error: any) {
      alert(error.message || 'Failed to revoke access');
    }
  };

  const handleSuspend = async (memberId: string) => {
    if (!confirm('Are you sure you want to suspend this member?')) return;

    try {
      const { auth } = await import('@/lib/firebase/config');
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      const idToken = await currentUser.getIdToken();
      const response = await fetch(`/api/v2/members/${memberId}/suspend`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to suspend member');
      }

      await loadData();
    } catch (error: any) {
      alert(error.message || 'Failed to suspend member');
    }
  };

  const handleActivate = async (memberId: string) => {
    try {
      const { auth } = await import('@/lib/firebase/config');
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      const idToken = await currentUser.getIdToken();
      const response = await fetch(`/api/v2/members/${memberId}/suspend`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${idToken}`,
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to activate member');
      }

      await loadData();
    } catch (error: any) {
      alert(error.message || 'Failed to activate member');
    }
  };

  const handleCancelInvitation = async (token: string) => {
    if (!confirm('Are you sure you want to cancel this invitation?')) return;

    try {
      const { cancelInvitation } = await import('@/lib/services/user-invitations');
      await cancelInvitation(token);
      await loadData();
    } catch (error: any) {
      alert(error.message || 'Failed to cancel invitation');
    }
  };

  const handleCopyInvitationLink = async (token: string) => {
    try {
      // Get the current origin (works for both dev and production)
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const invitationLink = `${origin}/invite/${token}`;
      
      // Copy to clipboard
      await navigator.clipboard.writeText(invitationLink);
      
      // Show feedback
      setCopiedToken(token);
      setTimeout(() => setCopiedToken(null), 2000);
      
      alert('Invitation link copied to clipboard!');
    } catch (error) {
      console.error('Error copying link:', error);
      // Fallback for older browsers
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const invitationLink = `${origin}/invite/${token}`;
      const textArea = document.createElement('textarea');
      textArea.value = invitationLink;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        setCopiedToken(token);
        setTimeout(() => setCopiedToken(null), 2000);
        alert('Invitation link copied to clipboard!');
      } catch (err) {
        alert('Failed to copy link. Please copy manually: ' + invitationLink);
      }
      document.body.removeChild(textArea);
    }
  };

  const handleResendInvitation = async (token: string) => {
    try {
      const { auth } = await import('@/lib/firebase/config');
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      const idToken = await currentUser.getIdToken();
      const origin = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
      
      const response = await fetch(`${origin}/api/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: invitations.find(inv => inv.token === token)?.email,
          subject: 'You\'ve been invited to join BranchMaster POS',
          html: `<p>Click here to accept: ${origin}/invite/${token}</p>`,
          text: `Click here to accept: ${origin}/invite/${token}`,
        }),
      });

      if (!response.ok) throw new Error('Failed to resend invitation');
      alert('Invitation resent successfully');
    } catch (error: any) {
      alert(error.message || 'Failed to resend invitation');
    }
  };

  // Get user email from accepted invitations (fallback when user document is missing email)
  const getUserEmailFromInvitations = async (userId: string, companyId: string): Promise<string | null> => {
    try {
      const { collection, query, where, getDocs } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase/config');
      
      const invitationsRef = collection(db, 'invitations');
      const invitationQuery = query(
        invitationsRef,
        where('companyId', '==', companyId),
        where('acceptedBy', '==', userId),
        where('accepted', '==', true)
      );
      
      const snapshot = await getDocs(invitationQuery);
      if (!snapshot.empty) {
        const invitation = snapshot.docs[0].data();
        return invitation.email || null;
      }
    } catch (error) {
      console.error(`[getUserEmailFromInvitations] Error fetching invitation for user ${userId}:`, error);
    }
    return null;
  };

  // Get display name from email
  const getDisplayNameFromEmail = (email: string): string => {
    if (!email || !email.includes('@')) return 'Unknown';
    return email.split('@')[0].charAt(0).toUpperCase() + email.split('@')[0].slice(1);
  };

  const handleSyncIdentities = async () => {
    if (!confirm('This will sync user identities (names and emails) from Firebase Auth for all members. Continue?')) {
      return;
    }

    try {
      setSyncingIdentities(true);
      const { auth } = await import('@/lib/firebase/config');
      const currentUser = auth.currentUser;
      if (!currentUser) {
        alert('You must be logged in to sync identities');
        return;
      }

      const idToken = await currentUser.getIdToken();
      const response = await fetch('/api/v2/members/sync-identities', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to sync identities');
      }

      const result = await response.json();
      alert(`Sync complete!\n\nSynced: ${result.results.synced}\nSkipped: ${result.results.skipped}\nErrors: ${result.results.errors}`);
      
      // Reload data to show updated identities
      await loadData();
    } catch (error: any) {
      console.error('Error syncing identities:', error);
      alert(error.message || 'Failed to sync identities');
    } finally {
      setSyncingIdentities(false);
    }
  };

  const filteredMembers = members.filter(member => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    const identity = member.identity;
    return (
      identity?.displayName?.toLowerCase().includes(search) ||
      identity?.email?.toLowerCase().includes(search) ||
      getRoleLabel(member.role).toLowerCase().includes(search) ||
      getBranchName(member.branchId).toLowerCase().includes(search)
    );
  });

  // Filtered company users for the new tab
  const filteredCompanyUsers = members.filter(member => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    const email = member.identity?.email || '';
    const name = member.identity?.displayName || '';
    return (
      name.toLowerCase().includes(search) ||
      email.toLowerCase().includes(search) ||
      getRoleLabel(member.role).toLowerCase().includes(search)
    );
  });

  const filteredInvitations = invitations.filter(invitation => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      invitation.email.toLowerCase().includes(search) ||
      getRoleLabel(invitation.role).toLowerCase().includes(search) ||
      getBranchName(invitation.branchId).toLowerCase().includes(search)
    );
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  return (
    <AdminGuard>
      <div className="p-6 bg-gray-50 min-h-screen">
        {/* Permission Error Banner */}
        {permissionError && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-start">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 mr-3 flex-shrink-0" />
              <div className="flex-1">
                <h3 className="text-sm font-medium text-red-800 mb-1">Permission Error</h3>
                <p className="text-sm text-red-700">{permissionError}</p>
                <p className="text-xs text-red-600 mt-2">
                  The Firestore security rules need to allow read access to the <code className="bg-red-100 px-1 rounded">companyMembers</code> collection for authenticated users.
                </p>
              </div>
            </div>
          </div>
        )}
        
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900">User Management</h1>
              <p className="text-sm text-gray-600 mt-1">Manage team members and invitations</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={loadData}
                className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                title="Refresh list"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh
              </button>
              <button
                onClick={handleSyncIdentities}
                disabled={syncingIdentities}
                className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                title="Sync user identities from Firebase Auth"
              >
                <RefreshCw className={`w-4 h-4 ${syncingIdentities ? 'animate-spin' : ''}`} />
                {syncingIdentities ? 'Syncing...' : 'Sync Identities'}
              </button>
              <button
                onClick={() => setInviteModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Invite User
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name, email, role, or branch..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-6">
          <div className="border-b border-gray-200">
            <nav className="flex -mb-px" aria-label="Tabs">
              <button
                onClick={() => setActiveTab('members')}
                className={`
                  flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors
                  ${activeTab === 'members'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }
                `}
              >
                <Users className="w-5 h-5" />
                Active Members
                <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                  activeTab === 'members'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {filteredMembers.length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('companyUsers')}
                className={`
                  flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors
                  ${activeTab === 'companyUsers'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }
                `}
              >
                <Building2 className="w-5 h-5" />
                Company Users
                <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                  activeTab === 'companyUsers'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {filteredCompanyUsers.length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('invitations')}
                className={`
                  flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors
                  ${activeTab === 'invitations'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }
                `}
              >
                <Mail className="w-5 h-5" />
                Pending Invitations
                <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                  activeTab === 'invitations'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {filteredInvitations.length}
                </span>
              </button>
            </nav>
          </div>

          {/* Active Members Tab Content */}
          {activeTab === 'members' && (
            <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Email</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Role</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Branch</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-600 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      {searchTerm ? 'No members found matching your search' : 'No members yet'}
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((member) => {
                    const statusBadge = getStatusBadge(member.status);
                    return (
                      <tr key={member.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-medium text-sm">
                              {member.identity?.displayName?.charAt(0).toUpperCase() || 
                               member.identity?.email?.charAt(0).toUpperCase() || 
                               'U'}
                            </div>
                            <span className="ml-3 text-sm font-medium text-gray-900">
                              {member.identity?.displayName || 
                               (member.identity?.email && member.identity.email !== member.userId ? member.identity.email.split('@')[0] : null) ||
                               'Unknown'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {member.identity?.email && 
                           member.identity.email !== member.userId && 
                           member.identity.email.includes('@') 
                            ? member.identity.email 
                            : member.userId}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2 py-1 text-xs font-medium rounded-full ${getRoleBadgeColor(member.role)}`}>
                            {getRoleLabel(member.role)}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {getBranchName(member.branchId)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2 py-1 text-xs font-medium rounded-full ${statusBadge.color}`}>
                            {statusBadge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => router.push(`/dashboard/admin/users/${member.userId}/permissions`)}
                              className="text-purple-600 hover:text-purple-800 p-1 rounded hover:bg-purple-50"
                              title="Manage permissions"
                            >
                              <Key className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleEditRole(member)}
                              className="text-blue-600 hover:text-blue-800 p-1 rounded hover:bg-blue-50"
                              title="Edit role"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            {member.status === MembershipStatus.ACTIVE ? (
                              <button
                                onClick={() => handleSuspend(member.id)}
                                className="text-orange-600 hover:text-orange-800 p-1 rounded hover:bg-orange-50"
                                title="Suspend"
                                disabled={member.role === CompanyMemberRole.OWNER}
                              >
                                <UserX className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                onClick={() => handleActivate(member.id)}
                                className="text-green-600 hover:text-green-800 p-1 rounded hover:bg-green-50"
                                title="Activate"
                              >
                                <CheckCircle className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
          )}

          {/* Company Users Tab Content */}
          {activeTab === 'companyUsers' && (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Rank</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-600 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredCompanyUsers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                        {searchTerm ? 'No users found matching your search' : 'No active users in company'}
                      </td>
                    </tr>
                  ) : (
                    filteredCompanyUsers.map((member) => {
                      // Get proper email - try identity first, then fallback to invitation email
                      const email = member.identity?.email && member.identity.email.includes('@') 
                        ? member.identity.email 
                        : member.userId;
                      
                      // Get proper name - try identity first, then derive from email
                      const displayName = member.identity?.displayName && member.identity.displayName !== 'Unknown'
                        ? member.identity.displayName
                        : email.includes('@') 
                          ? getDisplayNameFromEmail(email)
                          : 'Unknown';

                      const currentIndex = roleHierarchy.indexOf(member.role);
                      const canGrant = currentIndex < roleHierarchy.length - 2 && member.role !== CompanyMemberRole.OWNER;
                      const canRevoke = currentIndex > 0 && member.role !== CompanyMemberRole.OWNER;

                      return (
                        <tr key={member.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex items-center">
                              <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-medium text-sm">
                                {displayName.charAt(0).toUpperCase()}
                              </div>
                              <span className="ml-3 text-sm font-medium text-gray-900">
                                {displayName}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                            {email.includes('@') ? email : <span className="text-gray-400 italic">Email not available</span>}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`px-2 py-1 text-xs font-medium rounded-full ${getRoleBadgeColor(member.role)}`}>
                              {getRoleLabel(member.role)}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                            <div className="flex items-center justify-end gap-2">
                              {canGrant && (
                                <button
                                  onClick={() => handleGrantAccess(member)}
                                  className="flex items-center gap-1 px-3 py-1 text-green-600 hover:text-green-800 hover:bg-green-50 rounded transition-colors"
                                  title="Grant more access"
                                >
                                  <ArrowUp className="w-4 h-4" />
                                  <span>Grant</span>
                                </button>
                              )}
                              {canRevoke && (
                                <button
                                  onClick={() => handleRevokeAccess(member)}
                                  className="flex items-center gap-1 px-3 py-1 text-orange-600 hover:text-orange-800 hover:bg-orange-50 rounded transition-colors"
                                  title="Revoke access"
                                >
                                  <ArrowDown className="w-4 h-4" />
                                  <span>Revoke</span>
                                </button>
                              )}
                              {member.role === CompanyMemberRole.OWNER && (
                                <span className="text-xs text-gray-400 italic">Owner</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Pending Invitations Tab Content */}
          {activeTab === 'invitations' && (
            <div>
              {filteredInvitations.length === 0 ? (
                <div className="p-12 text-center">
                  <Mail className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Pending Invitations</h3>
                  <p className="text-gray-500 mb-4">
                    {searchTerm ? 'No invitations match your search' : 'All invitations have been accepted or cancelled'}
                  </p>
                  {!searchTerm && (
                    <button
                      onClick={() => setInviteModalOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      Invite User
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Email</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Role</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Branch</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider">Sent</th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-600 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredInvitations.map((invitation) => (
                    <tr key={invitation.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                        {invitation.email}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${getRoleBadgeColor(invitation.role)}`}>
                          {getRoleLabel(invitation.role)}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                        {getBranchName(invitation.branchId)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                        {invitation.createdAt?.toDate?.().toLocaleDateString() || 'N/A'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleCopyInvitationLink(invitation.token)}
                            className={`flex items-center gap-1 px-3 py-1 rounded transition-colors ${
                              copiedToken === invitation.token
                                ? 'text-green-600 bg-green-50'
                                : 'text-purple-600 hover:text-purple-800 hover:bg-purple-50'
                            }`}
                            title="Copy invitation link"
                          >
                            {copiedToken === invitation.token ? (
                              <>
                                <Check className="w-4 h-4" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4" />
                                <span>Copy Link</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => handleResendInvitation(invitation.token)}
                            className="text-blue-600 hover:text-blue-800 px-3 py-1 rounded hover:bg-blue-50"
                          >
                            Resend
                          </button>
                          <button
                            onClick={() => handleCancelInvitation(invitation.token)}
                            className="text-red-600 hover:text-red-800 px-3 py-1 rounded hover:bg-red-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modals */}
        <InviteUserModal
          open={inviteModalOpen}
          onClose={async () => {
            setInviteModalOpen(false);
            // Small delay to ensure invitation is saved to Firestore before refreshing
            setTimeout(async () => {
              await loadData();
              // Switch to invitations tab if we have invitations
              const freshInvitations = await getPendingInvitations(userProfile?.companyId || '');
              if (freshInvitations.length > 0) {
                setActiveTab('invitations');
              }
            }, 1000);
          }}
          branches={branches}
        />

        <EditRoleModal
          open={editRoleModalOpen}
          onClose={() => {
            setEditRoleModalOpen(false);
            setSelectedMember(null);
            loadData();
          }}
          member={selectedMember}
          branches={branches}
        />
      </div>
    </AdminGuard>
  );
}

