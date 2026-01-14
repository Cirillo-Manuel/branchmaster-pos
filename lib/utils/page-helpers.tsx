import { ReactNode } from 'react';
import { Plus, Upload } from 'lucide-react';
import Button from '@/components/ui/button';

interface PageAction {
  label: string;
  href?: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'gradient';
  icon?: ReactNode;
}

/**
 * Component to render common page header actions
 * This is a component (not a function) because it may need to use hooks internally
 */
export function PageActionsRenderer({ 
  actions, 
  router 
}: { 
  actions: PageAction[]; 
  router: { push: (href: string) => void } 
}) {
  return (
    <>
      {actions.map((action, index) => (
        <Button
          key={index}
          size="sm"
          variant={action.variant || 'primary'}
          onClick={action.onClick || (action.href ? () => {
            router.push(action.href!);
          } : undefined)}
        >
          {action.icon}
          {action.label}
        </Button>
      ))}
    </>
  );
}

/**
 * Helper to create common page header actions (deprecated - use PageActionsRenderer component instead)
 * Kept for backward compatibility
 */
export function createPageActions(actions: PageAction[]): ReactNode {
  // This function is deprecated - use PageActionsRenderer component instead
  // If you need to use this, you must pass router as a parameter
  throw new Error('createPageActions is deprecated. Use PageActionsRenderer component instead, or pass router as parameter.');
}

/**
 * Common action buttons factory
 */
export const PageActions = {
  create: (href: string, label: string) => ({
    href,
    label,
    icon: <Plus className="w-4 h-4 mr-2" />,
  }),
  import: (href: string) => ({
    href,
    label: 'Import',
    variant: 'outline' as const,
    icon: <Upload className="w-4 h-4 mr-2" />,
  }),
  new: (href: string, label: string = 'New') => ({
    href,
    label,
    icon: <Plus className="w-4 h-4 mr-2" />,
  }),
};


