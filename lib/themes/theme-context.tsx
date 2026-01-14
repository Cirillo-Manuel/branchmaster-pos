'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { Theme, ThemeName, getTheme } from './theme-config';
import { applyTheme } from './theme-config';

interface ThemeContextType {
  currentTheme: Theme;
  themeName: ThemeName;
  setTheme: (themeName: ThemeName) => void;
  applyThemeForRoute: (route: string) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

/**
 * Theme Provider - Manages theme state and applies themes based on routes
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [themeName, setThemeName] = useState<ThemeName>('default');
  const [currentTheme, setCurrentTheme] = useState<Theme>(getTheme('default'));

  // Determine theme based on route
  const applyThemeForRoute = useCallback((route: string) => {
    // Check if user has a saved preference for this route type
    let newThemeName: ThemeName = 'default';
    
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme-preference') as ThemeName;
      
      // POS routes use POS themes
      if (route.startsWith('/dashboard/pos')) {
        if (saved && ['pos-modern', 'pos-dark', 'pos-classic'].includes(saved)) {
          newThemeName = saved;
        } else {
          newThemeName = 'pos-modern'; // Default POS theme
        }
      } 
      // Dashboard routes use dashboard themes
      else if (route.startsWith('/dashboard')) {
        if (saved && ['dashboard-light', 'dashboard-dark', 'default', 'minimal'].includes(saved)) {
          newThemeName = saved;
        } else {
          newThemeName = 'dashboard-light'; // Default dashboard theme
        }
      }
      // Other routes use default or saved
      else {
        newThemeName = (saved && getTheme(saved)) ? saved : 'default';
      }
    } else {
      // Server-side default
      if (route.startsWith('/dashboard/pos')) {
        newThemeName = 'pos-modern';
      } else if (route.startsWith('/dashboard')) {
        newThemeName = 'dashboard-light';
      } else {
        newThemeName = 'default';
      }
    }
    
    setThemeName(newThemeName);
    const theme = getTheme(newThemeName);
    setCurrentTheme(theme);
    applyTheme(theme);
  }, []);

  // Apply theme when route changes
  useEffect(() => {
    applyThemeForRoute(pathname);
  }, [pathname, applyThemeForRoute]);

  // Apply theme on mount
  useEffect(() => {
    applyTheme(currentTheme);
  }, [currentTheme]);

  const setTheme = useCallback((name: ThemeName) => {
    setThemeName(name);
    const theme = getTheme(name);
    setCurrentTheme(theme);
    applyTheme(theme);
    
    // Store preference in localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('theme-preference', name);
    }
  }, []);

  // Load saved theme preference on mount - but allow override for route-specific themes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme-preference') as ThemeName;
      if (saved && getTheme(saved)) {
        // Check if saved theme is appropriate for current route
        const isPOSRoute = pathname.startsWith('/dashboard/pos');
        const isDashboardRoute = pathname.startsWith('/dashboard');
        
        // If on POS route, only use saved if it's a POS theme
        if (isPOSRoute) {
          const posThemes = ['pos-modern', 'pos-dark', 'pos-classic'];
          if (posThemes.includes(saved)) {
            setTheme(saved);
          }
        }
        // If on dashboard route, only use saved if it's a dashboard theme
        else if (isDashboardRoute) {
          const dashboardThemes = ['dashboard-light', 'dashboard-dark', 'default', 'minimal'];
          if (dashboardThemes.includes(saved)) {
            setTheme(saved);
          }
        }
        // For other routes, use saved theme
        else {
          setTheme(saved);
        }
      }
    }
  }, [pathname, setTheme]);

  return (
    <ThemeContext.Provider value={{ currentTheme, themeName, setTheme, applyThemeForRoute }}>
      {children}
    </ThemeContext.Provider>
  );
}

/**
 * Hook to use theme context
 */
export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

