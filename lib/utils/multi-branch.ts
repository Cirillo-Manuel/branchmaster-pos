/**
 * Multi-Branch Utility Functions
 * Handles logic for enabling/disabling multi-branch features
 */

import { getCompanyBranches } from '@/lib/services/branches';
import { getCompany } from '@/lib/services/companies';
import { updateCompany } from '@/lib/services/companies';

/**
 * Check if multi-branch features should be enabled
 * Multi-branch is enabled when a company has 2 or more active branches
 */
export const isMultiBranchEnabled = async (companyId: string): Promise<boolean> => {
  try {
    const branches = await getCompanyBranches(companyId);
    return branches.length >= 2;
  } catch (error) {
    console.error('Error checking multi-branch status:', error);
    return false;
  }
};

/**
 * Update company subscription to enable/disable multi-branch features
 * This is called automatically when branches are created/deleted
 */
export const updateMultiBranchStatus = async (companyId: string): Promise<void> => {
  try {
    const branches = await getCompanyBranches(companyId);
    const company = await getCompany(companyId);
    
    if (!company) {
      throw new Error('Company not found');
    }

    const hasMultipleBranches = branches.length >= 2;
    const currentMultiLocation = company.subscription.features.multiLocation;

    // Only update if status changed
    if (hasMultipleBranches !== currentMultiLocation) {
      await updateCompany(companyId, {
        subscription: {
          ...company.subscription,
          features: {
            ...company.subscription.features,
            multiLocation: hasMultipleBranches,
            maxBranches: hasMultipleBranches ? Math.max(company.subscription.features.maxBranches, branches.length) : 1,
          },
        },
      });
    }
  } catch (error) {
    console.error('Error updating multi-branch status:', error);
    // Don't throw - this is a background update
  }
};

/**
 * Get branch count for a company
 */
export const getBranchCount = async (companyId: string): Promise<number> => {
  try {
    const branches = await getCompanyBranches(companyId);
    return branches.length;
  } catch (error) {
    console.error('Error getting branch count:', error);
    return 0;
  }
};

