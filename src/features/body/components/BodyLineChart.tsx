import { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

import { chartScale, plotPoints, type SeriesPoint } from '../domain/bodyChart';

const PLOT_HEIGHT = 150;
const AXIS_WIDTH = 40;
const DOT = 10;
const LINE = 2;

/**
 * Dependency-free line chart for one body value (already in the display unit). One colour, no
 * targets, no "good" zone. The x axis follows the calendar from `from` to `to`. Tapping a point
 * shows its date and value; screen readers get one summary label plus one button per point.
 */
export function BodyLineChart({
  series,
  from,
  to,
  minSpan,
  formatValue,
  formatAxis,
  formatDate,
  accessibilityLabel,
}: {
  series: SeriesPoint[];
  from: string;
  to: string;
  /** Smallest y range drawn, in display units. */
  minSpan: number;
  formatValue: (v: number) => string;
  formatAxis: (v: number) => string;
  formatDate: (date: string) => string;
  accessibilityLabel: string;
}) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const scale = chartScale(
    series.map((p) => p.value),
    minSpan,
  );
  const points = plotPoints(series, from, to, scale);
  const active = points.find((p) => p.date === selected) ?? points[points.length - 1];
  // Keep dots inside the plot: inset the x range by half a dot on each side.
  const inner = Math.max(0, width - DOT);
  const px = (x: number) => DOT / 2 + x * inner;
  const py = (y: number) => PLOT_HEIGHT - DOT / 2 - y * (PLOT_HEIGHT - DOT);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="bodyStrong" tabular accessibilityLiveRegion="polite" testID="body-chart-selected">
        {active ? t('body.chartSelected', { date: formatDate(active.date), value: formatValue(active.value) }) : ''}
      </AppText>
      <View style={{ flexDirection: 'row' }}>
        {/* The axis column carries the summary for screen readers; the points below are separate buttons. */}
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={accessibilityLabel}
          style={{ width: AXIS_WIDTH, height: PLOT_HEIGHT, justifyContent: 'space-between' }}
        >
          <AppText variant="caption" tone="secondary" tabular style={{ marginTop: -8 }}>
            {formatAxis(scale.hi)}
          </AppText>
          <AppText variant="caption" tone="secondary" tabular style={{ marginBottom: -8 }}>
            {formatAxis(scale.lo)}
          </AppText>
        </View>
        <View
          onLayout={onLayout}
          testID="body-chart-plot"
          style={{ flex: 1, height: PLOT_HEIGHT }}
        >
          {/* Recessive grid: top, middle and bottom. */}
          {[0, 0.5, 1].map((g) => (
            <View
              key={g}
              pointerEvents="none"
              style={{ position: 'absolute', left: 0, right: 0, top: py(g) - 0.5, height: 1, backgroundColor: colors.border, opacity: g === 0 ? 1 : 0.6 }}
            />
          ))}
          {width > 0
            ? points.slice(1).map((b, i) => {
                const a = points[i] as (typeof points)[number];
                const x1 = px(a.x);
                const y1 = py(a.y);
                const dx = px(b.x) - x1;
                const dy = py(b.y) - y1;
                const length = Math.sqrt(dx * dx + dy * dy);
                const angle = Math.atan2(dy, dx);
                return (
                  <View
                    key={`seg-${b.date}`}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: x1 + dx / 2 - length / 2,
                      top: y1 + dy / 2 - LINE / 2,
                      width: length,
                      height: LINE,
                      borderRadius: LINE / 2,
                      backgroundColor: colors.accentText,
                      transform: [{ rotate: `${angle}rad` }],
                    }}
                  />
                );
              })
            : null}
          {width > 0
            ? points.map((p) => {
                const isActive = p.date === active?.date;
                const size = isActive ? DOT + 4 : DOT;
                return (
                  <Pressable
                    key={p.date}
                    accessibilityRole="button"
                    accessibilityLabel={t('body.chartPointA11y', { date: formatDate(p.date), value: formatValue(p.value) })}
                    accessibilityState={{ selected: isActive }}
                    onPress={() => setSelected(p.date)}
                    hitSlop={4}
                    style={{
                      position: 'absolute',
                      left: px(p.x) - touchTarget / 2,
                      top: py(p.y) - touchTarget / 2,
                      width: touchTarget,
                      height: touchTarget,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                        backgroundColor: colors.accentText,
                        borderWidth: 2,
                        borderColor: isActive ? colors.textPrimary : colors.surface,
                      }}
                    />
                  </Pressable>
                );
              })
            : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginLeft: AXIS_WIDTH }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <AppText variant="caption" tone="secondary">
          {formatDate(from)}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {formatDate(to)}
        </AppText>
      </View>
    </View>
  );
}
