/**
 * Theme-aware CSS class utilities
 * These classes use CSS variables defined by the theme system
 */

export const themeClasses = {
  // Background classes
  background: 'bg-[var(--theme-background)]',
  surface: 'bg-[var(--theme-surface)]',
  card: 'bg-[var(--theme-card)]',
  
  // Text classes
  foreground: 'text-[var(--theme-foreground)]',
  muted: 'text-[var(--theme-mutedForeground)]',
  
  // Border classes
  border: 'border-[var(--theme-border)]',
  borderInput: 'border-[var(--theme-input)]',
  
  // Primary classes
  primary: 'bg-[var(--theme-primary)] text-[var(--theme-primaryForeground)]',
  primaryText: 'text-[var(--theme-primary)]',
  primaryBorder: 'border-[var(--theme-primary)]',
  
  // Secondary classes
  secondary: 'bg-[var(--theme-secondary)] text-[var(--theme-secondaryForeground)]',
  secondaryText: 'text-[var(--theme-secondary)]',
  
  // Accent classes
  accent: 'bg-[var(--theme-accent)] text-[var(--theme-accentForeground)]',
  accentText: 'text-[var(--theme-accent)]',
  
  // Status classes
  success: 'bg-[var(--theme-success)] text-[var(--theme-successForeground)]',
  successText: 'text-[var(--theme-success)]',
  warning: 'bg-[var(--theme-warning)] text-[var(--theme-warningForeground)]',
  warningText: 'text-[var(--theme-warning)]',
  error: 'bg-[var(--theme-error)] text-[var(--theme-errorForeground)]',
  errorText: 'text-[var(--theme-error)]',
  info: 'bg-[var(--theme-info)] text-[var(--theme-infoForeground)]',
  infoText: 'text-[var(--theme-info)]',
  
  // POS specific classes
  posPrimary: 'bg-[var(--theme-posPrimary,var(--theme-primary))]',
  posSecondary: 'bg-[var(--theme-posSecondary,var(--theme-secondary))]',
  posAccent: 'bg-[var(--theme-posAccent,var(--theme-accent))]',
};

/**
 * Get theme-aware classes for common components
 */
export function getThemeClasses(themeName?: string) {
  return {
    // Card component
    card: 'bg-[var(--theme-card)] border-[var(--theme-border)] text-[var(--theme-foreground)]',
    
    // Button variants
    button: {
      primary: 'bg-[var(--theme-primary)] text-[var(--theme-primaryForeground)] hover:opacity-90',
      secondary: 'bg-[var(--theme-secondary)] text-[var(--theme-secondaryForeground)] hover:opacity-90',
      outline: 'border-[var(--theme-border)] text-[var(--theme-foreground)] hover:bg-[var(--theme-accent)]',
      ghost: 'text-[var(--theme-foreground)] hover:bg-[var(--theme-accent)]',
    },
    
    // Input component
    input: 'bg-[var(--theme-card)] border-[var(--theme-input)] text-[var(--theme-foreground)] focus:border-[var(--theme-ring)] focus:ring-[var(--theme-ring)]',
    
    // Badge/Status component
    badge: {
      success: 'bg-[var(--theme-success)] text-[var(--theme-successForeground)]',
      warning: 'bg-[var(--theme-warning)] text-[var(--theme-warningForeground)]',
      error: 'bg-[var(--theme-error)] text-[var(--theme-errorForeground)]',
      info: 'bg-[var(--theme-info)] text-[var(--theme-infoForeground)]',
    },
  };
}

