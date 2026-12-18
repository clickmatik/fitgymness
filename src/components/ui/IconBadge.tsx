import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { Icon, type IconName } from './Icon';

export type IconBadgeTone = 'accent' | 'neutral' | 'info' | 'warning' | 'danger' | 'solid';

/** Icon inside a tinted rounded square: the visual anchor for rows, tiles and empty states. */
export function IconBadge({ icon, tone = 'neutral', size = 40 }: { icon: IconName; tone?: IconBadgeTone; size?: number }) {
  const { colors, radii } = useTheme();
  const { bg, fg } = {
    accent: { bg: colors.accentMuted, fg: colors.accentText },
    neutral: { bg: colors.surfaceElevated, fg: colors.textPrimary },
    info: { bg: colors.infoMuted, fg: colors.info },
    warning: { bg: colors.warningMuted, fg: colors.warning },
    danger: { bg: colors.dangerMuted, fg: colors.danger },
    solid: { bg: colors.accent, fg: colors.textOnAccent },
  }[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size >= 48 ? radii.md : radii.sm, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={Math.round(size * 0.5)} color={fg} />
    </View>
  );
}
