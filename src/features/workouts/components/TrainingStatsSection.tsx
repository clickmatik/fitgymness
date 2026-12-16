import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, SegmentedControl, Stat } from '@/components/ui';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

import type { MuscleShare, StatsPeriod, TrainingStats } from '../domain/stats';
import { useTrainingStats } from '../state/useTrainingStats';
import { ProgressBarChart } from './ProgressBarChart';

type WeekMetric = 'workouts' | 'volume';

/** "Resumen" on the Progress tab: totals, weekly bars and sets per muscle for a period. */
export function TrainingStatsSection() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [period, setPeriod] = useState<StatsPeriod>('4w');
  const { stats, loading, error } = useTrainingStats(period);

  return (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl
        accessibilityLabel={t('stats.periodLabel')}
        value={period}
        onChange={setPeriod}
        segments={[
          { value: '4w', label: t('stats.period.4w') },
          { value: '12w', label: t('stats.period.12w') },
          { value: 'all', label: t('stats.period.all') },
        ]}
      />
      {error ? (
        <AppText variant="caption" tone="danger">
          {t('stats.loadError')}
        </AppText>
      ) : loading || !stats ? null : stats.workouts === 0 ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t(period === 'all' ? 'progress.noData' : 'stats.emptyPeriod')}
          </AppText>
        </Card>
      ) : (
        <StatsBody stats={stats} />
      )}
    </View>
  );
}

function StatsBody({ stats }: { stats: TrainingStats }) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const unit = useSettingsStore((s) => s.weightUnit);
  const [metric, setMetric] = useState<WeekMetric>('workouts');
  const hours = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.round((sec % 3600) / 60);
    return h > 0 ? t('stats.hoursMinutes', { h, m }) : t('stats.minutes', { m });
  };
  const weekFmt = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });
  const value = (w: TrainingStats['weeks'][number]) => (metric === 'workouts' ? w.workouts : w.volumeKg);
  const series = stats.weeks.map((w) => ({ sessionId: w.weekStart, date: w.weekStart, value: value(w) }));
  const formatValue = (v: number) => (metric === 'workouts' ? String(v) : `${formatWeight(v, unit, i18n.language)} ${unit}`);
  const dateOf = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return weekFmt.format(new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  };
  const chartSummary = t(metric === 'workouts' ? 'stats.chartWorkoutsA11y' : 'stats.chartVolumeA11y', {
    weeks: stats.weeks.length,
    values: stats.weeks.map((w) => `${dateOf(w.weekStart)}: ${formatValue(value(w))}`).join('; '),
  });

  return (
    <View style={{ gap: spacing.md }}>
      <Card style={{ gap: spacing.lg }}>
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Stat label={t('progress.workoutsLogged')} value={String(stats.workouts)} />
          <Stat label={t('progress.setsLogged')} value={String(stats.sets)} />
          <Stat label={t('progress.totalVolume')} value={formatWeight(stats.volumeKg, unit, i18n.language)} unit={unit} />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Stat label={t('stats.totalTime')} value={hours(stats.totalSeconds)} />
          <Stat label={t('stats.averageTime')} value={stats.averageSeconds == null ? '—' : hours(stats.averageSeconds)} />
          <Stat label={t('stats.activeWeeks')} value={t('stats.weeksOf', { active: stats.activeWeeks, total: stats.totalWeeks })} />
        </View>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
          <AppText variant="bodyStrong" style={{ flex: 1 }}>
            {t('stats.perWeek')}
          </AppText>
          <View style={{ width: 190 }}>
            <SegmentedControl
              accessibilityLabel={t('stats.metricLabel')}
              value={metric}
              onChange={setMetric}
              segments={[
                { value: 'workouts', label: t('stats.metric.workouts') },
                { value: 'volume', label: t('stats.metric.volume') },
              ]}
            />
          </View>
        </View>
        <ProgressBarChart series={series} formatValue={formatValue} formatDate={dateOf} accessibilityLabel={chartSummary} />
        {stats.totalWeeks > stats.weeks.length ? (
          <AppText variant="caption" tone="secondary">
            {t('stats.chartCapped', { weeks: stats.weeks.length })}
          </AppText>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <AppText variant="bodyStrong">{t('stats.byMuscle')}</AppText>
        {stats.muscles.length === 0 ? (
          <AppText variant="body" tone="secondary">
            {t('stats.byMuscleEmpty')}
          </AppText>
        ) : (
          <MuscleBars rows={stats.muscles} />
        )}
        <AppText variant="caption" tone="secondary">
          {t('stats.byMuscleNote')}
          {stats.unknownMuscleSets > 0 ? ` ${t('stats.unknownSets', { count: stats.unknownMuscleSets })}` : ''}
        </AppText>
      </Card>
    </View>
  );
}

/** Horizontal bars, one hue (magnitude), longest first; values in text ink, never the bar color. */
function MuscleBars({ rows }: { rows: MuscleShare[] }) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const max = Math.max(...rows.map((r) => r.sets), 1);
  return (
    <View style={{ gap: spacing.sm }}>
      {rows.map((r) => {
        const name = t(`muscles.${r.muscle}`);
        return (
          <View key={r.muscle} accessible accessibilityLabel={t('stats.muscleA11y', { name, count: r.sets })} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText variant="caption">{name}</AppText>
              <AppText variant="caption" tabular>
                {r.sets}
              </AppText>
            </View>
            <View style={{ height: 8, borderRadius: radii.pill, backgroundColor: colors.surfaceElevated, overflow: 'hidden' }}>
              <View style={{ width: `${Math.max(2, (r.sets / max) * 100)}%`, height: '100%', borderRadius: radii.pill, backgroundColor: colors.accent }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
