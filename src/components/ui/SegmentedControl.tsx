import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

export interface Segment<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  accessibilityLabel,
}: {
  segments: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  const { colors, radii, shadows, scheme } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: 'row', backgroundColor: colors.surfaceElevated, borderRadius: radii.md, padding: 3, borderWidth: 1, borderColor: colors.border }}
    >
      {segments.map((s) => {
        const selected = s.value === value;
        return (
          <Pressable
            key={s.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            accessibilityLabel={s.label}
            onPress={() => onChange(s.value)}
            style={{
              flex: 1,
              minHeight: 38,
              paddingHorizontal: 6,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radii.md - 3,
              backgroundColor: selected ? (scheme === 'dark' ? colors.surfaceHighlight : colors.surface) : 'transparent',
              boxShadow: selected ? shadows.card : undefined,
            }}
          >
            <AppText variant="caption" numberOfLines={1} style={{ fontWeight: selected ? '700' : '500', color: selected ? colors.textPrimary : colors.textSecondary }}>
              {s.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
