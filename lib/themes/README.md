# Theme System Documentation

The BranchMaster POS theme system provides multiple themes for different parts of the application, with automatic theme switching based on routes.

## Available Themes

### POS Themes
- **POS Modern** (`pos-modern`) - Bright and colorful theme optimized for POS interface
- **POS Dark** (`pos-dark`) - Modern dark theme for POS with high contrast
- **POS Classic** (`pos-classic`) - Traditional retail POS look

### Dashboard Themes
- **Dashboard Light** (`dashboard-light`) - Clean and spacious theme for dashboard pages
- **Dashboard Dark** (`dashboard-dark`) - Dark mode for dashboard
- **Default** (`default`) - Clean and professional default theme

### Additional Themes
- **Minimal** (`minimal`) - Minimalist and clean design
- **High Contrast** (`high-contrast`) - Accessibility-focused high contrast theme

## Usage

### Automatic Theme Application

Themes are automatically applied based on the current route:
- Routes starting with `/dashboard/pos` → POS Modern theme (default)
- Routes starting with `/dashboard` → Dashboard Light theme (default)
- Other routes → Default theme

### Manual Theme Selection

Users can switch themes using the Theme Selector component in the header (visible on desktop screens).

### Using Themes in Components

#### Using Theme Context

```tsx
'use client';

import { useTheme } from '@/lib/themes';

export function MyComponent() {
  const { currentTheme, setTheme } = useTheme();
  
  return (
    <div style={{ 
      backgroundColor: currentTheme.colors.background,
      color: currentTheme.colors.foreground 
    }}>
      Current theme: {currentTheme.displayName}
      <button onClick={() => setTheme('pos-dark')}>
        Switch to POS Dark
      </button>
    </div>
  );
}
```

#### Using Theme CSS Variables

The theme system automatically applies CSS variables that you can use:

```css
.my-component {
  background-color: var(--theme-background);
  color: var(--theme-foreground);
  border: 1px solid var(--theme-border);
}

.primary-button {
  background-color: var(--theme-primary);
  color: var(--theme-primaryForeground);
}
```

#### Using Theme Utility Classes

```tsx
import { themeClasses } from '@/lib/themes';

<div className={themeClasses.card}>
  <p className={themeClasses.foreground}>Text content</p>
  <button className={themeClasses.primary}>Primary Button</button>
</div>
```

## Theme Structure

Each theme includes:

### Colors
- Background colors: `background`, `surface`, `card`
- Text colors: `foreground`, `muted`, `mutedForeground`
- Brand colors: `primary`, `secondary`, `accent`
- Status colors: `success`, `warning`, `error`, `info`
- UI colors: `border`, `input`, `ring`

### Spacing
- `xs`, `sm`, `md`, `lg`, `xl` spacing values

### Border Radius
- `sm`, `md`, `lg`, `xl` border radius values

## Adding New Themes

To add a new theme:

1. Create a new theme object in `theme-config.ts`:

```typescript
export const myNewTheme: Theme = {
  name: 'my-new-theme',
  displayName: 'My New Theme',
  colors: {
    // ... theme colors
  },
  borderRadius: {
    // ... border radius values
  },
  spacing: {
    // ... spacing values
  },
};

// Add to themes object
export const themes: Record<ThemeName, Theme> = {
  // ... existing themes
  'my-new-theme': myNewTheme,
};
```

2. Update the `ThemeName` type to include your new theme.

3. The theme will automatically be available in the Theme Selector.

## Theme Persistence

Theme preferences are saved to localStorage and persist across sessions. However, route-specific themes (like POS themes) take precedence when navigating to those routes.

## Implementation Details

- Themes are applied via CSS variables on the `:root` element
- Theme switching is handled by the `ThemeProvider` component
- The provider listens to route changes and applies appropriate themes
- Theme state is managed via React Context API

