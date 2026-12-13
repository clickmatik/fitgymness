import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, FeatureRow, SectionHeader, TabScreen } from '@/components/ui';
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

  return (
    <TabScreen title={t('gym.title')}>
      {active ? <ActiveWorkoutBanner /> : <Button label={t('gym.startEmpty')} icon="add" size="lg" onPress={() => void startWorkout()} />}

      <View style={{ marginTop: spacing.lg }}>
        <FeatureRow
          icon="search-outline"
          title={t('gym.library')}
          description={t('library.seedNotice')}
          onPress={() => router.push({ pathname: '/workout/exercises', params: { mode: 'browse' } })}
        />
        <FeatureRow icon="list-outline" title={t('gym.routines')} description={t('gym.routinesPlanned')} badge={{ kind: 'planned', label: t('common.phase', { phase: 1 }) }} />
        <FeatureRow icon="git-branch-outline" title={t('gym.adaptive')} description={t('gym.adaptivePlanned')} badge={{ kind: 'pro', label: t('nutrition.pro') }} />
      </View>

      <SectionHeader title={t('gym.history')} />
      <Card>
        <SessionHistoryList sessions={history} emptyText={t('gym.noHistory')} />
      </Card>
    </TabScreen>
  );
}
