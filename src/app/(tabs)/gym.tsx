import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, FeatureRow, IconBadge, ListGroup, SectionHeader, TabScreen } from '@/components/ui';
import { RoutineList } from '@/features/routines/components/RoutineList';
import { clockFromMinutes } from '@/features/onboarding/domain/dailyRoutine';
import { useRemindersStore } from '@/features/reminders/state/remindersStore';
import { WeekPlanSection } from '@/features/routines/components/WeekPlanSection';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { useWeekPlan } from '@/features/routines/state/useWeekPlan';
import { SessionHistoryList } from '@/features/workouts/components/SessionHistoryList';
import { useStartWorkout } from '@/features/workouts/state/useStartWorkout';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { useTheme } from '@/theme/ThemeProvider';

export default function GymScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const weekDates = useWorkoutStore((s) => s.weekDates);
  const active = useWorkoutStore((s) => s.active);
  const history = useWorkoutStore((s) => s.history);
  const startWorkout = useStartWorkout();
  const routines = useRoutineStore((s) => s.routines);
  const refreshRoutines = useRoutineStore((s) => s.refresh);
  const { plan, hasPlan } = useWeekPlan();
  const workoutReminder = useRemindersStore((s) => s.workout);
  const reminderText = workoutReminder.enabled ? t('weekPlan.reminderOn', { time: clockFromMinutes(workoutReminder.minutes) }) : t('weekPlan.reminderOff');
  useEffect(() => {
    void refreshRoutines();
  }, [refreshRoutines]);

  return (
    <TabScreen title={t('gym.title')}>
      {active ? null : (
        <Card variant="elevated" style={{ gap: spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <IconBadge icon="flash" tone="solid" size={44} />
            <View style={{ flex: 1 }}>
              <AppText variant="title">{t('gym.heroTitle')}</AppText>
              <AppText variant="caption" tone="secondary">
                {t('home.sessionsThisWeek', { count: weekDates.length })}
              </AppText>
            </View>
          </View>
          <Button label={t('gym.startEmpty')} icon="play" size="lg" onPress={() => void startWorkout()} />
        </Card>
      )}

      {routines.length > 0 ? (
        <>
          <SectionHeader title={t('weekPlan.title')} />
          <WeekPlanSection plan={plan} hasPlan={hasPlan} workoutActive={!!active} />
          {hasPlan ? (
            <ListGroup style={{ marginTop: spacing.md }}>
            <FeatureRow
              icon="notifications-outline"
              title={t('reminders.workoutToggle')}
              description={reminderText}
              accessibilityLabel={`${t('reminders.workoutToggle')}: ${reminderText}`}
              onPress={() => router.push('/reminders')}
            />
            </ListGroup>
          ) : null}
        </>
      ) : null}

      <SectionHeader title={t('routines.title')} />
      <RoutineList routines={routines} workoutActive={!!active} />

      <ListGroup style={{ marginTop: spacing.lg }}>
        <FeatureRow
          icon="search-outline"
          title={t('gym.library')}
          description={t('library.seedNotice')}
          onPress={() => router.push({ pathname: '/workout/exercises', params: { mode: 'browse' } })}
        />
        <FeatureRow icon="git-branch-outline" title={t('gym.adaptive')} description={t('gym.adaptivePlanned')} badge={{ kind: 'pro', label: t('nutrition.pro') }} />
      </ListGroup>

      <SectionHeader title={t('gym.tools')} />
      <ListGroup>
        <FeatureRow icon="stopwatch-outline" title={t('intervals.title')} description={t('intervals.rowDesc')} onPress={() => router.push('/interval-timer')} />
        <FeatureRow icon="speedometer-outline" title={t('oneRm.title')} description={t('oneRm.rowDesc')} onPress={() => router.push('/one-rep-max')} />
        <FeatureRow icon="calculator-outline" title={t('plates.title')} description={t('plates.rowDesc')} onPress={() => router.push('/plates')} />
      </ListGroup>

      <SectionHeader title={t('gym.history')} />
      <Card>
        <SessionHistoryList sessions={history} emptyText={t('gym.noHistory')} />
      </Card>
      {history.length > 0 ? <Button label={t('workoutHistory.open')} icon="calendar-outline" variant="secondary" onPress={() => router.push('/workout-history')} /> : null}
    </TabScreen>
  );
}
