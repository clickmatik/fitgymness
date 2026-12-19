import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, FeatureRow, IconButton, StackScreen } from '@/components/ui';
import { weekStartKey } from '@/features/habits/domain/habits';
import { formatLitres } from '@/features/hydration/components/format';
import { addDays, dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { formatSleepDuration } from '@/features/sleep/components/format';
import { useWeekSummary } from '@/features/wellbeing/state/useWeekSummary';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/**
 * Everything logged in one Monday–Sunday week, in one place. It only reports what happened:
 * no score, no comparison with other weeks and nothing counted as missed.
 */
export default function WeekSummaryScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lang = i18n.language;
  const thisWeek = weekStartKey(localDateKey(new Date()));
  const [weekStart, setWeekStart] = useState(thisWeek);
  const { summary, loaded, error } = useWeekSummary(weekStart);

  const short = (key: string) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(dateFromKey(key));
  const range = t('weekSummary.range', { from: short(weekStart), to: short(addDays(weekStart, 6)) });
  const relative = weekStart === thisWeek ? t('weekSummary.thisWeek') : weekStart === addDays(thisWeek, -7) ? t('weekSummary.lastWeek') : null;
  const isCurrent = weekStart >= thisWeek;

  const rows = summary
    ? [
        {
          key: 'workouts',
          icon: 'barbell-outline' as const,
          title: t('weekSummary.workouts'),
          value:
            summary.workouts.count === 0
              ? t('weekSummary.nothing')
              : [
                  t('weekSummary.workoutsValue', { count: summary.workouts.count }),
                  t('weekSummary.setsValue', { count: summary.workouts.sets }),
                  summary.workouts.minutes > 0 ? t('weekSummary.minutesValue', { count: summary.workouts.minutes }) : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
          go: () => router.push('/gym'),
        },
        {
          key: 'nutrition',
          icon: 'restaurant-outline' as const,
          title: t('weekSummary.nutrition'),
          value: summary.nutrition.daysLogged === 0 ? t('weekSummary.nothing') : t('weekSummary.nutritionValue', { count: summary.nutrition.daysLogged }),
          go: () => router.push('/nutrition'),
        },
        {
          key: 'water',
          icon: 'water-outline' as const,
          title: t('weekSummary.water'),
          value:
            summary.water.daysLogged === 0 || summary.water.averageMl == null
              ? t('weekSummary.nothing')
              : [
                  t('weekSummary.waterValue', { count: summary.water.daysLogged, average: formatLitres(summary.water.averageMl, lang) }),
                  summary.water.daysAtGoal ? t('weekSummary.waterGoal', { count: summary.water.daysAtGoal }) : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
          go: () => router.push('/hydration'),
        },
        {
          key: 'habits',
          icon: 'checkbox-outline' as const,
          title: t('weekSummary.habits'),
          value:
            summary.habits.planned === 0 && summary.habits.extra === 0
              ? summary.habits.active === 0
                ? t('weekSummary.habitsNone')
                : t('weekSummary.nothing')
              : [
                  summary.habits.planned > 0 ? t('weekSummary.habitsValue', { done: summary.habits.done, planned: summary.habits.planned }) : null,
                  summary.habits.extra > 0 ? t('weekSummary.habitsExtra', { count: summary.habits.extra }) : null,
                ]
                  .filter(Boolean)
                  .join(' · '),
          go: () => router.push('/habits'),
        },
        {
          key: 'sleep',
          icon: 'moon-outline' as const,
          title: t('weekSummary.sleep'),
          value:
            summary.sleep.averageMinutes == null
              ? t('weekSummary.nothing')
              : t('weekSummary.sleepValue', { count: summary.sleep.nights, duration: formatSleepDuration(summary.sleep.averageMinutes, t) }),
          go: () => router.push('/sleep'),
        },
      ]
    : [];

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <IconButton icon="chevron-back" accessibilityLabel={t('weekSummary.prevWeek')} onPress={() => setWeekStart(addDays(weekStart, -7))} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${relative ? `${relative}, ` : ''}${range}. ${t('weekSummary.goThisWeek')}`}
          onPress={() => setWeekStart(thisWeek)}
          style={{ flex: 1, alignItems: 'center', minHeight: touchTarget, justifyContent: 'center' }}
        >
          <AppText variant="bodyStrong">{relative ?? range}</AppText>
          {relative ? (
            <AppText variant="caption" tone="secondary">
              {range}
            </AppText>
          ) : null}
        </Pressable>
        <IconButton
          icon="chevron-forward"
          accessibilityLabel={t('weekSummary.nextWeek')}
          disabled={isCurrent}
          color={isCurrent ? colors.textSecondary : undefined}
          onPress={() => !isCurrent && setWeekStart(addDays(weekStart, 7))}
        />
      </View>

      {error ? (
        <AppText variant="caption" tone="danger">
          {t('errors.database')}
        </AppText>
      ) : null}

      {summary && weekStart === thisWeek ? (
        <AppText variant="caption" tone="secondary" align="center">
          {t('weekSummary.daysSoFar', { count: summary.daysSoFar })}
        </AppText>
      ) : null}

      {summary && loaded && summary.empty ? (
        <Card>
          <AppText variant="body" tone="secondary">
            {t('weekSummary.empty')}
          </AppText>
        </Card>
      ) : null}

      {summary ? (
        <Card style={{ paddingVertical: 0 }}>
          {rows.map((r, i) => (
            <View key={r.key} style={{ borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
              <FeatureRow icon={r.icon} title={r.title} description={r.value} accessibilityLabel={`${r.title}: ${r.value}`} onPress={r.go} />
            </View>
          ))}
        </Card>
      ) : null}

      {summary && !summary.empty && weekStart === thisWeek ? (
        <Button label={t('weekSummary.askCoach')} icon="sparkles-outline" variant="secondary" onPress={() => router.push({ pathname: '/coach', params: { ask: 'weekly' } })} />
      ) : null}

      {summary && !summary.empty ? (
        <Button label={t('share.week')} icon="share-outline" variant="secondary" onPress={() => router.push({ pathname: '/share-card', params: { kind: 'week', weekStart } })} />
      ) : null}

      <AppText variant="caption" tone="secondary">
        {t('weekSummary.note')}
      </AppText>
    </StackScreen>
  );
}
