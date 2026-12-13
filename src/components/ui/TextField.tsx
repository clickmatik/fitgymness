import { TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  hint?: string;
}

/** Labelled text input with inline error (announced to screen readers). */
export function TextField({ label, error, hint, style, ...rest }: TextFieldProps) {
  const { colors, radii, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={colors.textSecondary}
        style={[
          {
            minHeight: 50,
            borderRadius: radii.md,
            backgroundColor: colors.surface,
            color: colors.textPrimary,
            paddingHorizontal: spacing.lg,
            borderWidth: error ? 1.5 : 0,
            borderColor: colors.danger,
            ...typography.body,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="secondary">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}
