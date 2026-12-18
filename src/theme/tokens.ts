/**
 * Fitgymness design tokens. Single source of truth for color, spacing,
 * radii, typography, elevation and motion. Screens must never hard-code these values.
 *
 * Visual direction (2026-12-18 redesign): deep layered blacks, one disciplined
 * green accent reserved for actions, progress and live data, white/greys for
 * hierarchy. Display and numbers use a condensed sports face (Barlow Semi
 * Condensed); running text uses Inter for legibility.
 * Brand colors are PROVISIONAL (see FITGYMNESS_MASTER.md §4).
 */
export const palette = {
  // Neutrals (slightly green-tinted so the blacks feel on-brand, not flat grey).
  ink950: '#060706',
  ink900: '#0C0E0C',
  ink850: '#121512',
  ink800: '#181B18',
  ink700: '#202420',
  ink600: '#2A2F2A',
  ink500: '#3A403A',
  sage400: '#949C90',
  sage500: '#6E776A',
  sage600: '#566052',
  bone50: '#F4F6F2',
  bone100: '#EAEEE7',
  bone200: '#DEE3DA',
  white: '#FFFFFF',
  // Brand green.
  green300: '#BDF784',
  green400: '#A3F05B',
  green500: '#8EDB45',
  green700: '#3B7A12',
  green800: '#2C5E0B',
  // Support hues (data only, never decoration).
  sky400: '#6CC8F5',
  sky700: '#1F6FA8',
  amber400: '#F5BE5C',
  amber700: '#8F5F00',
  coral400: '#FF6B5E',
  coral700: '#C2362A',
  violet400: '#A99BFF',
  violet700: '#5A48C9',
} as const;

export type ColorScheme = 'light' | 'dark';

export interface ThemeColors {
  /** Screen background (deepest layer). */
  background: string;
  /** Default card surface. */
  surface: string;
  /** Raised surface: inputs, secondary buttons, tracks, nested blocks. */
  surfaceElevated: string;
  /** Pressed / selected surface. */
  surfaceHighlight: string;
  /** Hairline separators and card outlines. */
  border: string;
  /** Stronger outline (focused inputs, emphasised cards). */
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  /** Lowest-emphasis text: hints, disabled labels, axis ticks. */
  textTertiary: string;
  textOnAccent: string;
  /** Accent used for fills (buttons, rings, bars). */
  accent: string;
  /** Accent fill while pressed. */
  accentPressed: string;
  /** Accent used for text/icons on the background (contrast-safe). */
  accentText: string;
  accentMuted: string;
  /** Accent for data marks (rings, bars, dots): meets 3:1 against the surface in both modes. */
  progress: string;
  /** Soft accent halo for the primary action and live elements. */
  accentGlow: string;
  danger: string;
  dangerMuted: string;
  warning: string;
  warningMuted: string;
  info: string;
  infoMuted: string;
  /** Data series colors (macros, water). Use only inside charts and legends. */
  protein: string;
  carbs: string;
  fat: string;
  water: string;
  tabBar: string;
  /** Modal backdrop / scrim. */
  overlay: string;
  skeleton: string;
}

export const colors: Record<ColorScheme, ThemeColors> = {
  dark: {
    background: palette.ink950,
    surface: palette.ink850,
    surfaceElevated: palette.ink700,
    surfaceHighlight: palette.ink600,
    border: 'rgba(255, 255, 255, 0.07)',
    borderStrong: 'rgba(255, 255, 255, 0.14)',
    textPrimary: palette.bone50,
    textSecondary: palette.sage400,
    textTertiary: palette.sage500,
    textOnAccent: palette.ink950,
    accent: palette.green400,
    accentPressed: palette.green500,
    accentText: palette.green400,
    accentMuted: 'rgba(163, 240, 91, 0.12)',
    progress: palette.green400,
    accentGlow: 'rgba(163, 240, 91, 0.28)',
    danger: palette.coral400,
    dangerMuted: 'rgba(255, 107, 94, 0.14)',
    warning: palette.amber400,
    warningMuted: 'rgba(245, 190, 92, 0.14)',
    info: palette.sky400,
    infoMuted: 'rgba(108, 200, 245, 0.14)',
    protein: palette.green400,
    carbs: palette.sky400,
    fat: palette.amber400,
    water: palette.sky400,
    tabBar: 'rgba(12, 14, 12, 0.96)',
    overlay: 'rgba(0, 0, 0, 0.6)',
    skeleton: palette.ink700,
  },
  light: {
    background: '#F2F4F0',
    surface: palette.white,
    surfaceElevated: palette.bone100,
    surfaceHighlight: palette.bone200,
    border: 'rgba(12, 14, 12, 0.08)',
    borderStrong: 'rgba(12, 14, 12, 0.16)',
    textPrimary: palette.ink900,
    textSecondary: palette.sage600,
    textTertiary: '#7D8679',
    textOnAccent: palette.ink950,
    accent: palette.green400,
    accentPressed: palette.green500,
    accentText: palette.green700,
    accentMuted: 'rgba(59, 122, 18, 0.10)',
    progress: '#4C9A1C',
    accentGlow: 'rgba(110, 190, 50, 0.30)',
    danger: palette.coral700,
    dangerMuted: 'rgba(194, 54, 42, 0.10)',
    warning: palette.amber700,
    warningMuted: 'rgba(143, 95, 0, 0.10)',
    info: palette.sky700,
    infoMuted: 'rgba(31, 111, 168, 0.10)',
    protein: palette.green700,
    carbs: palette.sky700,
    fat: '#B47A08',
    water: palette.sky700,
    tabBar: 'rgba(255, 255, 255, 0.97)',
    overlay: 'rgba(12, 14, 12, 0.45)',
    skeleton: palette.bone100,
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
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

/**
 * Font files loaded at startup (src/app/_layout.tsx). Each weight is its own
 * family name, so components pick the family from the weight (see `fontFor`).
 */
export const fontFamilies = {
  text: {
    '400': 'Inter_400Regular',
    '500': 'Inter_500Medium',
    '600': 'Inter_600SemiBold',
    '700': 'Inter_700Bold',
    '800': 'Inter_800ExtraBold',
  },
  display: {
    '500': 'BarlowSemiCondensed_500Medium',
    '600': 'BarlowSemiCondensed_600SemiBold',
    '700': 'BarlowSemiCondensed_700Bold',
    '800': 'BarlowSemiCondensed_800ExtraBold',
  },
} as const;

export type FontRole = keyof typeof fontFamilies;
type Weight = '400' | '500' | '600' | '700' | '800' | '900';

/** Family name for a role and weight, using the nearest loaded weight. */
export function fontFor(role: FontRole, weight: string | number | undefined): string {
  const map = fontFamilies[role] as Record<string, string>;
  const w = String(weight ?? '400');
  const numeric = w === 'bold' ? 700 : w === 'normal' ? 400 : Number(w) || 400;
  let best = '';
  let bestDistance = Infinity;
  for (const key of Object.keys(map)) {
    const distance = Math.abs(Number(key) - numeric);
    if (distance < bestDistance) {
      best = key;
      bestDistance = distance;
    }
  }
  return map[best] ?? '';
}

function face(role: FontRole, weight: Weight, fontSize: number, lineHeight: number, letterSpacing: number) {
  return { fontFamily: fontFor(role, weight), fontSize, lineHeight, fontWeight: weight, letterSpacing } as const;
}

export const typography = {
  /** Hero numbers (calories left, workout timer). */
  hero: face('display', '800', 56, 58, -1),
  /** Screen titles. */
  display: face('display', '800', 36, 40, -0.5),
  title: face('display', '700', 26, 30, -0.2),
  heading: face('text', '600', 17, 22, -0.2),
  body: face('text', '400', 15, 22, 0),
  bodyStrong: face('text', '600', 15, 22, -0.1),
  caption: face('text', '500', 13, 18, 0),
  overline: face('text', '700', 11, 14, 1.2),
  /** Card-level numbers. */
  metric: face('display', '700', 30, 32, -0.3),
  /** Small numbers inside tiles and legends. */
  metricSmall: face('display', '700', 20, 24, 0),
} as const;

export type TypographyVariant = keyof typeof typography;

/** Which font role a variant uses, so weight overrides keep the same face. */
export const variantRole: Record<TypographyVariant, FontRole> = {
  hero: 'display',
  display: 'display',
  title: 'display',
  heading: 'text',
  body: 'text',
  bodyStrong: 'text',
  caption: 'text',
  overline: 'text',
  metric: 'display',
  metricSmall: 'display',
};

/**
 * Elevation as CSS-style box shadows (supported by React Native's `boxShadow`
 * on iOS, Android and web). Dark mode relies more on borders than shadows.
 */
export const shadows: Record<ColorScheme, { card: string; raised: string; glow: string }> = {
  dark: {
    card: '0px 1px 0px rgba(255, 255, 255, 0.03) inset',
    raised: '0px 12px 32px rgba(0, 0, 0, 0.55)',
    glow: '0px 8px 24px rgba(163, 240, 91, 0.22)',
  },
  light: {
    card: '0px 1px 2px rgba(12, 14, 12, 0.05), 0px 4px 16px rgba(12, 14, 12, 0.04)',
    raised: '0px 12px 32px rgba(12, 14, 12, 0.14)',
    glow: '0px 8px 20px rgba(90, 160, 40, 0.28)',
  },
};

export const motion = {
  fast: 150,
  normal: 220,
  slow: 320,
  /** Progress rings and bars filling up. */
  progress: 700,
  /** Spring for press feedback. */
  pressScale: 0.97,
} as const;

/** Minimum accessible touch target (pt). */
export const touchTarget = 44;
