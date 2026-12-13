import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

export type BadgeKind = 'planned' | 'sample' | 'notConnected' | 'pro' | 'live';

/**
 * Makes implementation status visible in the UI, so placeholders are never
 * mistaken for working features (FITGYMNESS_MASTER §1 principle 2).
 */
export function StatusBadge({ kind, label }: { kind: BadgeKind; label: string }) {
  const { colors, radii, spacing } = useTheme();
  const palette = {
    planned: { bg: colors.surfaceElevated, fg: colors.textSecondary },
    sample: { bg: 'rgba(255, 200, 87, 0.16)', fg: colors.warning },
    notConnected: { bg: colors.surfaceElevated, fg: colors.textSecondary },
    pro: { bg: colors.accentMuted, fg: colors.accentText },
    live: { bg: colors.accentMuted, fg: colors.accentText },
  }[kind];
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: palette.bg, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 }}>
      <AppText variant="overline" style={{ color: palette.fg }}>
        {label}
      </AppText>
    </View>
  );
}
