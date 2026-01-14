/**
 * Setup Status Service
 * Tracks company setup completion status
 */

import { getCompany } from './companies';
import { getCompanyBranches } from './branches';
import { getCompanyUsers } from './users';
import { getAccounts } from './accounts';
import { Company } from '@/types';

export interface SetupStatus {
  companyCreated: boolean;
  usersInvited: boolean;
  branchesCreated: boolean;
  accountsCreated: boolean;
  completedSteps: number;
  totalSteps: number;
  isComplete: boolean;
}

export interface SetupStep {
  id: string;
  name: string;
  description: string;
  completed: boolean;
  required: boolean;
  link: string;
}

/**
 * Get setup status for a company
 */
export const getSetupStatus = async (companyId: string): Promise<SetupStatus> => {
  try {
    const company = await getCompany(companyId);
    if (!company) {
      return {
        companyCreated: false,
        usersInvited: false,
        branchesCreated: false,
        accountsCreated: false,
        completedSteps: 0,
        totalSteps: 4,
        isComplete: false,
      };
    }

    // Check company creation (always true if company exists)
    const companyCreated = true;

    // Check if users are invited (at least 2 users - admin + 1)
    const users = await getCompanyUsers(companyId);
    const usersInvited = users.length >= 2;

    // Check if branches are created (at least 1 branch - default)
    const branches = await getCompanyBranches(companyId);
    const branchesCreated = branches.length >= 1;

    // Check if accounts are created (at least 1 account)
    const accounts = await getAccounts(companyId, undefined, false);
    const accountsCreated = accounts.length >= 1;

    const completedSteps = [
      companyCreated,
      usersInvited,
      branchesCreated,
      accountsCreated,
    ].filter(Boolean).length;

    return {
      companyCreated,
      usersInvited,
      branchesCreated,
      accountsCreated,
      completedSteps,
      totalSteps: 4,
      isComplete: completedSteps === 4,
    };
  } catch (error) {
    console.error('Error getting setup status:', error);
    return {
      companyCreated: false,
      usersInvited: false,
      branchesCreated: false,
      accountsCreated: false,
      completedSteps: 0,
      totalSteps: 4,
      isComplete: false,
    };
  }
};

/**
 * Get setup steps with details
 */
export const getSetupSteps = async (companyId: string): Promise<SetupStep[]> => {
  const status = await getSetupStatus(companyId);

  return [
    {
      id: 'company',
      name: 'Company Created',
      description: 'Your company profile has been created',
      completed: status.companyCreated,
      required: true,
      link: '/dashboard/admin/settings',
    },
    {
      id: 'users',
      name: 'Invite Users',
      description: 'Invite team members to your account',
      completed: status.usersInvited,
      required: false,
      link: '/dashboard/admin/users/invite',
    },
    {
      id: 'branches',
      name: 'Create Branches',
      description: 'Set up your business locations',
      completed: status.branchesCreated,
      required: false,
      link: '/dashboard/admin/branches/new',
    },
    {
      id: 'accounts',
      name: 'Create Accounts',
      description: 'Set up payment accounts for POS',
      completed: status.accountsCreated,
      required: true,
      link: '/dashboard/accounting/account-creations',
    },
  ];
};

