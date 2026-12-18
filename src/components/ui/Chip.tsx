import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Spoken label when the visible text is terse (e.g. "2" → "2 people"). Defaults to `label`. */
  accessibilityLabel?: string;
  icon?: IconName;
}) {
  const { colors, radii, spacing } = useTheme();
  const fg = selected ? colors.textOnAccent : colors.textPrimary;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      aria-selected={!!selected}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        minHeight: 36,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: selected ? colors.accent : colors.borderStrong,
        backgroundColor: selected ? colors.accent : pressed ? colors.surfaceHighlight : colors.surfaceElevated,
      })}
    >
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <AppText variant="caption" style={{ color: fg, fontWeight: '600' }}>
        {label}
      </AppText>
    </PressableScale>
  );
}
