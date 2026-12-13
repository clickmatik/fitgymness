import { Pressable } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const { colors, radii, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 36,
        justifyContent: 'center',
        paddingHorizontal: spacing.md,
        borderRadius: radii.pill,
        backgroundColor: selected ? colors.accent : colors.surfaceElevated,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <AppText variant="caption" style={{ color: selected ? colors.textOnAccent : colors.textPrimary, fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}
