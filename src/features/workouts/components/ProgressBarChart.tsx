import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

import { barFractions, type MetricSeriesPoint } from '../domain/progress';

const CHART_HEIGHT = 140;

/**
 * Dependency-free bar chart (one bar per session, oldest → newest).
 * Screen readers get one summary label instead of each bar.
 */
export function ProgressBarChart({
  series,
  formatValue,
  formatDate,
  accessibilityLabel,
}: {
  series: MetricSeriesPoint[];
  formatValue: (v: number) => string;
  formatDate: (iso: string) => string;
  accessibilityLabel: string;
}) {
  const { colors, spacing, radii } = useTheme();
  const fractions = barFractions(series.map((s) => s.value));
  const bestIdx = series.reduce((best, s, i) => (s.value > (series[best]?.value ?? -Infinity) ? i : best), 0);
  const last = series.length - 1;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <View style={{ height: CHART_HEIGHT + 22, flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs }}>
        {series.map((s, i) => (
          <View key={s.sessionId} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
            {i === last || i === bestIdx ? (
              <AppText variant="caption" tone="secondary" tabular numberOfLines={1} style={{ marginBottom: spacing.xxs }}>
                {formatValue(s.value)}
              </AppText>
            ) : null}
            <View
              style={{
                width: '100%',
                maxWidth: 28,
                height: Math.round((fractions[i] ?? 0) * CHART_HEIGHT),
                borderTopLeftRadius: radii.sm,
                borderTopRightRadius: radii.sm,
                backgroundColor: i === last ? colors.progress : colors.surfaceHighlight,
                borderWidth: i === last ? 0 : 1,
                borderColor: colors.border,
              }}
            />
          </View>
        ))}
      </View>
      {series.length > 0 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs }}>
          <AppText variant="caption" tone="secondary">
            {formatDate((series[0] as MetricSeriesPoint).date)}
          </AppText>
          {last > 0 ? (
            <AppText variant="caption" tone="secondary">
              {formatDate((series[last] as MetricSeriesPoint).date)}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
