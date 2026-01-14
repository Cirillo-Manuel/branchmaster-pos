'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import { getUserIdentity } from '@/lib/services/user-identities';
import { getCompanyMembers } from '@/lib/services/company-members';
import {
  getUserPermissions,
  grantPermission,
  revokePermission,
  getAvailablePermissions,
  resourceActionToPermission,
  parsePermission,
} from '@/lib/services/user-permissions';
import { UserIdentity } from '@/types/membership';
import { CompanyMember, Permission, getRolePermissions } from '@/types/membership';
import { Resource, Action } from '@/lib/rbac/permissions';
import AdminGuard from '@/components/admin/AdminGuard';
import PageContainer from '@/components/layout/PageContainer';
import { useHeader } from '@/components/layout/HeaderContext';
import { ArrowLeft, Check, X, Shield, Save, RefreshCw } from 'lucide-react';
import Button from '@/components/ui/button';

export default function UserPermissionsPage() {
  const router = useRouter();
  const params = useParams();
  const userId = params.userId as string;
  const { userProfile } = useAuthStore();
  const { setTitle } = useHeader();
  
  const [userIdentity, setUserIdentity] = useState<UserIdentity | null>(null);
  const [member, setMember] = useState<CompanyMember | null>(null);
  const [userPermissions, setUserPermissions] = useState<Permission[]>([]);
  const [availablePermissions, setAvailablePermissions] = useState(getAvailablePermissions());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [permissionStates, setPermissionStates] = useState<Map<string, boolean>>(new Map());

  useEffect(() => {
    if (userProfile?.companyId && userId) {
      loadData();
    }
  }, [userProfile, userId]);

  useEffect(() => {
    setTitle('User Permissions');
    return () => setTitle(null);
  }, [setTitle]);

  const loadData = async () => {
    if (!userProfile?.companyId) return;

    try {
      setLoading(true);
      const [identity, members] = await Promise.all([
        getUserIdentity(userId),
        getCompanyMembers(userProfile.companyId),
      ]);

      const userMember = members.find((m) => m.userId === userId);
      if (!userMember) {
        alert('User not found in company');
        router.push('/dashboard/admin/users-v2');
        return;
      }

      setUserIdentity(identity);
      setMember(userMember);

      // Get role-based permissions
      const rolePermissions = getRolePermissions(userMember.role);
      
      // Get granted permissions (stored in member.permissions)
      const grantedPermissions = userMember.permissions || [];
      
      // Combine role permissions and granted permissions
      const allPermissions = [...new Set([...rolePermissions, ...grantedPermissions])];
      setUserPermissions(allPermissions);

      // Initialize permission states
      const states = new Map<string, boolean>();
      availablePermissions.forEach((permGroup) => {
        permGroup.actions.forEach((actionItem) => {
          const perm = resourceActionToPermission(permGroup.resource, actionItem.action);
          // Check if permission is granted (not just from role)
          const isGranted = grantedPermissions.includes(perm);
          // Check if permission is available from role
          const isFromRole = rolePermissions.includes(perm);
          states.set(perm, isGranted || isFromRole);
        });
      });
      setPermissionStates(states);
    } catch (error) {
      console.error('Error loading user permissions:', error);
      alert('Failed to load user permissions');
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePermission = async (resource: Resource, action: Action) => {
    if (!userProfile?.companyId || !member) return;

    const permission = resourceActionToPermission(resource, action);
    const rolePermissions = getRolePermissions(member.role);
    const isFromRole = rolePermissions.includes(permission);
    
    // Can't revoke role-based permissions
    if (isFromRole) {
      alert('This permission is part of the user\'s role and cannot be revoked. Change the user\'s role instead.');
      return;
    }

    const currentState = permissionStates.get(permission) || false;
    const grantedPermissions = member.permissions || [];
    const isCurrentlyGranted = grantedPermissions.includes(permission);

    setSaving(true);
    try {
      if (currentState && !isFromRole) {
        // Revoke permission
        await revokePermission(userId, userProfile.companyId, permission);
        // Update local state
        const newGranted = grantedPermissions.filter((p) => p !== permission);
        setMember({ ...member, permissions: newGranted });
        setPermissionStates(new Map(permissionStates.set(permission, false)));
      } else if (!currentState) {
        // Grant permission
        await grantPermission(userId, userProfile.companyId, permission);
        // Update local state
        const newGranted = [...grantedPermissions, permission];
        setMember({ ...member, permissions: newGranted });
        setPermissionStates(new Map(permissionStates.set(permission, true)));
      }
    } catch (error: any) {
      console.error('Error updating permission:', error);
      alert(error.message || 'Failed to update permission');
    } finally {
      setSaving(false);
    }
  };

  const getRoleLabel = (role: string): string => {
    const labels: Record<string, string> = {
      OWNER: 'Owner',
      ADMIN: 'Admin',
      MANAGER: 'Manager',
      CASHIER: 'Cashier',
      VIEWER: 'Viewer',
    };
    return labels[role] || role;
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      </PageContainer>
    );
  }

  if (!userIdentity || !member) {
    return (
      <PageContainer>
        <div className="text-center py-12">
          <p className="text-gray-500">User not found</p>
          <Button onClick={() => router.push('/dashboard/admin/users-v2')} className="mt-4">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Users
          </Button>
        </div>
      </PageContainer>
    );
  }

  const rolePermissions = getRolePermissions(member.role);
  const grantedPermissions = member.permissions || [];

  return (
    <AdminGuard>
      <PageContainer maxWidth="2xl" padding="md">
        <div className="space-y-6">
          {/* Header */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">{userIdentity.displayName}</h1>
                <p className="text-gray-500 mt-1">{userIdentity.email}</p>
              </div>
              <Button
                variant="outline"
                onClick={() => router.push('/dashboard/admin/users-v2')}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Users
              </Button>
            </div>

            <div className="flex items-center gap-4 pt-4 border-t border-gray-200">
              <div>
                <span className="text-sm text-gray-500">Role:</span>
                <span className="ml-2 px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                  {getRoleLabel(member.role)}
                </span>
              </div>
              <div>
                <span className="text-sm text-gray-500">Status:</span>
                <span className={`ml-2 px-3 py-1 rounded-full text-sm font-medium ${
                  member.status === 'active'
                    ? 'bg-green-100 text-green-700'
                    : member.status === 'suspended'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-yellow-100 text-yellow-700'
                }`}>
                  {member.status.charAt(0).toUpperCase() + member.status.slice(1)}
                </span>
              </div>
            </div>
          </div>

          {/* Permissions Info */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Shield className="w-5 h-5 text-blue-600 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-semibold text-blue-900 mb-1">About Permissions</h3>
                <p className="text-sm text-blue-800">
                  Users have permissions from their role (which cannot be revoked here) and additional granted permissions.
                  You can grant additional permissions beyond what their role provides, or revoke granted permissions.
                  To change role-based permissions, change the user's role.
                </p>
              </div>
            </div>
          </div>

          {/* Permissions List */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Manage Permissions</h2>
              <p className="text-sm text-gray-500 mt-1">
                Toggle permissions to grant or revoke access. Role-based permissions are shown but cannot be changed here.
              </p>
            </div>

            <div className="divide-y divide-gray-200">
              {availablePermissions.map((permGroup) => {
                const hasAnyPermission = permGroup.actions.some((actionItem) => {
                  const perm = resourceActionToPermission(permGroup.resource, actionItem.action);
                  return permissionStates.get(perm) || false;
                });

                return (
                  <div key={permGroup.resource} className="p-6">
                    <h3 className="font-semibold text-gray-900 mb-4">{permGroup.label}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {permGroup.actions.map((actionItem) => {
                        const permission = resourceActionToPermission(permGroup.resource, actionItem.action);
                        const isFromRole = rolePermissions.includes(permission);
                        const isGranted = grantedPermissions.includes(permission);
                        const isEnabled = permissionStates.get(permission) || false;
                        const canToggle = !isFromRole; // Can only toggle granted permissions

                        return (
                          <div
                            key={permission}
                            className={`flex items-center justify-between p-3 rounded-lg border ${
                              isEnabled
                                ? 'bg-green-50 border-green-200'
                                : 'bg-gray-50 border-gray-200'
                            }`}
                          >
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-gray-900">
                                  {actionItem.label}
                                </span>
                                {isFromRole && (
                                  <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded">
                                    Role
                                  </span>
                                )}
                                {isGranted && !isFromRole && (
                                  <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded">
                                    Granted
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {canToggle ? (
                                <button
                                  onClick={() => handleTogglePermission(permGroup.resource, actionItem.action)}
                                  disabled={saving}
                                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                    isEnabled ? 'bg-blue-600' : 'bg-gray-300'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                      isEnabled ? 'translate-x-6' : 'translate-x-1'
                                    }`}
                                  />
                                </button>
                              ) : (
                                <div className="text-xs text-gray-500 px-2 py-1 bg-gray-100 rounded">
                                  From Role
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Summary */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Permission Summary</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-blue-50 rounded-lg p-4">
                <div className="text-2xl font-bold text-blue-600">
                  {rolePermissions.length}
                </div>
                <div className="text-sm text-blue-700 mt-1">Role Permissions</div>
              </div>
              <div className="bg-green-50 rounded-lg p-4">
                <div className="text-2xl font-bold text-green-600">
                  {grantedPermissions.length}
                </div>
                <div className="text-sm text-green-700 mt-1">Granted Permissions</div>
              </div>
              <div className="bg-purple-50 rounded-lg p-4">
                <div className="text-2xl font-bold text-purple-600">
                  {userPermissions.length}
                </div>
                <div className="text-sm text-purple-700 mt-1">Total Permissions</div>
              </div>
            </div>
          </div>
        </div>
      </PageContainer>
    </AdminGuard>
  );
}

