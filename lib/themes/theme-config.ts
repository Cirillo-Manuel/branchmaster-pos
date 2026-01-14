/**
 * Theme configuration system for the BranchMaster POS application
 * Provides multiple theme options for different page types
 */

export type ThemeName = 
  | 'default' 
  | 'pos-dark' 
  | 'pos-modern' 
  | 'pos-classic'
  | 'dashboard-light'
  | 'dashboard-dark'
  | 'minimal'
  | 'high-contrast';

export interface ThemeColors {
  // Background colors
  background: string;
  surface: string;
  card: string;
  
  // Text colors
  foreground: string;
  muted: string;
  mutedForeground: string;
  
  // Brand colors
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  
  // Accent colors
  accent: string;
  accentForeground: string;
  
  // Status colors
  success: string;
  successForeground: string;
  warning: string;
  warningForeground: string;
  error: string;
  errorForeground: string;
  info: string;
  infoForeground: string;
  
  // Border and divider
  border: string;
  input: string;
  ring: string;
  
  // Special POS colors
  posPrimary?: string;
  posSecondary?: string;
  posAccent?: string;
}

export interface Theme {
  name: ThemeName;
  displayName: string;
  colors: ThemeColors;
  borderRadius: {
    sm: string;
    md: string;
    lg: string;
    xl: string;
  };
  spacing: {
    xs: string;
    sm: string;
    md: string;
    lg: string;
    xl: string;
  };
}

/**
 * Default Theme - Safaricom-Inspired Green Theme
 * Primary: Safaricom Green (#00a651)
 * Secondary: Blue accents for CTAs, links, active states
 */
export const defaultTheme: Theme = {
  name: 'default',
  displayName: 'Safaricom Theme',
  colors: {
    background: '#ffffff',
    surface: '#f9fafb',
    card: '#ffffff',
    foreground: '#171717',
    muted: '#f3f4f6',
    mutedForeground: '#6b7280',
    // Primary: Safaricom Green
    primary: '#00a651',
    primaryForeground: '#ffffff',
    // Secondary: Blue for CTAs, links, active states
    secondary: '#2563eb',
    secondaryForeground: '#ffffff',
    accent: '#f3f4f6',
    accentForeground: '#171717',
    // Status colors
    success: '#10b981',
    successForeground: '#ffffff',
    warning: '#f59e0b',
    warningForeground: '#ffffff',
    error: '#ef4444',
    errorForeground: '#ffffff',
    info: '#2563eb',
    infoForeground: '#ffffff',
    border: '#e5e7eb',
    input: '#e5e7eb',
    ring: '#00a651',
  },
  borderRadius: {
    sm: '0.375rem',
    md: '0.5rem',
    lg: '0.75rem',
    xl: '1rem',
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
};

/**
 * POS Dark Theme - Modern dark theme for POS interface
 */
export const posDarkTheme: Theme = {
  name: 'pos-dark',
  displayName: 'POS Dark',
  colors: {
    background: '#0f172a',
    surface: '#1e293b',
    card: '#334155',
    foreground: '#f1f5f9',
    muted: '#475569',
    mutedForeground: '#94a3b8',
    primary: '#3b82f6',
    primaryForeground: '#ffffff',
    secondary: '#8b5cf6',
    secondaryForeground: '#ffffff',
    accent: '#06b6d4',
    accentForeground: '#ffffff',
    success: '#10b981',
    successForeground: '#ffffff',
    warning: '#f59e0b',
    warningForeground: '#ffffff',
    error: '#ef4444',
    errorForeground: '#ffffff',
    info: '#3b82f6',
    infoForeground: '#ffffff',
    border: '#475569',
    input: '#475569',
    ring: '#3b82f6',
    posPrimary: '#3b82f6',
    posSecondary: '#8b5cf6',
    posAccent: '#06b6d4',
  },
  borderRadius: {
    sm: '0.375rem',
    md: '0.5rem',
    lg: '0.75rem',
    xl: '1rem',
  },
  spacing: {
    xs: '0.5rem',
    sm: '0.75rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
};

/**
 * POS Modern Theme - Bright and colorful for POS
 */
export const posModernTheme: Theme = {
  name: 'pos-modern',
  displayName: 'POS Modern',
  colors: {
    background: '#ffffff',
    surface: '#f8fafc',
    card: '#ffffff',
    foreground: '#0f172a',
    muted: '#e2e8f0',
    mutedForeground: '#64748b',
    primary: '#6366f1',
    primaryForeground: '#ffffff',
    secondary: '#8b5cf6',
    secondaryForeground: '#ffffff',
    accent: '#ec4899',
    accentForeground: '#ffffff',
    success: '#10b981',
    successForeground: '#ffffff',
    warning: '#f59e0b',
    warningForeground: '#ffffff',
    error: '#ef4444',
    errorForeground: '#ffffff',
    info: '#06b6d4',
    infoForeground: '#ffffff',
    border: '#e2e8f0',
    input: '#e2e8f0',
    ring: '#6366f1',
    posPrimary: '#6366f1',
    posSecondary: '#8b5cf6',
    posAccent: '#ec4899',
  },
  borderRadius: {
    sm: '0.5rem',
    md: '0.75rem',
    lg: '1rem',
    xl: '1.5rem',
  },
  spacing: {
    xs: '0.5rem',
    sm: '0.75rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
};

/**
 * POS Classic Theme - Traditional retail POS look
 */
export const posClassicTheme: Theme = {
  name: 'pos-classic',
  displayName: 'POS Classic',
  colors: {
    background: '#f5f5f5',
    surface: '#ffffff',
    card: '#ffffff',
    foreground: '#1a1a1a',
    muted: '#f0f0f0',
    mutedForeground: '#666666',
    primary: '#2563eb',
    primaryForeground: '#ffffff',
    secondary: '#64748b',
    secondaryForeground: '#ffffff',
    accent: '#0ea5e9',
    accentForeground: '#ffffff',
    success: '#16a34a',
    successForeground: '#ffffff',
    warning: '#dc2626',
    warningForeground: '#ffffff',
    error: '#dc2626',
    errorForeground: '#ffffff',
    info: '#0284c7',
    infoForeground: '#ffffff',
    border: '#d4d4d4',
    input: '#d4d4d4',
    ring: '#2563eb',
    posPrimary: '#2563eb',
    posSecondary: '#64748b',
    posAccent: '#0ea5e9',
  },
  borderRadius: {
    sm: '0.125rem',
    md: '0.25rem',
    lg: '0.375rem',
    xl: '0.5rem',
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '0.75rem',
    lg: '1rem',
    xl: '1.5rem',
  },
};

/**
 * Dashboard Light Theme - Clean and spacious for dashboard
 */
export const dashboardLightTheme: Theme = {
  name: 'dashboard-light',
  displayName: 'Dashboard Light',
  colors: {
    background: '#fafafa',
    surface: '#ffffff',
    card: '#ffffff',
    foreground: '#1f2937',
    muted: '#f3f4f6',
    mutedForeground: '#6b7280',
    primary: '#2563eb',
    primaryForeground: '#ffffff',
    secondary: '#64748b',
    secondaryForeground: '#ffffff',
    accent: '#f3f4f6',
    accentForeground: '#1f2937',
    success: '#059669',
    successForeground: '#ffffff',
    warning: '#d97706',
    warningForeground: '#ffffff',
    error: '#dc2626',
    errorForeground: '#ffffff',
    info: '#0284c7',
    infoForeground: '#ffffff',
    border: '#e5e7eb',
    input: '#e5e7eb',
    ring: '#2563eb',
  },
  borderRadius: {
    sm: '0.375rem',
    md: '0.5rem',
    lg: '0.75rem',
    xl: '1rem',
  },
  spacing: {
    xs: '0.5rem',
    sm: '0.75rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
};

/**
 * Dashboard Dark Theme - Dark mode for dashboard
 */
export const dashboardDarkTheme: Theme = {
  name: 'dashboard-dark',
  displayName: 'Dashboard Dark',
  colors: {
    background: '#111827',
    surface: '#1f2937',
    card: '#374151',
    foreground: '#f9fafb',
    muted: '#4b5563',
    mutedForeground: '#9ca3af',
    primary: '#3b82f6',
    primaryForeground: '#ffffff',
    secondary: '#6366f1',
    secondaryForeground: '#ffffff',
    accent: '#4b5563',
    accentForeground: '#f9fafb',
    success: '#10b981',
    successForeground: '#ffffff',
    warning: '#f59e0b',
    warningForeground: '#ffffff',
    error: '#ef4444',
    errorForeground: '#ffffff',
    info: '#06b6d4',
    infoForeground: '#ffffff',
    border: '#374151',
    input: '#4b5563',
    ring: '#3b82f6',
  },
  borderRadius: {
    sm: '0.375rem',
    md: '0.5rem',
    lg: '0.75rem',
    xl: '1rem',
  },
  spacing: {
    xs: '0.5rem',
    sm: '0.75rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
};

/**
 * Minimal Theme - Minimalist and clean
 */
export const minimalTheme: Theme = {
  name: 'minimal',
  displayName: 'Minimal',
  colors: {
    background: '#ffffff',
    surface: '#ffffff',
    card: '#ffffff',
    foreground: '#000000',
    muted: '#f5f5f5',
    mutedForeground: '#737373',
    primary: '#000000',
    primaryForeground: '#ffffff',
    secondary: '#f5f5f5',
    secondaryForeground: '#000000',
    accent: '#f5f5f5',
    accentForeground: '#000000',
    success: '#000000',
    successForeground: '#ffffff',
    warning: '#737373',
    warningForeground: '#ffffff',
    error: '#000000',
    errorForeground: '#ffffff',
    info: '#000000',
    infoForeground: '#ffffff',
    border: '#e5e5e5',
    input: '#e5e5e5',
    ring: '#000000',
  },
  borderRadius: {
    sm: '0',
    md: '0',
    lg: '0',
    xl: '0',
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
};

/**
 * High Contrast Theme - Accessibility focused
 */
export const highContrastTheme: Theme = {
  name: 'high-contrast',
  displayName: 'High Contrast',
  colors: {
    background: '#ffffff',
    surface: '#ffffff',
    card: '#ffffff',
    foreground: '#000000',
    muted: '#e5e5e5',
    mutedForeground: '#000000',
    primary: '#0000ff',
    primaryForeground: '#ffffff',
    secondary: '#000000',
    secondaryForeground: '#ffffff',
    accent: '#ffff00',
    accentForeground: '#000000',
    success: '#008000',
    successForeground: '#ffffff',
    warning: '#ff8c00',
    warningForeground: '#000000',
    error: '#ff0000',
    errorForeground: '#ffffff',
    info: '#0000ff',
    infoForeground: '#ffffff',
    border: '#000000',
    input: '#000000',
    ring: '#0000ff',
  },
  borderRadius: {
    sm: '0.25rem',
    md: '0.375rem',
    lg: '0.5rem',
    xl: '0.75rem',
  },
  spacing: {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
  },
};

/**
 * All available themes
 */
export const themes: Record<ThemeName, Theme> = {
  'default': defaultTheme,
  'pos-dark': posDarkTheme,
  'pos-modern': posModernTheme,
  'pos-classic': posClassicTheme,
  'dashboard-light': dashboardLightTheme,
  'dashboard-dark': dashboardDarkTheme,
  'minimal': minimalTheme,
  'high-contrast': highContrastTheme,
};

/**
 * Get theme by name
 */
export function getTheme(name: ThemeName): Theme {
  return themes[name] || defaultTheme;
}

/**
 * Get POS themes
 */
export function getPOSThemes(): Theme[] {
  return [
    posDarkTheme,
    posModernTheme,
    posClassicTheme,
  ];
}

/**
 * Get Dashboard themes
 */
export function getDashboardThemes(): Theme[] {
  return [
    dashboardLightTheme,
    dashboardDarkTheme,
    defaultTheme,
    minimalTheme,
  ];
}

/**
 * Apply theme CSS variables to document
 */
export function applyTheme(theme: Theme) {
  if (typeof document === 'undefined') return;
  
  const root = document.documentElement;
  const { colors, borderRadius, spacing } = theme;
  
  // Apply color variables
  Object.entries(colors).forEach(([key, value]) => {
    root.style.setProperty(`--theme-${key}`, value);
  });
  
  // Apply border radius variables
  Object.entries(borderRadius).forEach(([key, value]) => {
    root.style.setProperty(`--theme-radius-${key}`, value);
  });
  
  // Apply spacing variables
  Object.entries(spacing).forEach(([key, value]) => {
    root.style.setProperty(`--theme-spacing-${key}`, value);
  });
  
  // Apply theme name as data attribute
  root.setAttribute('data-theme', theme.name);
}

