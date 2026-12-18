import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export type BadgeKind = 'planned' | 'sample' | 'notConnected' | 'pro' | 'live';

/**
 * Makes implementation status visible in the UI, so placeholders are never
 * mistaken for working features (FITGYMNESS_MASTER §1 principle 2).
 */
export function StatusBadge({ kind, label }: { kind: BadgeKind; label: string }) {
  const { colors, radii, spacing } = useTheme();
  const look: { bg: string; fg: string; border: string; icon?: IconName } = {
    planned: { bg: 'transparent', fg: colors.textSecondary, border: colors.borderStrong, icon: 'time-outline' as IconName },
    sample: { bg: colors.warningMuted, fg: colors.warning, border: 'transparent' },
    notConnected: { bg: 'transparent', fg: colors.textSecondary, border: colors.borderStrong, icon: 'cloud-offline-outline' as IconName },
    pro: { bg: colors.accentMuted, fg: colors.accentText, border: 'transparent', icon: 'diamond-outline' as IconName },
    live: { bg: colors.accentMuted, fg: colors.accentText, border: 'transparent' },
  }[kind];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: look.bg,
        borderWidth: 1,
        borderColor: look.border,
        borderRadius: radii.pill,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
      }}
    >
      {kind === 'live' ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} /> : null}
      {look.icon ? <Icon name={look.icon} size={11} color={look.fg} /> : null}
      <AppText variant="overline" style={{ color: look.fg, letterSpacing: 0.8 }}>
        {label}
      </AppText>
    </View>
  );
}
