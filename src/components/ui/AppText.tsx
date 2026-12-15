import { Text, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import type { TypographyVariant } from '@/theme/tokens';

export type TextTone = 'primary' | 'secondary' | 'accent' | 'onAccent' | 'danger' | 'warning';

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
    accent: colors.accentText,
    onAccent: colors.textOnAccent,
    danger: colors.danger,
    warning: colors.warning,
  }[tone];
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[
        typography[variant],
        { color, textAlign: align },
        tabular && { fontVariant: ['tabular-nums'] },
        uppercase && { textTransform: 'uppercase' },
        style,
      ]}
    />
  );
}
