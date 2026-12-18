import { ActivityIndicator, StyleSheet, View, type PressableProps } from 'react-native';

import { useHaptics } from '@/lib/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  variant?: Variant;
  icon?: IconName;
  /** Icon after the label (e.g. a chevron for "continue"). */
  trailingIcon?: IconName;
  loading?: boolean;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Buttons by emphasis: `primary` (one per area: the main action, green),
 * `secondary` (neutral raised), `outline`, `ghost` (text-only, green) and `danger`.
 */
export function Button({ label, variant = 'primary', icon, trailingIcon, loading, fullWidth, size = 'md', disabled, onPress, ...rest }: ButtonProps) {
  const { colors, radii, spacing, shadows } = useTheme();
  const haptics = useHaptics();
  const isDisabled = disabled || loading;
  const fg = isDisabled && variant === 'primary' ? colors.textTertiary : {
    primary: colors.textOnAccent,
    secondary: colors.textPrimary,
    outline: colors.textPrimary,
    ghost: colors.accentText,
    danger: colors.danger,
  }[variant];
  const height = size === 'lg' ? 56 : size === 'sm' ? touchTarget : touchTarget + 4;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={(e) => {
        if (variant === 'primary') haptics.light();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: {
            primary: isDisabled ? colors.surfaceElevated : pressed ? colors.accentPressed : colors.accent,
            secondary: pressed ? colors.surfaceHighlight : colors.surfaceElevated,
            outline: pressed ? colors.surfaceElevated : 'transparent',
            ghost: pressed ? colors.accentMuted : 'transparent',
            danger: pressed ? colors.dangerMuted : 'transparent',
          }[variant],
          borderRadius: size === 'lg' ? radii.lg : radii.md,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: colors.borderStrong,
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.xl,
          minHeight: height,
          opacity: isDisabled && variant !== 'primary' ? 0.45 : 1,
        },
        variant === 'primary' && size === 'lg' && !isDisabled ? { boxShadow: shadows.glow } : null,
        fullWidth && styles.full,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={[styles.row, { gap: spacing.sm }]}>
          {icon ? <Icon name={icon} size={size === 'lg' ? 22 : 18} color={fg} /> : null}
          <AppText variant="bodyStrong" style={[{ color: fg }, size === 'lg' && styles.lgLabel]} numberOfLines={1}>
            {label}
          </AppText>
          {trailingIcon ? <Icon name={trailingIcon} size={18} color={fg} /> : null}
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  full: { alignSelf: 'stretch' },
  lgLabel: { fontSize: 16, fontWeight: '700' },
});
