import { Platform, StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { fontFor, variantRole, type TypographyVariant } from '@/theme/tokens';

export type TextTone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'onAccent' | 'danger' | 'warning' | 'info';

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  tone?: TextTone;
  /** Use tabular figures so changing numbers don't jitter. */
  tabular?: boolean;
  align?: TextStyle['textAlign'];
  uppercase?: boolean;
}

export function AppText({
  variant = 'body',
  tone = 'primary',
  tabular,
  align,
  uppercase,
  style,
  ...rest
}: AppTextProps) {
  const { colors, typography } = useTheme();
  const color = {
    primary: colors.textPrimary,
    secondary: colors.textSecondary,
    tertiary: colors.textTertiary,
    accent: colors.accentText,
    onAccent: colors.textOnAccent,
    danger: colors.danger,
    warning: colors.warning,
    info: colors.info,
  }[tone];
  const base = typography[variant];
  // Each font weight is a separate family: a weight override must switch family too.
  const override = StyleSheet.flatten(style)?.fontWeight;
  const weight = override ?? base.fontWeight;
  const fontFamily = fontFor(variantRole[variant], weight);
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[
        base,
        { color, textAlign: align },
        tabular && { fontVariant: ['tabular-nums'] },
        uppercase && { textTransform: 'uppercase' },
        style,
        // Android would synthesise bold on top of an already bold file.
        { fontFamily, fontWeight: Platform.OS === 'android' ? 'normal' : weight },
      ]}
    />
  );
}
