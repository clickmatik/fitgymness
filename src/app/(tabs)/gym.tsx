import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, FeatureRow, SectionHeader, TabScreen } from '@/components/ui';
import { RoutineList } from '@/features/routines/components/RoutineList';
import { clockFromMinutes } from '@/features/onboarding/domain/dailyRoutine';
import { useRemindersStore } from '@/features/reminders/state/remindersStore';
import { WeekPlanSection } from '@/features/routines/components/WeekPlanSection';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { useWeekPlan } from '@/features/routines/state/useWeekPlan';
import { ActiveWorkoutBanner } from '@/features/workouts/components/ActiveWorkoutBanner';
import { SessionHistoryList } from '@/features/workouts/components/SessionHistoryList';
import { useStartWorkout } from '@/features/workouts/state/useStartWorkout';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { useTheme } from '@/theme/ThemeProvider';

export default function GymScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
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
      {active ? <ActiveWorkoutBanner /> : <Button label={t('gym.startEmpty')} icon="add" size="lg" onPress={() => void startWorkout()} />}

      {routines.length > 0 ? (
        <>
          <SectionHeader title={t('weekPlan.title')} />
          <WeekPlanSection plan={plan} hasPlan={hasPlan} workoutActive={!!active} />
          {hasPlan ? (
            <FeatureRow
              icon="notifications-outline"
              title={t('reminders.workoutToggle')}
              description={reminderText}
              accessibilityLabel={`${t('reminders.workoutToggle')}: ${reminderText}`}
              onPress={() => router.push('/reminders')}
            />
          ) : null}
        </>
      ) : null}

      <SectionHeader title={t('routines.title')} />
      <RoutineList routines={routines} workoutActive={!!active} />

      <View style={{ marginTop: spacing.lg }}>
        <FeatureRow
          icon="search-outline"
          title={t('gym.library')}
          description={t('library.seedNotice')}
          onPress={() => router.push({ pathname: '/workout/exercises', params: { mode: 'browse' } })}
        />
        <FeatureRow icon="git-branch-outline" title={t('gym.adaptive')} description={t('gym.adaptivePlanned')} badge={{ kind: 'pro', label: t('nutrition.pro') }} />
      </View>

      <SectionHeader title={t('gym.history')} />
      <Card>
        <SessionHistoryList sessions={history} emptyText={t('gym.noHistory')} />
      </Card>
    </TabScreen>
  );
}
