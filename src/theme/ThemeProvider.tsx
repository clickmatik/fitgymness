import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useSettingsStore } from '@/features/settings/settingsStore';
import { colors, motion, radii, shadows, spacing, typography, type ColorScheme, type ThemeColors } from './tokens';

export interface Theme {
  scheme: ColorScheme;
  colors: ThemeColors;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
  motion: typeof motion;
  shadows: (typeof shadows)['dark'];
}

const ThemeContext = createContext<Theme | null>(null);

/** `scheme` forces one palette for a subtree (e.g. share images always use the dark brand look). */
export function ThemeProvider({ children, scheme: forced }: { children: ReactNode; scheme?: ColorScheme }) {
  const system = useColorScheme();
  const preference = useSettingsStore((s) => s.themePreference);
  const scheme: ColorScheme =
    forced ?? (preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference);

  const value = useMemo<Theme>(
    () => ({ scheme, colors: colors[scheme], spacing, radii, typography, motion, shadows: shadows[scheme] }),
    [scheme],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}
