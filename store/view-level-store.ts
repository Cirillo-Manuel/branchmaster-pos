import { create } from 'zustand';
import { useEffect } from 'react';
import { UserRole } from '@/types';

export type ViewLevel = 'company' | 'branch';

interface ViewLevelState {
  viewLevel: ViewLevel;
  selectedBranchId: string | null;
  setViewLevel: (level: ViewLevel, branchId?: string | null) => void;
  reset: () => void;
}

const defaultState = {
  viewLevel: 'company' as ViewLevel,
  selectedBranchId: null as string | null,
};

export const useViewLevelStore = create<ViewLevelState>((set) => ({
  ...defaultState,
  setViewLevel: (level, branchId = null) => {
    set({
      viewLevel: level,
      selectedBranchId: branchId,
    });
  },
  reset: () => set(defaultState),
}));

// Helper function to get effective branch filter based on user role and view level
export const getEffectiveBranchFilter = (
  userRole: UserRole,
  userBranchId: string | null | undefined,
  viewLevel: ViewLevel,
  selectedBranchId: string | null
): string | null | undefined => {
  // Cashiers and other branch-specific roles can only see their branch
  if (userRole === UserRole.CASHIER || userRole === UserRole.STOCK_CLERK) {
    return userBranchId;
  }

  // Company admins and super admins can switch views
  if (userRole === UserRole.COMPANY_ADMIN || userRole === UserRole.SUPER_ADMIN) {
    if (viewLevel === 'branch' && selectedBranchId) {
      return selectedBranchId;
    }
    // Company level view - return undefined to show all branches
    return undefined;
  }

  // Branch managers see their own branch by default
  if (userRole === UserRole.BRANCH_MANAGER) {
    return userBranchId;
  }

  // Default: return user's branch
  return userBranchId;
};

// Hook to initialize view level based on user role
export const useInitializeViewLevel = (userRole?: UserRole, userBranchId?: string | null) => {
  const { viewLevel, selectedBranchId, setViewLevel } = useViewLevelStore();

  useEffect(() => {
    if (!userRole) return;

    // Cashiers and branch-specific roles are locked to branch view
    if (
      userRole === UserRole.CASHIER ||
      userRole === UserRole.STOCK_CLERK ||
      (userRole === UserRole.BRANCH_MANAGER && userBranchId)
    ) {
      setViewLevel('branch', userBranchId || null);
      return;
    }

    // Company admins and super admins default to company view
    if (userRole === UserRole.COMPANY_ADMIN || userRole === UserRole.SUPER_ADMIN) {
      // Only set if not already initialized (preserve user's choice)
      if (viewLevel === 'company' && !selectedBranchId) {
        return; // Already set correctly
      }
      // Initialize to company view if not set
      if (!viewLevel || (viewLevel === 'branch' && !selectedBranchId)) {
        setViewLevel('company');
      }
    }
  }, [userRole, userBranchId, viewLevel, selectedBranchId, setViewLevel]);
};

// Hook to auto-select branch when there's only one branch or user has only one branch
export const useAutoSelectBranch = (branches: any[], userBranchId?: string | null, userRole?: UserRole) => {
  const { viewLevel, selectedBranchId, setViewLevel } = useViewLevelStore();

  useEffect(() => {
    // Don't auto-select if user is locked to a branch (already handled in useInitializeViewLevel)
    if (
      userRole === UserRole.CASHIER ||
      userRole === UserRole.STOCK_CLERK ||
      (userRole === UserRole.BRANCH_MANAGER && userBranchId)
    ) {
      return;
    }

    // Only auto-select for company admins and super admins
    if (userRole !== UserRole.COMPANY_ADMIN && userRole !== UserRole.SUPER_ADMIN) {
      return;
    }

    // If user has explicitly chosen Company View, don't override it
    if (viewLevel === 'company' && !selectedBranchId) {
      return;
    }

    // If branch is already selected, don't change it (preserve user's choice)
    if (selectedBranchId) return;

    // If company has only one branch, auto-select it and switch to branch view
    if (branches.length === 1) {
      setViewLevel('branch', branches[0].id);
      return;
    }

    // Only auto-select user's branch if view level is not explicitly set to company
    // This prevents overriding user's explicit choice to view all branches
    if (userBranchId && branches.length > 0 && viewLevel !== 'company') {
      const userBranch = branches.find(b => b.id === userBranchId);
      if (userBranch) {
        // If user's branch is the only one they can access, auto-select it
        // This handles the case where a user might be assigned to only one branch
        // even if the company has multiple branches
        setViewLevel('branch', userBranchId);
      }
    }
  }, [branches, userBranchId, userRole, viewLevel, selectedBranchId, setViewLevel]);
};

