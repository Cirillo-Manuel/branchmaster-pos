'use client';

// Force console log at module level to verify script is loading
if (typeof window !== 'undefined') {
  console.log('=== USERS PAGE SCRIPT LOADED ===');
  console.log('Timestamp:', new Date().toISOString());
  // Also try window.console to ensure it's not being overridden
  window.console.log('=== USERS PAGE - WINDOW.CONSOLE ===');
}

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getActiveCompanyMembers, getCompanyMembers } from '@/lib/services/company-members';
import { getPendingInvitations } from '@/lib/services/user-invitations';
import { debugGetAllInvitations } from '@/lib/services/debug-invitations';
import { getCompanyBranches } from '@/lib/services/branches';
import { getUserIdentity } from '@/lib/services/user-identities';
import { CompanyMember, CompanyMemberRole, MembershipStatus } from '@/types/membership';
import { UserInvitation } from '@/types/membership';
import { Branch } from '@/types';
import { UserIdentity } from '@/types/membership';
import { Timestamp } from 'firebase/firestore';
import AdminGuard from '@/components/admin/AdminGuard';
import { Plus, Users, Mail, UserX, RefreshCw, Search, X, Edit2, Shield, AlertCircle, CheckCircle, Key, Copy, Check, Download } from 'lucide-react';
import InviteUserModal from '@/components/admin/InviteUserModal';
import EditRoleModal from '@/components/admin/EditRoleModal';
import { authFetch } from '@/lib/utils/authFetch';

interface MemberWithIdentity extends CompanyMember {
  identity?: UserIdentity;
}

export default function UsersPage() {
  console.log('[UsersPage] Component rendering');
  const { userProfile } = useAuthStore();
  console.log('[UsersPage] userProfile:', userProfile ? { id: userProfile.id, companyId: userProfile.companyId } : 'null');
  const router = useRouter();
  const [members, setMembers] = useState<MemberWithIdentity[]>([]);
  const [allMembers, setAllMembers] = useState<MemberWithIdentity[]>([]);
  const [invitations, setInvitations] = useState<UserInvitation[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [editRoleModalOpen, setEditRoleModalOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<MemberWithIdentity | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'members' | 'companyMembers' | 'invitations'>('members');
  
  console.log('[UsersPage] State:', { 
    membersCount: members.length, 
    invitationsCount: invitations.length, 
    loading, 
    activeTab 
  });

  // Load data on mount and when companyId changes
  // Also reload when tab changes or when returning to page
  useEffect(() => {
    console.log('🟢 [UsersPage] useEffect triggered - userProfile?.companyId =', userProfile?.companyId);
    if (userProfile?.companyId) {
      console.log('🟢 [UsersPage] Loading data for company:', userProfile.companyId);
      loadData();
    } else {
      console.log('🟢 [UsersPage] No companyId, skipping loadData');
    }
  }, [userProfile?.companyId]);

  // Reload data when page becomes visible (user returns to tab/window)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden && userProfile?.companyId) {
        console.log('[UsersPage] Page became visible, reloading data...');
        loadData();
      }
    };

    const handleFocus = () => {
      if (userProfile?.companyId) {
        console.log('[UsersPage] Window focused, reloading data...');
        loadData();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [userProfile?.companyId]);

  // Set up real-time listener for invitations (separate effect to avoid re-running on tab change)
  useEffect(() => {
    console.log('🟡 [UsersPage] Setting up real-time listener, companyId:', userProfile?.companyId);
    if (!userProfile?.companyId) {
      console.log('🟡 [UsersPage] No companyId, skipping listener setup');
      return;
    }

    let unsubscribe: (() => void) | undefined;
    
    const setupListener = async () => {
      try {
        console.log('🟡 [UsersPage] Importing subscribeToPendingInvitations...');
        const { subscribeToPendingInvitations } = await import('@/lib/services/user-invitations');
        console.log('🟡 [UsersPage] Setting up listener for company:', userProfile.companyId);
        unsubscribe = subscribeToPendingInvitations(
          userProfile.companyId!,
          (invitations) => {
            console.log('[UsersPage] Real-time update: Received', invitations.length, 'invitations');
            console.log('[UsersPage] Real-time update: Invitations details:', invitations.map(inv => ({
              id: inv.id,
              email: inv.email,
              token: inv.token,
              accepted: inv.accepted,
            })));
            setInvitations(invitations);
            // Auto-switch to invitations tab if we have invitations and are on members tab (only once)
            setActiveTab((currentTab) => {
              if (invitations.length > 0 && currentTab === 'members') {
                console.log('[UsersPage] Auto-switching to invitations tab');
                return 'invitations';
              }
              return currentTab;
            });
          },
          (error) => {
            console.error('[UsersPage] Error in real-time listener:', error);
            console.error('[UsersPage] Error details:', {
              code: (error as any).code,
              message: error.message,
              stack: error.stack,
            });
          }
        );
        console.log('[UsersPage] Listener set up successfully');
      } catch (error) {
        console.error('[UsersPage] Error setting up real-time listener:', error);
      }
    };

    setupListener();

    return () => {
      console.log('[UsersPage] Cleaning up listener');
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [userProfile?.companyId]);

  const loadData = async () => {
    if (!userProfile?.companyId) return;

    try {
      setLoading(true);
      console.log('[UsersPage] Starting loadData for companyId:', userProfile.companyId);
      
      // Load data with individual error handling to identify which query is failing
      let membersData: any[] = [];
      let invitationsData: UserInvitation[] = [];
      let branchesData: Branch[] = [];
      
      try {
        console.log('[UsersPage] 🔵 About to call getActiveCompanyMembers with companyId:', userProfile.companyId);
        membersData = await getActiveCompanyMembers(userProfile.companyId);
        console.log('[UsersPage] ✅ Loaded active members:', membersData.length);
        console.log('[UsersPage] Members status breakdown:', {
          active: membersData.filter(m => m.status === MembershipStatus.ACTIVE).length,
          pending: membersData.filter(m => m.status === MembershipStatus.PENDING).length,
        });
        
        if (membersData.length === 0) {
          console.warn('[UsersPage] ⚠️ WARNING: No active members found!');
          console.warn('[UsersPage] This could mean:');
          console.warn('[UsersPage] 1. No companyMembers documents exist for this company');
          console.warn('[UsersPage] 2. All members have status SUSPENDED');
          console.warn('[UsersPage] 3. Query is failing silently');
        }
      } catch (error: any) {
        console.error('[UsersPage] ❌ ERROR loading active members:', error);
        console.error('[UsersPage] Error details:', {
          code: error.code,
          message: error.message,
          stack: error.stack,
        });
        if (error.code === 'permission-denied') {
          console.error('[UsersPage] ❌ PERMISSION DENIED: Cannot read companyMembers collection. Check Firestore security rules.');
          alert('Permission denied: Cannot read company members. Please check Firestore security rules.');
        } else {
          alert(`Error loading members: ${error.message || 'Unknown error'}`);
        }
      }
      
      try {
        invitationsData = await getPendingInvitations(userProfile.companyId);
        console.log('[UsersPage] Loaded invitations:', invitationsData.length);
      } catch (error: any) {
        console.error('[UsersPage] Error loading invitations:', error);
        console.error('[UsersPage] Error details:', {
          code: error.code,
          message: error.message,
          stack: error.stack,
        });
        if (error.code === 'permission-denied') {
          console.error('[UsersPage] PERMISSION DENIED: Cannot read invitations collection. Check Firestore security rules.');
          alert('Permission denied: Cannot read invitations. Please check Firestore security rules allow read access to the invitations collection for authenticated users.');
        }
      }
      
      try {
        branchesData = await getCompanyBranches(userProfile.companyId);
        console.log('[UsersPage] Loaded branches:', branchesData.length);
      } catch (error: any) {
        console.error('[UsersPage] Error loading branches:', error);
        if (error.code === 'permission-denied') {
          console.error('[UsersPage] PERMISSION DENIED: Cannot read branches collection. Check Firestore security rules.');
        }
      }

      console.log('[UsersPage] Loaded data summary:', {
        membersCount: membersData.length,
        invitationsCount: invitationsData.length,
        branchesCount: branchesData.length,
        companyId: userProfile.companyId,
      });
      
      // Debug: Log each invitation's details
      if (invitationsData.length > 0) {
        console.log('[UsersPage] Invitations details:', invitationsData.map(inv => ({
          id: inv.id,
          email: inv.email,
          token: inv.token,
          accepted: inv.accepted,
          expiresAt: inv.expiresAt?.toMillis?.() || 'N/A',
          createdAt: inv.createdAt?.toMillis?.() || 'N/A',
        })));
      } else {
        console.warn('[UsersPage] No invitations found. This might indicate:');
        console.warn('[UsersPage] 1. Query issue (check browser console for getPendingInvitations logs)');
        console.warn('[UsersPage] 2. Permission issue (check Firestore security rules)');
        console.warn('[UsersPage] 3. Data issue (check if invitation was actually saved to Firestore)');
        console.warn('[UsersPage] 4. Filtering issue (invitation might be filtered out)');
      }

      // Enrich members with identity data
      const membersWithIdentity: MemberWithIdentity[] = await Promise.all(
        membersData.map(async (member) => {
          try {
            const identity = await getUserIdentity(member.userId);
            return { ...member, identity: identity ?? undefined };
          } catch (error) {
            console.error('[UsersPage] Error loading identity for member:', member.userId, error);
            return { ...member, identity: undefined };
          }
        })
      );

      // Also load all company members (including suspended) for the Company Members tab
      let allMembersData: CompanyMember[] = [];
      try {
        allMembersData = await getCompanyMembers(userProfile.companyId);
        console.log('[UsersPage] Loaded all company members:', allMembersData.length);
      } catch (error: any) {
        console.error('[UsersPage] Error loading all company members:', error);
      }

      // Enrich all members with identity data
      // Also try to get email from accepted invitations if identity is missing
      const allMembersWithIdentity: MemberWithIdentity[] = await Promise.all(
        allMembersData.map(async (member) => {
          try {
            let identity = await getUserIdentity(member.userId);
            
            // If identity is missing or incomplete, try to find email from accepted invitations
            if (!identity || !identity.email || !identity.email.includes('@') || !identity.displayName || identity.displayName === 'Unknown') {
              try {
                // Try to get email from invitations collection (for accepted invitations)
                // Look for invitation that was accepted by this userId
                const { collection, query, where, getDocs, limit: limitQuery } = await import('firebase/firestore');
                const { db } = await import('@/lib/firebase/config');
                const invitationsRef = collection(db, 'invitations');
                const invitationQuery = query(
                  invitationsRef,
                  where('companyId', '==', userProfile.companyId),
                  where('accepted', '==', true),
                  where('acceptedBy', '==', member.userId),
                  limitQuery(1) // We only need one match
                );
                
                try {
                  const invitationSnapshot = await getDocs(invitationQuery);
                  
                  if (!invitationSnapshot.empty) {
                    const invitationData = invitationSnapshot.docs[0].data();
                    const emailFromInvitation = invitationData.email;
                    
                    console.log(`[UsersPage] Found email from invitation for member ${member.userId}: ${emailFromInvitation}`);
                    
                    // Create a partial identity from invitation data
                    if (!identity) {
                      identity = {
                        id: member.userId,
                        email: emailFromInvitation,
                        displayName: emailFromInvitation.split('@')[0] || 'User',
                        isActive: true,
                        createdAt: Timestamp.now(),
                        updatedAt: Timestamp.now(),
                      } as UserIdentity;
                    } else {
                      // Update existing identity with email from invitation
                      identity.email = emailFromInvitation;
                      if (!identity.displayName || identity.displayName === 'Unknown') {
                        identity.displayName = emailFromInvitation.split('@')[0] || 'User';
                      }
                    }
                    
                    // Try to update the user document with correct email
                    try {
                      const { updateDoc, doc } = await import('firebase/firestore');
                      const userRef = doc(db, 'users', member.userId);
                      await updateDoc(userRef, {
                        email: emailFromInvitation,
                        displayName: identity.displayName,
                        updatedAt: Timestamp.now(),
                      });
                      console.log(`[UsersPage] Updated user document with email from invitation for ${member.userId}`);
                    } catch (updateError) {
                      console.warn(`[UsersPage] Could not update user document:`, updateError);
                    }
                  }
                } catch (queryError: any) {
                  // If query fails (might not have acceptedBy field or index), try broader search
                  if (queryError.code === 'failed-precondition' || queryError.code === 'unavailable') {
                    console.log(`[UsersPage] Query with acceptedBy failed, trying broader search for ${member.userId}`);
                    const broaderQuery = query(
                      invitationsRef,
                      where('companyId', '==', userProfile.companyId),
                      where('accepted', '==', true),
                      limitQuery(100)
                    );
                    const broaderSnapshot = await getDocs(broaderQuery);
                    
                    // Look for invitation accepted by this user
                    for (const invDoc of broaderSnapshot.docs) {
                      const invData = invDoc.data();
                      if (invData.acceptedBy === member.userId) {
                        const emailFromInvitation = invData.email;
                        console.log(`[UsersPage] Found email from broader search for member ${member.userId}: ${emailFromInvitation}`);
                        
                        if (!identity) {
                          identity = {
                            id: member.userId,
                            email: emailFromInvitation,
                            displayName: emailFromInvitation.split('@')[0] || 'User',
                            isActive: true,
                            createdAt: Timestamp.now(),
                            updatedAt: Timestamp.now(),
                          } as UserIdentity;
                        } else {
                          identity.email = emailFromInvitation;
                          if (!identity.displayName || identity.displayName === 'Unknown') {
                            identity.displayName = emailFromInvitation.split('@')[0] || 'User';
                          }
                        }
                        break;
                      }
                    }
                  }
                }
              } catch (invError) {
                console.warn('[UsersPage] Could not check invitations for member:', member.userId, invError);
              }
            }
            
            console.log('[UsersPage] Loaded identity for member:', {
              userId: member.userId,
              memberId: member.id,
              hasIdentity: !!identity,
              email: identity?.email || 'MISSING',
              displayName: identity?.displayName || 'MISSING',
            });
            
            return { ...member, identity: identity ?? undefined };
          } catch (error) {
            console.error('[UsersPage] Error loading identity for member:', member.userId, error);
            return { ...member, identity: undefined };
          }
        })
      );

      // Log summary of identity loading
      console.log('[UsersPage] Identity loading summary for all members:', {
        total: allMembersWithIdentity.length,
        withIdentity: allMembersWithIdentity.filter(m => m.identity).length,
        withoutIdentity: allMembersWithIdentity.filter(m => !m.identity).length,
        withoutValidEmail: allMembersWithIdentity.filter(m => m.identity && !m.identity.email).length,
        withoutValidName: allMembersWithIdentity.filter(m => m.identity && (!m.identity.displayName || m.identity.displayName === 'Unknown')).length,
      });

      setMembers(membersWithIdentity);
      setAllMembers(allMembersWithIdentity);
      setInvitations(invitationsData);
      setBranches(branchesData);
      
      // Auto-switch to invitations tab if we have invitations and are on members tab
      if (invitationsData.length > 0 && activeTab === 'members') {
        setActiveTab('invitations');
      }
    } catch (error: any) {
      console.error('[UsersPage] Unexpected error loading data:', error);
      console.error('[UsersPage] Error details:', {
        code: error.code,
        message: error.message,
        stack: error.stack,
      });
    } finally {
      setLoading(false);
    }
  };

  const getBranchName = (branchId: string | undefined): string => {
    if (!branchId) return 'Company-wide';
    const branch = branches.find(b => b.id === branchId);
    return branch?.name || branchId;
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

  const suspendMember = async (memberId: string) => {
    await authFetch(`/api/v2/members/${memberId}/suspend`, {
      method: 'POST',
    });
  };

  const activateMember = async (memberId: string) => {
    await authFetch(`/api/v2/members/${memberId}/suspend`, {
      method: 'DELETE',
    });
  };

  const handleSuspend = async (memberId: string) => {
    if (!confirm('Are you sure you want to suspend this member?')) return;
    try {
      await suspendMember(memberId);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to suspend member');
    }
  };

  const handleActivate = async (memberId: string) => {
    try {
      await activateMember(memberId);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to activate member');
    }
  };

  const cancelInvitationByToken = async (token: string) => {
    await authFetch(`/api/invitations/${token}`, {
      method: 'DELETE',
    });
  };

  const handleCancelInvitation = async (token: string) => {
    if (!confirm('Are you sure you want to cancel this invitation?')) return;
    try {
      await cancelInvitationByToken(token);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to cancel invitation');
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

  const resendInvitation = async (token: string) => {
    await authFetch(`/api/invitations/${token}/resend`, {
      method: 'POST',
    });
  };

  const handleResendInvitation = async (token: string) => {
    try {
      await resendInvitation(token);
      alert('Invitation resent successfully');
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to resend invitation');
    }
  };

  // Filter members by company owner or invitation accepted (ACTIVE status)
  const getEligibleMembersForExport = (): MemberWithIdentity[] => {
    return allMembers.filter(member => {
      // Include if role is OWNER (company owner) or status is ACTIVE (invitation accepted)
      return member.role === CompanyMemberRole.OWNER || member.status === MembershipStatus.ACTIVE;
    });
  };

  // Export members to CSV
  const exportMembersToCSV = () => {
    const eligibleMembers = getEligibleMembersForExport();
    
    if (eligibleMembers.length === 0) {
      alert('No eligible members found to export (Company Owners or Active Members)');
      return;
    }

    // CSV Headers
    const headers = [
      'Name',
      'Email',
      'Role',
      'Branch',
      'Status',
      'User ID',
      'Member ID',
      'Company ID',
      'Invited By',
      'Invited At',
      'Joined At',
      'Created At',
      'Updated At'
    ];

    // Convert members to CSV rows
    const rows = eligibleMembers.map(member => {
      const invitedAt = member.invitedAt?.toDate?.()?.toISOString() || member.invitedAt?.toMillis?.() || 'N/A';
      const joinedAt = member.joinedAt?.toDate?.()?.toISOString() || member.joinedAt?.toMillis?.() || 'N/A';
      const createdAt = member.createdAt?.toDate?.()?.toISOString() || member.createdAt?.toMillis?.() || 'N/A';
      const updatedAt = member.updatedAt?.toDate?.()?.toISOString() || member.updatedAt?.toMillis?.() || 'N/A';

      return [
        member.identity?.displayName || 'Unknown',
        member.identity?.email || member.userId || 'N/A',
        getRoleLabel(member.role),
        getBranchName(member.branchId),
        getStatusBadge(member.status).label,
        member.userId || 'N/A',
        member.id || 'N/A',
        member.companyId || 'N/A',
        member.invitedBy || 'N/A',
        invitedAt,
        joinedAt,
        createdAt,
        updatedAt
      ];
    });

    // Escape CSV values (handle commas, quotes, newlines)
    const escapeCSV = (value: string): string => {
      if (value === null || value === undefined) return '';
      const stringValue = String(value);
      if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    };

    // Build CSV content
    const csvContent = [
      headers.map(escapeCSV).join(','),
      ...rows.map(row => row.map(val => escapeCSV(String(val))).join(','))
    ].join('\n');

    // Download CSV file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `company-members-export-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    alert(`Exported ${eligibleMembers.length} member(s) to CSV`);
  };

  // Export members to JSON
  const exportMembersToJSON = () => {
    const eligibleMembers = getEligibleMembersForExport();
    
    if (eligibleMembers.length === 0) {
      alert('No eligible members found to export (Company Owners or Active Members)');
      return;
    }

    // Prepare export data with all member details
    const exportData = eligibleMembers.map(member => ({
      id: member.id,
      userId: member.userId,
      companyId: member.companyId,
      name: member.identity?.displayName || 'Unknown',
      email: member.identity?.email || member.userId || 'N/A',
      role: member.role,
      roleLabel: getRoleLabel(member.role),
      branchId: member.branchId || null,
      branchName: getBranchName(member.branchId),
      status: member.status,
      statusLabel: getStatusBadge(member.status).label,
      permissions: member.permissions || [],
      invitedBy: member.invitedBy || null,
      invitedAt: member.invitedAt?.toDate?.()?.toISOString() || member.invitedAt?.toMillis?.() || null,
      joinedAt: member.joinedAt?.toDate?.()?.toISOString() || member.joinedAt?.toMillis?.() || null,
      createdAt: member.createdAt?.toDate?.()?.toISOString() || member.createdAt?.toMillis?.() || null,
      updatedAt: member.updatedAt?.toDate?.()?.toISOString() || member.updatedAt?.toMillis?.() || null,
      identity: {
        displayName: member.identity?.displayName || null,
        email: member.identity?.email || null,
      }
    }));

    const jsonContent = JSON.stringify({
      exportDate: new Date().toISOString(),
      totalMembers: eligibleMembers.length,
      companyId: userProfile?.companyId || 'N/A',
      members: exportData
    }, null, 2);

    // Download JSON file
    const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `company-members-export-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    alert(`Exported ${eligibleMembers.length} member(s) to JSON`);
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

  const filteredAllMembers = allMembers.filter(member => {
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

  const filteredInvitations = invitations.filter(invitation => {
    if (!searchTerm) return true;
    const search = searchTerm.toLowerCase();
    return (
      invitation.email.toLowerCase().includes(search) ||
      getRoleLabel(invitation.role).toLowerCase().includes(search) ||
      getBranchName(invitation.branchId).toLowerCase().includes(search)
    );
  });

  console.log('[UsersPage] Render check - loading:', loading, 'members:', members.length, 'invitations:', invitations.length);

  if (loading) {
    console.log('[UsersPage] Showing loading state');
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  console.log('[UsersPage] Rendering main content');
  return (
    <AdminGuard>
      <div className="p-6 bg-gray-50 min-h-screen">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900">Users</h1>
              <p className="text-sm text-gray-600 mt-1">Manage users and invitations</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  console.log('[UsersPage] 🔄 Manual refresh button clicked');
                  console.log('[UsersPage] Current state:', {
                    companyId: userProfile?.companyId,
                    membersCount: members.length,
                    invitationsCount: invitations.length,
                  });
                  
                  // Test direct query to companyMembers
                  if (userProfile?.companyId) {
                    try {
                      console.log('[UsersPage] 🧪 Testing direct query to companyMembers...');
                      const { collection, query, where, getDocs } = await import('firebase/firestore');
                      const { db } = await import('@/lib/firebase/config');
                      const membersRef = collection(db, 'companyMembers');
                      const testQuery = query(
                        membersRef,
                        where('companyId', '==', userProfile.companyId)
                      );
                      const testSnapshot = await getDocs(testQuery);
                      console.log('[UsersPage] 🧪 Direct query result:', {
                        totalDocs: testSnapshot.docs.length,
                        docs: testSnapshot.docs.map(doc => ({
                          id: doc.id,
                          data: doc.data(),
                        })),
                      });
                    } catch (testError: any) {
                      console.error('[UsersPage] 🧪 Direct query test failed:', testError);
                      alert(`Test query failed: ${testError.message}`);
                    }
                  }
                  
                  await loadData();
                  // Debug: Also check all invitations directly
                  if (userProfile?.companyId) {
                    console.log('[UsersPage] Debug: Checking all invitations directly...');
                    await debugGetAllInvitations(userProfile.companyId);
                  }
                }}
                className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                title="Refresh list"
              >
                <RefreshCw className="w-4 h-4" />
                Refresh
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
              placeholder="Search users by name or email..."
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
                onClick={() => setActiveTab('companyMembers')}
                className={`
                  flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors
                  ${activeTab === 'companyMembers'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }
                `}
              >
                <Users className="w-5 h-5" />
                Company Members
                <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                  activeTab === 'companyMembers'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {filteredAllMembers.length}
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
                              {member.identity?.displayName?.charAt(0).toUpperCase() || 'U'}
                            </div>
                            <span className="ml-3 text-sm font-medium text-gray-900">
                              {member.identity?.displayName || 'Unknown'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {member.identity?.email || member.userId}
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

          {/* Company Members Tab Content (All Members including Suspended) */}
          {activeTab === 'companyMembers' && (
            <div>
              {/* Export Section */}
              <div className="p-4 border-b border-gray-200 bg-gray-50">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-medium text-gray-700">Export Members</h3>
                    <p className="text-xs text-gray-500 mt-1">
                      Export company owners and active members (invitation accepted) to CSV or JSON
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={exportMembersToCSV}
                      className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors shadow-sm text-sm"
                      title="Export to CSV"
                    >
                      <Download className="w-4 h-4" />
                      Export CSV
                    </button>
                    <button
                      onClick={exportMembersToJSON}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm text-sm"
                      title="Export to JSON"
                    >
                      <Download className="w-4 h-4" />
                      Export JSON
                    </button>
                  </div>
                </div>
              </div>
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
                {filteredAllMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      {searchTerm ? 'No members found matching your search' : 'No members yet'}
                    </td>
                  </tr>
                ) : (
                  filteredAllMembers.map((member) => {
                    const statusBadge = getStatusBadge(member.status);
                    // Get display name with better fallback
                    const displayName = member.identity?.displayName || 
                                      (member.identity?.email ? member.identity.email.split('@')[0] : null) ||
                                      'Unknown User';
                    // Get email with validation (must contain @)
                    const email = member.identity?.email && member.identity.email.includes('@') 
                      ? member.identity.email 
                      : member.userId;
                    // Get initial for avatar
                    const initial = displayName.charAt(0).toUpperCase();
                    
                    return (
                      <tr key={member.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-medium text-sm">
                              {initial}
                            </div>
                            <span className="ml-3 text-sm font-medium text-gray-900">
                              {displayName}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                          {email}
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
            // Small delay to ensure invitation is saved to Firestore
            // The real-time listener should pick it up automatically, but we'll also refresh as fallback
            setTimeout(async () => {
              if (userProfile?.companyId) {
                await loadData();
                // Switch to invitations tab if we have invitations
                const freshInvitations = await getPendingInvitations(userProfile.companyId);
                if (freshInvitations.length > 0) {
                  setActiveTab('invitations');
                }
              }
            }, 1500);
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
