'use client';

import { useTheme } from '@/lib/themes/theme-context';
import { ThemeName, getPOSThemes, getDashboardThemes, themes } from '@/lib/themes/theme-config';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Palette, X } from 'lucide-react';
import Button from '@/components/ui/button';

/**
 * Theme Selector Component
 * Allows users to switch between available themes
 */
export function ThemeSelector() {
  const pathname = usePathname();
  const { currentTheme, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);

  // Determine which themes to show based on current route
  const isPOSRoute = pathname.startsWith('/dashboard/pos');
  const isDashboardRoute = pathname.startsWith('/dashboard');
  
  const availableThemes = isPOSRoute 
    ? getPOSThemes()
    : isDashboardRoute
    ? getDashboardThemes()
    : Object.values(themes);

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2"
      >
        <Palette className="w-4 h-4" />
        <span className="hidden sm:inline">Theme</span>
      </Button>

      {isOpen && (
        <>
          {/* Overlay */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          
          {/* Dropdown */}
          <div className="absolute right-0 mt-2 w-64 bg-white border border-gray-200 rounded-lg shadow-lg z-50 p-2">
            <div className="flex items-center justify-between mb-2 px-2 py-1">
              <h3 className="text-sm font-semibold text-gray-900">
                Select Theme
              </h3>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <div className="space-y-1 max-h-96 overflow-y-auto">
              {availableThemes.map((theme) => {
                const isActive = currentTheme.name === theme.name;
                return (
                  <button
                    key={theme.name}
                    onClick={() => {
                      setTheme(theme.name);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>{theme.displayName}</span>
                      {isActive && (
                        <span className="text-xs">✓</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

