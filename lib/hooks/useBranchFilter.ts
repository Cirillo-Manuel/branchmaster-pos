import { useAuthStore } from '@/store/auth-store';
import { useViewLevelStore, getEffectiveBranchFilter, useInitializeViewLevel } from '@/store/view-level-store';

interface BranchFilter {
  companyId: string | undefined;
  branchId: string | null | undefined;
}

/**
 * Hook to get the effective branch filter based on user role and view level
 * Returns an object with companyId and branchId for filtering data
 */
export const useBranchFilter = (): BranchFilter => {
  const { userProfile } = useAuthStore();
  const { viewLevel, selectedBranchId } = useViewLevelStore();

  // Initialize view level based on user role
  useInitializeViewLevel(userProfile?.role, userProfile?.branchId);

  const companyId = userProfile?.companyId;
  const userBranchId = userProfile?.branchId;
  const userRole = userProfile?.role;

  const effectiveBranchId = userRole
    ? getEffectiveBranchFilter(userRole, userBranchId, viewLevel, selectedBranchId)
    : undefined;

  return {
    companyId: companyId,
    branchId: effectiveBranchId,
  };
};

