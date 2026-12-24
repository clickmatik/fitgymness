import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, EmptyState, SegmentedControl, Skeleton, StackScreen, Stat } from '@/components/ui';
import { dateFromKey } from '@/features/nutrition/domain/dates';
import { TREND_PERIODS, type NutritionTrend, type TrendDay } from '@/features/nutrition/domain/trend';
import { useNutritionGoalsStore } from '@/features/nutrition/state/nutritionGoalsStore';
import { useNutritionTrend } from '@/features/nutrition/state/useNutritionTrend';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { barFractions } from '@/features/workouts/domain/progress';
import { useTheme } from '@/theme/ThemeProvider';

type PeriodKey = '7' | '14' | '30';

/** "Tendencia de comidas": averages of what was logged over the last 7/14/30 days (until yesterday). */
export default function NutritionTrendScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [period, setPeriod] = useState<PeriodKey>('7');
  const wellbeingMode = useSettingsStore((s) => s.wellbeingMode);
  const goalKcal = useNutritionGoalsStore((s) => s.targets?.kcal ?? null);
  const goalProtein = useNutritionGoalsStore((s) => s.targets?.proteinG ?? null);
  const { trend, loaded, error } = useNutritionTrend(Number(period), wellbeingMode ? null : goalKcal);

  return (
    <StackScreen>
      <AppText variant="body" tone="secondary">
        {t('trend.intro')}
      </AppText>
      <SegmentedControl<PeriodKey>
        value={period}
        onChange={setPeriod}
        accessibilityLabel={t('trend.period')}
        segments={TREND_PERIODS.map((p) => ({ value: String(p) as PeriodKey, label: t('trend.days', { count: p }) }))}
      />
      {!loaded || !trend ? (
        <Skeleton height={180} />
      ) : error ? (
        <Card>
          <AppText variant="body">{t('errors.database')}</AppText>
        </Card>
      ) : trend.loggedDays === 0 ? (
        <Card style={{ paddingVertical: spacing.xxl }}>
          <EmptyState icon="stats-chart-outline" title={t('trend.emptyTitle')} body={t('trend.emptyBody')} />
        </Card>
      ) : wellbeingMode ? (
        <Card testID="trend-wellbeing">
          <AppText variant="bodyStrong">{t('trend.loggedDays', { logged: trend.loggedDays, total: trend.days.length })}</AppText>
          <AppText variant="body" tone="secondary">
            {t('trend.wellbeing')}
          </AppText>
        </Card>
      ) : (
        <TrendDetails trend={trend} goalKcal={goalKcal} goalProtein={goalProtein} />
      )}
    </StackScreen>
  );
}

function TrendDetails({ trend, goalKcal, goalProtein }: { trend: NutritionTrend; goalKcal: number | null; goalProtein: number | null }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const avg = trend.averages;
  if (!avg) return null;
  const min = (incomplete: boolean) => (incomplete ? t('trend.atLeast') : '');
  return (
    <View style={{ gap: spacing.md }}>
      <Card style={{ gap: spacing.md }} testID="trend-averages">
        <AppText variant="bodyStrong">{t('trend.loggedDays', { logged: trend.loggedDays, total: trend.days.length })}</AppText>
        <AppText variant="caption" tone="secondary">
          {t('trend.averageOf')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg }}>
          <Stat label={t('trend.kcal')} value={`${min(trend.incomplete.kcal)}${avg.kcal}`} unit="kcal" />
          <Stat label={t('trend.protein')} value={`${min(trend.incomplete.proteinG)}${avg.proteinG}`} unit="g" />
          <Stat label={t('trend.carbs')} value={`${min(trend.incomplete.carbsG)}${avg.carbsG}`} unit="g" />
          <Stat label={t('trend.fat')} value={`${min(trend.incomplete.fatG)}${avg.fatG}`} unit="g" />
        </View>
        {trend.split ? (
          <AppText variant="body" tone="secondary">
            {t('trend.split', trend.split)}
          </AppText>
        ) : null}
        {goalKcal != null ? (
          <AppText variant="body" tone="secondary">
            {t('trend.goal', { kcal: goalKcal, protein: goalProtein ?? '—' })}
          </AppText>
        ) : null}
        {trend.nearGoalDays != null ? (
          <AppText variant="body" tone="secondary">
            {t('trend.nearGoal', { count: trend.nearGoalDays, logged: trend.loggedDays })}
          </AppText>
        ) : null}
        {trend.incomplete.kcal || trend.incomplete.proteinG || trend.incomplete.carbsG || trend.incomplete.fatG ? (
          <AppText variant="caption" tone="tertiary">
            {t('trend.incompleteNote')}
          </AppText>
        ) : null}
      </Card>
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="bodyStrong">{t('trend.perDay')}</AppText>
        <DayBars days={trend.days} />
        <AppText variant="caption" tone="tertiary">
          {t('trend.perDayNote')}
        </AppText>
      </Card>
    </View>
  );
}

const CHART_HEIGHT = 120;

/** One bar per day; days without entries show only a short dash (no data, not 0). */
function DayBars({ days }: { days: TrendDay[] }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  const fractions = barFractions(days.map((d) => d.kcal ?? 0));
  const fmt = (key: string) => dateFromKey(key).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
  const logged = days.filter((d) => d.kcal != null);
  const label = t('trend.chartA11y', {
    logged: logged.length,
    total: days.length,
    max: Math.max(0, ...logged.map((d) => d.kcal ?? 0)),
    min: logged.length > 0 ? Math.min(...logged.map((d) => d.kcal ?? 0)) : 0,
  });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={{ height: CHART_HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: days.length > 14 ? 2 : spacing.xs }}>
        {days.map((d, i) => (
          <View key={d.date} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
            {d.kcal == null ? (
              <View style={{ width: '60%', height: 2, backgroundColor: colors.border }} />
            ) : (
              <View
                style={{
                  width: '100%',
                  maxWidth: 24,
                  height: Math.max(2, Math.round((fractions[i] ?? 0) * CHART_HEIGHT)),
                  borderTopLeftRadius: radii.sm,
                  borderTopRightRadius: radii.sm,
                  backgroundColor: d.kcalComplete ? colors.progress : colors.surfaceHighlight,
                  borderWidth: d.kcalComplete ? 0 : 1,
                  borderColor: colors.border,
                }}
              />
            )}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs }}>
        <AppText variant="caption" tone="secondary">
          {fmt((days[0] as TrendDay).date)}
        </AppText>
        <AppText variant="caption" tone="secondary">
          {fmt((days[days.length - 1] as TrendDay).date)}
        </AppText>
      </View>
    </View>
  );
}
