import { Pressable, View, type PressableProps, type ViewProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

/** Flat surface block. Use sparingly — whitespace separates content better than borders. */
export function Card({ style, children, ...rest }: ViewProps) {
  const { colors, radii, spacing } = useTheme();
  return (
    <View style={[{ backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg }, style]} {...rest}>
      {children}
    </View>
  );
}

export function PressableCard({ style, children, ...rest }: Omit<PressableProps, 'style'> & { style?: ViewProps['style'] }) {
  const { colors, radii, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, opacity: pressed ? 0.85 : 1 },
        style,
      ]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}
