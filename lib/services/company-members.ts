import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
  runTransaction,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  CompanyMember,
  CompanyMemberRole,
  MembershipStatus,
  getRolePermissions,
} from '@/types/membership';

/**
 * Create a company membership
 * This links a user identity to a company with a role
 */
export const createCompanyMember = async (
  userId: string,
  companyId: string,
  role: CompanyMemberRole,
  branchId: string | undefined,
  invitedBy: string
): Promise<string> => {
  try {
    // Use userId_companyId as document ID to match Firestore rules expectations
    // This allows rules to efficiently check membership using exists() and get()
    const memberId = `${userId}_${companyId}`;
    const memberRef = doc(db, 'companyMembers', memberId);
    const now = Timestamp.now();

    const member: any = {
      userId,
      companyId,
      role,
      permissions: getRolePermissions(role),
      status: MembershipStatus.ACTIVE,
      invitedBy,
      invitedAt: now,
      joinedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    // Only include branchId if it's provided (Firestore doesn't allow undefined)
    if (branchId && branchId.trim()) {
      member.branchId = branchId.trim();
    }

    // Use merge: true to handle case where membership already exists
    await setDoc(memberRef, member, { merge: true });
    console.log('[createCompanyMember] Created/updated membership with ID:', memberId);
    return memberId; // Return the ID we used
  } catch (error: any) {
    console.error('Error creating company member:', error);
    throw error;
  }
};

/**
 * Get company membership by user ID and company ID
 */
export const getCompanyMember = async (
  userId: string,
  companyId: string
): Promise<CompanyMember | null> => {
  try {
    const membersRef = collection(db, 'companyMembers');
    const q = query(
      membersRef,
      where('userId', '==', userId),
      where('companyId', '==', companyId),
      where('status', '==', MembershipStatus.ACTIVE),
      limit(1)
    );

    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      return null;
    }

    const memberDoc = snapshot.docs[0];
    return {
      id: memberDoc.id,
      ...memberDoc.data(),
    } as CompanyMember;
  } catch (error) {
    console.error('Error getting company member:', error);
    return null;
  }
};

/**
 * Get company membership by user ID (first active membership)
 * Used when we don't know the companyId
 */
export const getCompanyMemberByUserId = async (userId: string): Promise<CompanyMember | null> => {
  try {
    const membersRef = collection(db, 'companyMembers');
    const q = query(
      membersRef,
      where('userId', '==', userId),
      where('status', '==', MembershipStatus.ACTIVE),
      limit(1)
    );

    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      return null;
    }

    const memberDoc = snapshot.docs[0];
    return {
      id: memberDoc.id,
      ...memberDoc.data(),
    } as CompanyMember;
  } catch (error) {
    console.error('Error getting company member by userId:', error);
    return null;
  }
};

/**
 * Get all members for a company (including suspended)
 * Use getActiveCompanyMembers() if you only need active members
 */
export const getCompanyMembers = async (companyId: string): Promise<CompanyMember[]> => {
  try {
    const membersRef = collection(db, 'companyMembers');
    const q = query(
      membersRef,
      where('companyId', '==', companyId),
      orderBy('createdAt', 'asc') // Oldest first (OWNER will be first)
    );

    const snapshot = await getDocs(q);
    const members = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    })) as CompanyMember[];

    console.log(`[getCompanyMembers] Found ${members.length} total members for company ${companyId}`);
    console.log(`[getCompanyMembers] Status breakdown:`, {
      active: members.filter(m => m.status === MembershipStatus.ACTIVE).length,
      pending: members.filter(m => m.status === MembershipStatus.PENDING).length,
      suspended: members.filter(m => m.status === MembershipStatus.SUSPENDED).length,
    });

    return members;
  } catch (error: any) {
    // If orderBy fails, try without it
    if (error.code === 'failed-precondition') {
      console.warn('[getCompanyMembers] OrderBy failed, trying without orderBy:', error.message);
      try {
        const membersRef = collection(db, 'companyMembers');
        const q = query(
          membersRef,
          where('companyId', '==', companyId)
        );
        const snapshot = await getDocs(q);
        const members = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as CompanyMember[];

        console.log(`[getCompanyMembers] Found ${members.length} total members (without orderBy) for company ${companyId}`);
        console.log(`[getCompanyMembers] Status breakdown:`, {
          active: members.filter(m => m.status === MembershipStatus.ACTIVE).length,
          pending: members.filter(m => m.status === MembershipStatus.PENDING).length,
          suspended: members.filter(m => m.status === MembershipStatus.SUSPENDED).length,
        });

        // Sort in memory: OWNER first, then by creation date
        return members.sort((a, b) => {
          if (a.role === CompanyMemberRole.OWNER && b.role !== CompanyMemberRole.OWNER) return -1;
          if (a.role !== CompanyMemberRole.OWNER && b.role === CompanyMemberRole.OWNER) return 1;
          const aDate = a.createdAt?.toMillis?.() || a.createdAt?.seconds * 1000 || 0;
          const bDate = b.createdAt?.toMillis?.() || b.createdAt?.seconds * 1000 || 0;
          return aDate - bDate;
        });
      } catch (fallbackError) {
        console.error('[getCompanyMembers] Error getting company members (fallback):', fallbackError);
        return [];
      }
    }
    console.error('[getCompanyMembers] Error getting company members:', error);
    console.error('[getCompanyMembers] Error details:', {
      code: error.code,
      message: error.message,
      stack: error.stack,
    });
    return [];
  }
};

/**
 * Update company member (by userId and companyId)
 * Used to update branch assignment or other fields
 */
export const updateCompanyMember = async (
  userId: string,
  companyId: string,
  updates: Partial<Pick<CompanyMember, 'branchId' | 'role'>>
): Promise<void> => {
  try {
    // Use the same ID format as createCompanyMember: userId_companyId
    const memberId = `${userId}_${companyId}`;
    const memberRef = doc(db, 'companyMembers', memberId);
    
    // Verify the document exists before updating
    const memberDoc = await getDoc(memberRef);
    if (!memberDoc.exists()) {
      throw new Error('Company membership not found');
    }
    const { deleteField } = await import('firebase/firestore');
    
    const updateData: any = {
      updatedAt: Timestamp.now(),
    };

    if (updates.role !== undefined) {
      updateData.role = updates.role;
      updateData.permissions = getRolePermissions(updates.role);
    }

    if (updates.branchId !== undefined) {
      if (updates.branchId && updates.branchId.trim()) {
        updateData.branchId = updates.branchId.trim();
      } else {
        updateData.branchId = deleteField();
      }
    }

    await updateDoc(memberRef, updateData);
  } catch (error: any) {
    console.error('Error updating company member:', error);
    throw error;
  }
};

/**
 * Update company member role
 * Backend must validate permissions before calling this
 */
export const updateMemberRole = async (
  memberId: string,
  role: CompanyMemberRole,
  branchId?: string | undefined
): Promise<void> => {
  try {
    const memberRef = doc(db, 'companyMembers', memberId);
    const { deleteField } = await import('firebase/firestore');
    
    const updateData: any = {
      role,
      permissions: getRolePermissions(role),
      updatedAt: Timestamp.now(),
    };

    // Only include branchId if it's provided (Firestore doesn't allow undefined or null)
    if (branchId && branchId.trim()) {
      updateData.branchId = branchId.trim();
    } else {
      // Use deleteField() to remove the field if it's empty
      updateData.branchId = deleteField();
    }

    await updateDoc(memberRef, updateData);
  } catch (error: any) {
    console.error('Error updating member role:', error);
    throw error;
  }
};

/**
 * Suspend a company member
 */
export const suspendMember = async (memberId: string): Promise<void> => {
  try {
    const memberRef = doc(db, 'companyMembers', memberId);
    await updateDoc(memberRef, {
      status: MembershipStatus.SUSPENDED,
      updatedAt: Timestamp.now(),
    });
  } catch (error: any) {
    console.error('Error suspending member:', error);
    throw error;
  }
};

/**
 * Activate a suspended member
 */
export const activateMember = async (memberId: string): Promise<void> => {
  try {
    const memberRef = doc(db, 'companyMembers', memberId);
    await updateDoc(memberRef, {
      status: MembershipStatus.ACTIVE,
      updatedAt: Timestamp.now(),
    });
  } catch (error: any) {
    console.error('Error activating member:', error);
    throw error;
  }
};

/**
 * Remove company membership (soft delete by setting status)
 * Note: For OWNER role, additional validation required
 */
export const removeMember = async (memberId: string): Promise<void> => {
  try {
    const memberRef = doc(db, 'companyMembers', memberId);
    const memberDoc = await getDoc(memberRef);
    
    if (!memberDoc.exists()) {
      throw new Error('Member not found');
    }

    const member = memberDoc.data() as CompanyMember;
    
    // Prevent removing OWNER
    if (member.role === CompanyMemberRole.OWNER) {
      throw new Error('Cannot remove company owner');
    }

    // Update status instead of deleting (for audit trail)
    await updateDoc(memberRef, {
      status: MembershipStatus.SUSPENDED,
      updatedAt: Timestamp.now(),
    });
  } catch (error: any) {
    console.error('Error removing member:', error);
    throw error;
  }
};

/**
 * Helper function to map old UserRole to CompanyMemberRole
 */
function mapUserRoleToCompanyMemberRole(userRole: string): CompanyMemberRole {
  const roleMap: Record<string, CompanyMemberRole> = {
    'company_admin': CompanyMemberRole.ADMIN,
    'super_admin': CompanyMemberRole.ADMIN,
    'branch_manager': CompanyMemberRole.MANAGER,
    'cashier': CompanyMemberRole.CASHIER,
    'stock_clerk': CompanyMemberRole.CASHIER,
    'accountant': CompanyMemberRole.CASHIER,
  };
  return roleMap[userRole] || CompanyMemberRole.CASHIER;
}

/**
 * Get active members for a company (for display purposes)
 * Only returns members with ACTIVE or PENDING status
 * Also syncs active users from the 'users' collection to 'companyMembers' if they don't exist
 */
export const getActiveCompanyMembers = async (companyId: string): Promise<CompanyMember[]> => {
  try {
    console.log(`[getActiveCompanyMembers] ===== START =====`);
    console.log(`[getActiveCompanyMembers] Fetching active members for company: ${companyId}`);
    console.log(`[getActiveCompanyMembers] MembershipStatus.ACTIVE = "${MembershipStatus.ACTIVE}"`);
    console.log(`[getActiveCompanyMembers] MembershipStatus.PENDING = "${MembershipStatus.PENDING}"`);
    
    // Try to query with status filter first (more efficient if index exists)
    const membersRef = collection(db, 'companyMembers');
    let snapshot;
    
    try {
      // Try querying with status filter (requires composite index: companyId + status + createdAt)
      console.log(`[getActiveCompanyMembers] Attempting query with status filter...`);
      const activeQuery = query(
        membersRef,
        where('companyId', '==', companyId),
        where('status', '==', MembershipStatus.ACTIVE),
        orderBy('createdAt', 'asc')
      );
      snapshot = await getDocs(activeQuery);
      console.log(`[getActiveCompanyMembers] ✅ Query with status filter: Found ${snapshot.docs.length} active members`);
      
      // Log each document found
      snapshot.docs.forEach((doc, index) => {
        const data = doc.data();
        console.log(`[getActiveCompanyMembers] Active member doc ${index + 1}:`, {
          id: doc.id,
          userId: data.userId,
          status: data.status,
          role: data.role,
        });
      });
      
      // Also get pending members
      const pendingQuery = query(
        membersRef,
        where('companyId', '==', companyId),
        where('status', '==', MembershipStatus.PENDING),
        orderBy('createdAt', 'asc')
      );
      const pendingSnapshot = await getDocs(pendingQuery);
      console.log(`[getActiveCompanyMembers] Query with status filter: Found ${pendingSnapshot.docs.length} pending members`);
      
      // Combine results
      const allDocs = [...snapshot.docs, ...pendingSnapshot.docs];
      const members = allDocs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
        } as CompanyMember;
      });

      // Log each member for debugging
      console.log(`[getActiveCompanyMembers] Found ${members.length} total members (active + pending):`);
      members.forEach((member, index) => {
        console.log(`[getActiveCompanyMembers] Member ${index + 1}:`, {
          id: member.id,
          userId: member.userId,
          companyId: member.companyId,
          status: member.status,
          role: member.role,
          createdAt: member.createdAt?.toMillis?.() || member.createdAt?.seconds * 1000 || 'N/A',
        });
      });

      // Sort in memory: OWNER first, then by creation date
      let sorted = members.sort((a, b) => {
        if (a.role === CompanyMemberRole.OWNER && b.role !== CompanyMemberRole.OWNER) return -1;
        if (a.role !== CompanyMemberRole.OWNER && b.role === CompanyMemberRole.OWNER) return 1;
        const aDate = a.createdAt?.toMillis?.() || a.createdAt?.seconds * 1000 || 0;
        const bDate = b.createdAt?.toMillis?.() || b.createdAt?.seconds * 1000 || 0;
        return aDate - bDate;
      });

      // Also sync user identity data for members who might be missing it
      console.log(`[getActiveCompanyMembers] 🔄 Checking and syncing user identity data for members...`);
      try {
        const { getUserIdentity, createOrUpdateUserIdentity } = await import('@/lib/services/user-identities');
        for (const member of sorted) {
          try {
            const identity = await getUserIdentity(member.userId);
            // If identity is missing or incomplete (missing email or displayName), log a warning
            if (!identity || !identity.email || !identity.displayName || identity.displayName === 'Unknown') {
              console.warn(`[getActiveCompanyMembers] ⚠️ User identity missing or incomplete for member ${member.userId}:`, {
                hasIdentity: !!identity,
                hasEmail: !!identity?.email,
                hasDisplayName: !!identity?.displayName,
                email: identity?.email,
                displayName: identity?.displayName,
              });
              // Note: We can't easily fix this from client-side without Admin SDK
              // This would require an API endpoint with Admin SDK access
            }
          } catch (identityError) {
            console.error(`[getActiveCompanyMembers] Error checking identity for member ${member.userId}:`, identityError);
          }
        }
      } catch (syncError) {
        console.error(`[getActiveCompanyMembers] Error during identity sync check:`, syncError);
        // Continue even if identity check fails
      }

      // Now sync active users from 'users' collection who don't have companyMembers entries
      console.log(`[getActiveCompanyMembers] 🔄 Syncing active users from 'users' collection...`);
      try {
        const usersRef = collection(db, 'users');
        const usersQuery = query(
          usersRef,
          where('companyId', '==', companyId),
          where('isActive', '==', true)
        );
        const usersSnapshot = await getDocs(usersQuery);
        console.log(`[getActiveCompanyMembers] Found ${usersSnapshot.docs.length} active users in 'users' collection`);

        // Get existing member user IDs to avoid duplicates
        const existingMemberUserIds = new Set(sorted.map(m => m.userId));
        const { UserRole } = await import('@/types');

        // Create companyMembers entries for users that don't have them
        for (const userDoc of usersSnapshot.docs) {
          const userData = userDoc.data();
          const userId = userDoc.id;

          // Skip if user already has a companyMembers entry
          if (existingMemberUserIds.has(userId)) {
            console.log(`[getActiveCompanyMembers] User ${userId} (${userData.email}) already has companyMembers entry, skipping`);
            continue;
          }

          // Map old UserRole to CompanyMemberRole
          const userRole = userData.role || 'cashier';
          const memberRole = mapUserRoleToCompanyMemberRole(userRole);

          console.log(`[getActiveCompanyMembers] 🔄 Creating companyMembers entry for user ${userId} (${userData.email}) with role ${memberRole}`);
          
          try {
            // Create companyMembers entry for this active user
            const newMemberId = await createCompanyMember(
              userId,
              companyId,
              memberRole,
              userData.branchId || undefined,
              userId // Self-invited (for users created before new system)
            );

            // Add the newly created member to our list
            const newMember: CompanyMember = {
              id: newMemberId,
              userId,
              companyId,
              role: memberRole,
              permissions: getRolePermissions(memberRole),
              status: MembershipStatus.ACTIVE,
              branchId: userData.branchId || undefined,
              invitedBy: userId,
              invitedAt: userData.createdAt || Timestamp.now(),
              joinedAt: userData.createdAt || Timestamp.now(),
              createdAt: userData.createdAt || Timestamp.now(),
              updatedAt: Timestamp.now(),
            };

            sorted.push(newMember);
            console.log(`[getActiveCompanyMembers] ✅ Created companyMembers entry for user ${userId}`);
          } catch (createError: any) {
            console.error(`[getActiveCompanyMembers] ❌ Error creating companyMembers entry for user ${userId}:`, createError);
            // Continue with other users even if one fails
          }
        }
      } catch (usersError: any) {
        console.error(`[getActiveCompanyMembers] ⚠️ Error syncing users from 'users' collection:`, usersError);
        console.error(`[getActiveCompanyMembers] Error details:`, {
          code: usersError?.code,
          message: usersError?.message,
          stack: usersError?.stack,
        });
        // Try fallback query without isActive filter if the query fails
        if (usersError?.code === 'failed-precondition' || usersError?.code === 'unavailable') {
          console.log(`[getActiveCompanyMembers] Trying fallback query without isActive filter...`);
          try {
            const usersRef = collection(db, 'users');
            const fallbackQuery = query(
              usersRef,
              where('companyId', '==', companyId)
            );
            const fallbackSnapshot = await getDocs(fallbackQuery);
            console.log(`[getActiveCompanyMembers] Fallback query found ${fallbackSnapshot.docs.length} users`);
            
            const existingMemberUserIds = new Set(sorted.map(m => m.userId));
            for (const userDoc of fallbackSnapshot.docs) {
              const userData = userDoc.data();
              const userId = userDoc.id;
              
              // Only process active users
              if (!userData.isActive) {
                continue;
              }
              
              if (existingMemberUserIds.has(userId)) {
                continue;
              }

              const userRole = userData.role || 'cashier';
              const memberRole = mapUserRoleToCompanyMemberRole(userRole);

              try {
                const newMemberId = await createCompanyMember(
                  userId,
                  companyId,
                  memberRole,
                  userData.branchId || undefined,
                  userId
                );

                const newMember: CompanyMember = {
                  id: newMemberId,
                  userId,
                  companyId,
                  role: memberRole,
                  permissions: getRolePermissions(memberRole),
                  status: MembershipStatus.ACTIVE,
                  branchId: userData.branchId || undefined,
                  invitedBy: userId,
                  invitedAt: userData.createdAt || Timestamp.now(),
                  joinedAt: userData.createdAt || Timestamp.now(),
                  createdAt: userData.createdAt || Timestamp.now(),
                  updatedAt: Timestamp.now(),
                };

                sorted.push(newMember);
                console.log(`[getActiveCompanyMembers] ✅ Created companyMembers entry for user ${userId} via fallback`);
              } catch (createError: any) {
                console.error(`[getActiveCompanyMembers] ❌ Error creating companyMembers entry for user ${userId} (fallback):`, createError);
              }
            }
          } catch (fallbackError: any) {
            console.error(`[getActiveCompanyMembers] ❌ Fallback query also failed:`, fallbackError);
          }
        }
        // Continue even if sync fails - at least return existing members
      }

      // Re-sort after adding new members
      sorted = sorted.sort((a, b) => {
        if (a.role === CompanyMemberRole.OWNER && b.role !== CompanyMemberRole.OWNER) return -1;
        if (a.role !== CompanyMemberRole.OWNER && b.role === CompanyMemberRole.OWNER) return 1;
        const aDate = a.createdAt?.toMillis?.() || a.createdAt?.seconds * 1000 || 0;
        const bDate = b.createdAt?.toMillis?.() || b.createdAt?.seconds * 1000 || 0;
        return aDate - bDate;
      });

      console.log(`[getActiveCompanyMembers] ✅ Returning ${sorted.length} active/pending members after sorting and syncing`);
      return sorted;
    } catch (queryError: any) {
      // If query with status filter fails (likely missing index), fall back to fetching all and filtering
      console.error(`[getActiveCompanyMembers] ❌ Query error:`, {
        code: queryError.code,
        message: queryError.message,
        stack: queryError.stack,
      });
      
      if (queryError.code === 'failed-precondition' || queryError.code === 'unavailable') {
        console.warn(`[getActiveCompanyMembers] Query with status filter failed (may need index):`, queryError.message);
        console.log(`[getActiveCompanyMembers] Falling back to fetching all members and filtering in memory...`);
        
        // Try a simpler query without orderBy first
        try {
          console.log(`[getActiveCompanyMembers] Trying simple query without orderBy...`);
          const simpleQuery = query(
            membersRef,
            where('companyId', '==', companyId),
            where('status', '==', MembershipStatus.ACTIVE)
          );
          const simpleSnapshot = await getDocs(simpleQuery);
          console.log(`[getActiveCompanyMembers] Simple query found ${simpleSnapshot.docs.length} active members`);
          
          const pendingSimpleQuery = query(
            membersRef,
            where('companyId', '==', companyId),
            where('status', '==', MembershipStatus.PENDING)
          );
          const pendingSimpleSnapshot = await getDocs(pendingSimpleQuery);
          console.log(`[getActiveCompanyMembers] Simple query found ${pendingSimpleSnapshot.docs.length} pending members`);
          
          const allDocs = [...simpleSnapshot.docs, ...pendingSimpleSnapshot.docs];
          const members = allDocs.map((doc) => {
            const data = doc.data();
            return {
              id: doc.id,
              ...data,
            } as CompanyMember;
          });
          
          // Sort in memory
          let sorted = members.sort((a, b) => {
            if (a.role === CompanyMemberRole.OWNER && b.role !== CompanyMemberRole.OWNER) return -1;
            if (a.role !== CompanyMemberRole.OWNER && b.role === CompanyMemberRole.OWNER) return 1;
            const aDate = a.createdAt?.toMillis?.() || a.createdAt?.seconds * 1000 || 0;
            const bDate = b.createdAt?.toMillis?.() || b.createdAt?.seconds * 1000 || 0;
            return aDate - bDate;
          });

          // Sync active users from 'users' collection (same logic as above)
          console.log(`[getActiveCompanyMembers] 🔄 Syncing active users from 'users' collection (simple query path)...`);
          try {
            const usersRef = collection(db, 'users');
            const usersQuery = query(
              usersRef,
              where('companyId', '==', companyId),
              where('isActive', '==', true)
            );
            const usersSnapshot = await getDocs(usersQuery);
            console.log(`[getActiveCompanyMembers] Found ${usersSnapshot.docs.length} active users in 'users' collection`);

            const existingMemberUserIds = new Set(sorted.map(m => m.userId));
            const { UserRole } = await import('@/types');

            for (const userDoc of usersSnapshot.docs) {
              const userData = userDoc.data();
              const userId = userDoc.id;

              if (existingMemberUserIds.has(userId)) {
                continue;
              }

              const userRole = userData.role || 'cashier';
              const memberRole = mapUserRoleToCompanyMemberRole(userRole);

              console.log(`[getActiveCompanyMembers] 🔄 Creating companyMembers entry for user ${userId} (${userData.email}) with role ${memberRole}`);
              
              try {
                const newMemberId = await createCompanyMember(
                  userId,
                  companyId,
                  memberRole,
                  userData.branchId || undefined,
                  userId
                );

                const newMember: CompanyMember = {
                  id: newMemberId,
                  userId,
                  companyId,
                  role: memberRole,
                  permissions: getRolePermissions(memberRole),
                  status: MembershipStatus.ACTIVE,
                  branchId: userData.branchId || undefined,
                  invitedBy: userId,
                  invitedAt: userData.createdAt || Timestamp.now(),
                  joinedAt: userData.createdAt || Timestamp.now(),
                  createdAt: userData.createdAt || Timestamp.now(),
                  updatedAt: Timestamp.now(),
                };

                sorted.push(newMember);
              } catch (createError: any) {
                console.error(`[getActiveCompanyMembers] ❌ Error creating companyMembers entry for user ${userId}:`, createError);
              }
            }

            // Re-sort after adding new members
            sorted = sorted.sort((a, b) => {
              if (a.role === CompanyMemberRole.OWNER && b.role !== CompanyMemberRole.OWNER) return -1;
              if (a.role !== CompanyMemberRole.OWNER && b.role === CompanyMemberRole.OWNER) return 1;
              const aDate = a.createdAt?.toMillis?.() || a.createdAt?.seconds * 1000 || 0;
              const bDate = b.createdAt?.toMillis?.() || b.createdAt?.seconds * 1000 || 0;
              return aDate - bDate;
            });
          } catch (usersError: any) {
            console.error(`[getActiveCompanyMembers] ⚠️ Error syncing users from 'users' collection:`, usersError);
          }
          
          console.log(`[getActiveCompanyMembers] ✅ Returning ${sorted.length} members from simple query after syncing`);
          return sorted;
        } catch (simpleError: any) {
          console.error(`[getActiveCompanyMembers] Simple query also failed:`, simpleError);
        }
        
        const allMembers = await getCompanyMembers(companyId);
        console.log(`[getActiveCompanyMembers] All members status breakdown:`, {
          total: allMembers.length,
          active: allMembers.filter(m => m.status === MembershipStatus.ACTIVE).length,
          pending: allMembers.filter(m => m.status === MembershipStatus.PENDING).length,
          suspended: allMembers.filter(m => m.status === MembershipStatus.SUSPENDED).length,
        });
        
        // Log each member's status for debugging
        allMembers.forEach((member, index) => {
          console.log(`[getActiveCompanyMembers] Member ${index + 1}:`, {
            id: member.id,
            userId: member.userId,
            status: member.status,
            statusType: typeof member.status,
            role: member.role,
          });
        });
        
        let activeMembers = allMembers.filter(
          (member) => member.status === MembershipStatus.ACTIVE || member.status === MembershipStatus.PENDING
        );

        console.log(`[getActiveCompanyMembers] ✅ Filtered to ${activeMembers.length} active/pending members from ${allMembers.length} total`);

        // Sync active users from 'users' collection (same logic as above)
        console.log(`[getActiveCompanyMembers] 🔄 Syncing active users from 'users' collection (fallback path)...`);
        try {
          const usersRef = collection(db, 'users');
          const usersQuery = query(
            usersRef,
            where('companyId', '==', companyId),
            where('isActive', '==', true)
          );
          const usersSnapshot = await getDocs(usersQuery);
          console.log(`[getActiveCompanyMembers] Found ${usersSnapshot.docs.length} active users in 'users' collection`);

          const existingMemberUserIds = new Set(activeMembers.map(m => m.userId));
          const { UserRole } = await import('@/types');

          for (const userDoc of usersSnapshot.docs) {
            const userData = userDoc.data();
            const userId = userDoc.id;

            if (existingMemberUserIds.has(userId)) {
              continue;
            }

            const userRole = userData.role || 'cashier';
            const memberRole = mapUserRoleToCompanyMemberRole(userRole);

            console.log(`[getActiveCompanyMembers] 🔄 Creating companyMembers entry for user ${userId} (${userData.email}) with role ${memberRole}`);
            
            try {
              const newMemberId = await createCompanyMember(
                userId,
                companyId,
                memberRole,
                userData.branchId || undefined,
                userId
              );

              const newMember: CompanyMember = {
                id: newMemberId,
                userId,
                companyId,
                role: memberRole,
                permissions: getRolePermissions(memberRole),
                status: MembershipStatus.ACTIVE,
                branchId: userData.branchId || undefined,
                invitedBy: userId,
                invitedAt: userData.createdAt || Timestamp.now(),
                joinedAt: userData.createdAt || Timestamp.now(),
                createdAt: userData.createdAt || Timestamp.now(),
                updatedAt: Timestamp.now(),
              };

              activeMembers.push(newMember);
            } catch (createError: any) {
              console.error(`[getActiveCompanyMembers] ❌ Error creating companyMembers entry for user ${userId}:`, createError);
            }
          }

          // Re-sort after adding new members
          activeMembers = activeMembers.sort((a, b) => {
            if (a.role === CompanyMemberRole.OWNER && b.role !== CompanyMemberRole.OWNER) return -1;
            if (a.role !== CompanyMemberRole.OWNER && b.role === CompanyMemberRole.OWNER) return 1;
            const aDate = a.createdAt?.toMillis?.() || a.createdAt?.seconds * 1000 || 0;
            const bDate = b.createdAt?.toMillis?.() || b.createdAt?.seconds * 1000 || 0;
            return aDate - bDate;
          });
        } catch (usersError: any) {
          console.error(`[getActiveCompanyMembers] ⚠️ Error syncing users from 'users' collection:`, usersError);
        }

        activeMembers.forEach((member, index) => {
          console.log(`[getActiveCompanyMembers] Active member ${index + 1}:`, {
            id: member.id,
            userId: member.userId,
            status: member.status,
            role: member.role,
          });
        });
        
        console.log(`[getActiveCompanyMembers] ✅ Returning ${activeMembers.length} active/pending members after syncing`);
        return activeMembers;
      }
      throw queryError;
    }
  } catch (error: any) {
    console.error('[getActiveCompanyMembers] Error getting active company members:', error);
    console.error('[getActiveCompanyMembers] Error details:', {
      code: error.code,
      message: error.message,
      stack: error.stack,
    });
    return [];
  }
};

