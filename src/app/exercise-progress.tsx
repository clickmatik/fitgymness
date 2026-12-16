import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, SectionHeader, SegmentedControl, Stat, StackScreen } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { ProgressBarChart } from '@/features/workouts/components/ProgressBarChart';
import { RecordCard, useRecordFormat } from '@/features/workouts/components/RecordCard';
import { metricSeries, metricsFor, metricValue, summarizeProgress, type ProgressMetric } from '@/features/workouts/domain/progress';
import { personalBests, recordTimeline } from '@/features/workouts/domain/records';
import { useExerciseProgress } from '@/features/workouts/state/useExerciseProgress';
import { formatDuration } from '@/lib/time';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

export default function ExerciseProgressScreen() {
  const { t, i18n } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const unit = useSettingsStore((s) => s.weightUnit);
  const exercise = id ? getExercise(id) : undefined;
  const metrics = metricsFor(exercise?.tracking ?? 'weight_reps');
  const [picked, setMetric] = useState<ProgressMetric | null>(null);
  const metric: ProgressMetric = picked && metrics.includes(picked) ? picked : (metrics[0] as ProgressMetric);
  const { points, sets, loading } = useExerciseProgress(id);
  const recordFormat = useRecordFormat(unit);
  const tracking = exercise?.tracking ?? null;
  const bests = tracking ? personalBests(tracking, sets) : [];
  const timeline = tracking && id ? [...recordTimeline(id, tracking, sets)].reverse() : [];
  const longDate = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });

  const series = metricSeries(points, metric);
  const summary = summarizeProgress(points, metric);
  const dateFmt = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });
  const isWeight = metric === 'e1rm' || metric === 'topWeight' || metric === 'volume';
  const num = (v: number) => (metric === 'duration' ? formatDuration(v) : isWeight ? formatWeight(v, unit, i18n.language) : String(v));
  const statUnit = isWeight ? unit : undefined;
  const fmt = (v: number) => (statUnit ? `${num(v)} ${statUnit}` : num(v));
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '');
  const metricName = t(`progress.metric.${metric}`);

  return (
    <StackScreen>
      <AppText variant="title" accessibilityRole="header">
        {exerciseName(exercise, i18n.language)}
      </AppText>

      {metrics.length > 1 ? (
        <View style={{ marginTop: spacing.lg }}>
          <SegmentedControl
            accessibilityLabel={t('progress.metricLabel')}
            value={metric}
            onChange={setMetric}
            segments={metrics.map((m) => ({ value: m, label: t(`progress.metric.${m}`) }))}
          />
        </View>
      ) : null}

      {loading ? null : summary == null ? (
        <Card style={{ marginTop: spacing.lg }}>
          <AppText variant="body" tone="secondary">
            {t('progress.noMetricData')}
          </AppText>
        </Card>
      ) : (
        <>
          <Card style={{ marginTop: spacing.lg, flexDirection: 'row', gap: spacing.lg }}>
            <Stat label={t('progress.latest')} value={num(summary.latest)} unit={statUnit} />
            <Stat label={t('progress.best')} value={num(summary.best)} unit={statUnit} />
            <Stat
              label={t('progress.change')}
              value={summary.sessions > 1 ? sign(summary.change) + num(Math.abs(summary.change)) : '—'}
              unit={summary.sessions > 1 ? statUnit : undefined}
            />
          </Card>
          {summary.sessions > 1 && summary.changePct != null ? (
            <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xs }}>
              {t('progress.changePct', { pct: `${sign(summary.changePct)}${Math.abs(summary.changePct)}` })}
            </AppText>
          ) : null}

          <Card style={{ marginTop: spacing.md }}>
            <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing.sm }}>
              {metricName}
            </AppText>
            <ProgressBarChart
              series={series}
              formatValue={fmt}
              formatDate={(iso) => dateFmt.format(new Date(iso))}
              accessibilityLabel={t('progress.chartLabel', {
                metric: metricName,
                count: series.length,
                first: fmt(summary.first),
                latest: fmt(summary.latest),
                best: fmt(summary.best),
              })}
            />
            {summary.sessions === 1 ? (
              <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.sm }}>
                {t('progress.singleSession')}
              </AppText>
            ) : null}
          </Card>

          {metric === 'e1rm' ? (
            <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.sm }}>
              {t('progress.e1rmNote')}
            </AppText>
          ) : null}

          <SectionHeader title={t('progress.lastSessions')} />
          <Card>
            {[...points]
              .reverse()
              .slice(0, 10)
              .map((p, idx) => {
                const v = metricValue(p, metric);
                return (
                  <View
                    key={p.sessionId}
                    accessible
                    style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: colors.border }}
                  >
                    <AppText variant="body">{dateFmt.format(new Date(p.date))}</AppText>
                    <AppText variant="bodyStrong" tabular>
                      {v == null ? '—' : fmt(v)}
                    </AppText>
                  </View>
                );
              })}
          </Card>
        </>
      )}

      {loading || !exercise ? null : (
        <>
          <SectionHeader title={t('records.bestsTitle')} />
          {bests.length === 0 ? (
            <AppText variant="body" tone="secondary">
              {tracking === 'distance_duration' ? t('records.bestsNoDistance') : t('records.bestsEmpty')}
            </AppText>
          ) : (
            <Card>
              {bests.map((b, idx) => {
                const f = recordFormat({ type: b.type, weightKg: b.weightKg });
                const detail =
                  b.type === 'estimated_1rm' && b.weightKg != null && b.reps != null
                    ? t('records.e1rmFrom', { weight: `${formatWeight(b.weightKg, unit, i18n.language)} ${unit}`, reps: t('records.reps', { count: b.reps }) })
                    : b.type === 'max_weight' && b.reps != null
                      ? t('records.reps', { count: b.reps })
                      : null;
                const when = longDate.format(new Date(b.date));
                return (
                  <View
                    key={b.type}
                    accessible
                    accessibilityLabel={[f.label, f.value(b.value), detail, when].filter(Boolean).join('. ')}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.sm, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: colors.border }}
                  >
                    <View style={{ flex: 1 }}>
                      <AppText variant="body">{f.label}</AppText>
                      <AppText variant="caption" tone="secondary">
                        {[detail, when].filter(Boolean).join(' · ')}
                      </AppText>
                    </View>
                    <AppText variant="heading" tabular>
                      {f.value(b.value)}
                    </AppText>
                  </View>
                );
              })}
            </Card>
          )}

          <SectionHeader title={t('records.historyTitle')} />
          {timeline.length === 0 ? (
            <AppText variant="body" tone="secondary">
              {t('records.historyEmpty')}
            </AppText>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {timeline.slice(0, 20).map((r) => (
                <RecordCard key={`${r.sessionId}-${r.type}`} record={r} unit={unit} name={longDate.format(new Date(r.date))} />
              ))}
            </View>
          )}
          <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.md }}>
            {t('records.how')}
          </AppText>
        </>
      )}
    </StackScreen>
  );
}
