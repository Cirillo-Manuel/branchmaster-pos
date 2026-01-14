'use client';

import React, { useEffect, useMemo } from 'react';
import { useHeader } from '@/components/layout/HeaderContext';
import { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Upload } from 'lucide-react';
import Button from '@/components/ui/button';

interface HeaderAction {
  label: string;
  href?: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'gradient';
  icon?: ReactNode;
}

interface UsePageHeaderOptions {
  title: string;
  actions?: ReactNode | HeaderAction[];
}

/**
 * Custom hook to simplify setting page header title and actions
 * Automatically cleans up on unmount
 */
export function usePageHeader({ title, actions }: UsePageHeaderOptions) {
  const { setTitle, setActions } = useHeader();
  const router = useRouter();

  const actionsNode = useMemo((): ReactNode | null => {
    if (!actions) return null;
    
    // If it's already a ReactNode (not an array), return it
    if (!Array.isArray(actions) && typeof actions === 'object' && '$$typeof' in actions) {
      return actions as ReactNode;
    }
    
    // If it's an array of action objects, convert to buttons
    if (Array.isArray(actions)) {
      const buttons = actions.map((action, index) =>
        React.createElement(
          Button,
          {
            key: index,
            size: 'sm',
            variant: action.variant || 'primary',
            onClick: action.onClick || (action.href ? () => router.push(action.href!) : undefined),
          },
          action.icon,
          action.label
        )
      );
      return buttons as ReactNode;
    }
    
    return null;
  }, [actions, router]);

  useEffect(() => {
    setTitle(title);
    setActions(actionsNode);

    return () => {
      setTitle(null);
      setActions(null);
    };
  }, [title, actionsNode, setTitle, setActions]);
}

/**
 * Helper to create common action buttons
 */
export const createHeaderActions = {
  new: (href: string, label: string = 'New'): HeaderAction => ({
    href,
    label,
    icon: React.createElement(Plus, { className: 'w-4 h-4 mr-2' }),
  }),
  import: (href: string): HeaderAction => ({
    href,
    label: 'Import',
    variant: 'outline',
    icon: React.createElement(Upload, { className: 'w-4 h-4 mr-2' }),
  }),
};

