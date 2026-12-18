import { View, type PressableProps, type ViewProps } from 'react-native';

import { useTheme, type Theme } from '@/theme/ThemeProvider';

import { PressableScale } from './PressableScale';

/**
 * Surface levels:
 * - `default`: standard content card (surface + hairline outline).
 * - `elevated`: raised block that sits on another surface or needs to stand out.
 * - `accent`: the one card per screen that holds the main live action/progress.
 * - `inset`: quiet nested block (no outline) inside a card.
 */
export type CardVariant = 'default' | 'elevated' | 'accent' | 'inset';

function cardStyle(theme: Theme, variant: CardVariant) {
  const { colors, radii, spacing, shadows } = theme;
  const base = { borderRadius: radii.lg, padding: spacing.lg };
  switch (variant) {
    case 'elevated':
      return { ...base, backgroundColor: colors.surfaceElevated, boxShadow: shadows.raised };
    case 'accent':
      return { ...base, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentGlow, boxShadow: shadows.card };
    case 'inset':
      return { ...base, borderRadius: radii.md, padding: spacing.md, backgroundColor: colors.surfaceElevated };
    default:
      return { ...base, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, boxShadow: shadows.card };
  }
}

/** Surface block. Use sparingly — whitespace separates content better than borders. Never nest default cards. */
export function Card({ style, children, variant = 'default', ...rest }: ViewProps & { variant?: CardVariant }) {
  const theme = useTheme();
  return (
    <View style={[cardStyle(theme, variant), style]} {...rest}>
      {children}
    </View>
  );
}

export function PressableCard({
  style,
  children,
  variant = 'default',
  ...rest
}: Omit<PressableProps, 'style'> & { style?: ViewProps['style']; variant?: CardVariant }) {
  const theme = useTheme();
  return (
    <PressableScale accessibilityRole="button" scaleTo={0.985} style={({ pressed }) => [cardStyle(theme, variant), pressed && { backgroundColor: theme.colors.surfaceElevated }, style]} {...rest}>
      {children}
    </PressableScale>
  );
}
