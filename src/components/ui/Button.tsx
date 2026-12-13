import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { useHaptics } from '@/lib/haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  variant?: Variant;
  icon?: IconName;
  loading?: boolean;
  fullWidth?: boolean;
  size?: 'md' | 'lg';
}

export function Button({ label, variant = 'primary', icon, loading, fullWidth, size = 'md', disabled, onPress, ...rest }: ButtonProps) {
  const { colors, radii, spacing } = useTheme();
  const haptics = useHaptics();
  const bg = {
    primary: colors.accent,
    secondary: colors.surfaceElevated,
    ghost: 'transparent',
    danger: 'transparent',
  }[variant];
  const fg = {
    primary: colors.textOnAccent,
    secondary: colors.textPrimary,
    ghost: colors.accentText,
    danger: colors.danger,
  }[variant];
  const isDisabled = disabled || loading;
  return (
    <Pressable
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
          backgroundColor: bg,
          borderRadius: radii.md,
          paddingHorizontal: spacing.xl,
          minHeight: size === 'lg' ? 56 : touchTarget + 4,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        fullWidth && styles.full,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={[styles.row, { gap: spacing.sm }]}>
          {icon ? <Icon name={icon} size={20} color={fg} /> : null}
          <AppText variant="bodyStrong" style={{ color: fg }} numberOfLines={1}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  full: { alignSelf: 'stretch' },
});
