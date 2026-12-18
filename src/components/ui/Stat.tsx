import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from './AppText';

/** Labelled number. `size="sm"` for tiles and legends. */
export function Stat({ label, value, unit, size = 'md', dotColor }: { label: string; value: string; unit?: string; size?: 'sm' | 'md'; dotColor?: string }) {
  const { spacing, radii } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`} style={{ flex: 1, gap: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 }}>
        {dotColor ? <View style={{ width: 8, height: 8, borderRadius: radii.pill, backgroundColor: dotColor }} /> : null}
        <AppText variant="caption" tone="secondary" numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' }}>
        <AppText variant={size === 'sm' ? 'metricSmall' : 'metric'} tabular>
          {value}
        </AppText>
        {unit ? (
          <AppText variant="caption" tone="tertiary" tabular>
            {unit}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
