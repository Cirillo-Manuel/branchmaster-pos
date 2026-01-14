import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Hook for keyboard navigation in search results
 * Handles Up/Down arrow keys and Enter to select
 */
export function useKeyboardNavigation<T>(
  items: T[],
  onSelect: (item: T) => void,
  isActive: boolean = true
) {
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const selectedIndexRef = useRef(-1);

  // Update ref when selectedIndex changes
  useEffect(() => {
    selectedIndexRef.current = selectedIndex;
  }, [selectedIndex]);

  // Reset selection when items change - always select first item when results appear
  useEffect(() => {
    if (items.length > 0) {
      setSelectedIndex(0);
    } else {
      setSelectedIndex(-1);
    }
  }, [items.length]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isActive || items.length === 0) return;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => (prev < items.length - 1 ? prev + 1 : 0));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : items.length - 1));
          break;
        case 'Enter':
          e.preventDefault();
          // If there are items, select the currently highlighted one (or first if none highlighted)
          if (items.length > 0) {
            const indexToSelect = selectedIndexRef.current >= 0 ? selectedIndexRef.current : 0;
            if (indexToSelect < items.length) {
              onSelect(items[indexToSelect]);
            }
          }
          break;
        case 'Escape':
          e.preventDefault();
          setSelectedIndex(-1);
          break;
      }
    },
    [items, onSelect, isActive]
  );

  useEffect(() => {
    if (isActive && items.length > 0) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [handleKeyDown, isActive, items.length]);

  return {
    selectedIndex,
    setSelectedIndex,
  };
}

