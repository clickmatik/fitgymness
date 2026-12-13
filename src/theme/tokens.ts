/**
 * Fitgymness design tokens. Single source of truth for color, spacing,
 * radii, typography and motion. Screens must never hard-code these values.
 * Brand colors are PROVISIONAL (see FITGYMNESS_MASTER.md §4).
 */
export const palette = {
  ink900: '#101410',
  ink800: '#202620',
  ink700: '#2A312A',
  ink600: '#353D35',
  sage400: '#929D8D',
  sage600: '#5B6557',
  bone50: '#F5F7F3',
  bone100: '#E9EDE6',
  white: '#FFFFFF',
  lime400: '#C6FA68',
  lime700: '#4E7A00',
  danger: '#FF6B5E',
  dangerDark: '#C2362A',
  warning: '#FFC857',
  info: '#7CC4FF',
} as const;

export type ColorScheme = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textOnAccent: string;
  /** Accent used for fills (buttons, rings, bars). */
  accent: string;
  /** Accent used for text/icons on the background (contrast-safe). */
  accentText: string;
  accentMuted: string;
  danger: string;
  warning: string;
  info: string;
  tabBar: string;
}

export const colors: Record<ColorScheme, ThemeColors> = {
  dark: {
    background: palette.ink900,
    surface: palette.ink800,
    surfaceElevated: palette.ink700,
    border: palette.ink600,
    textPrimary: palette.bone50,
    textSecondary: palette.sage400,
    textOnAccent: palette.ink900,
    accent: palette.lime400,
    accentText: palette.lime400,
    accentMuted: 'rgba(198, 250, 104, 0.14)',
    danger: palette.danger,
    warning: palette.warning,
    info: palette.info,
    tabBar: palette.ink900,
  },
  light: {
    background: palette.bone50,
    surface: palette.white,
    surfaceElevated: palette.bone100,
    border: '#D9DFD4',
    textPrimary: palette.ink900,
    textSecondary: palette.sage600,
    textOnAccent: palette.ink900,
    accent: palette.lime400,
    accentText: palette.lime700,
    accentMuted: 'rgba(78, 122, 0, 0.10)',
    danger: palette.dangerDark,
    warning: '#9A6B00',
    info: '#1F6FB2',
    tabBar: palette.white,
  },
};

/** 4-pt spacing scale. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const radii = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 34, lineHeight: 38, fontWeight: '900', letterSpacing: -0.5 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.3 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.1 },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400', letterSpacing: 0 },
  bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: '600', letterSpacing: 0 },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500', letterSpacing: 0.1 },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: '800', letterSpacing: 1.4 },
  metric: { fontSize: 28, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 },
} as const;

export type TypographyVariant = keyof typeof typography;

export const motion = {
  fast: 150,
  normal: 220,
  slow: 320,
} as const;

/** Minimum accessible touch target (pt). */
export const touchTarget = 44;
