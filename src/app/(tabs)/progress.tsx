import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card, FeatureRow, SectionHeader, Stat, TabScreen } from '@/components/ui';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { TrainedExerciseList } from '@/features/workouts/components/TrainedExerciseList';
import { SessionHistoryList } from '@/features/workouts/components/SessionHistoryList';
import { useTrainedExercises } from '@/features/workouts/state/useExerciseProgress';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

export default function ProgressScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const history = useWorkoutStore((s) => s.history);
  const unit = useSettingsStore((s) => s.weightUnit);
  const totalVolume = history.reduce((sum, s) => sum + s.volumeKg, 0);
  const trained = useTrainedExercises();
  const totalSets = history.reduce((sum, s) => sum + s.setCount, 0);

  return (
    <TabScreen title={t('progress.title')}>
      {/* Real data from local workout history (last 30 sessions). */}
      <Card style={{ flexDirection: 'row', gap: spacing.lg }}>
        <Stat label={t('progress.workoutsLogged')} value={String(history.length)} />
        <Stat label={t('progress.setsLogged')} value={String(totalSets)} />
        <Stat label={t('progress.totalVolume')} value={formatWeight(totalVolume, unit)} unit={unit} />
      </Card>

      <SectionHeader title={t('progress.byExercise')} />
      <Card>
        <TrainedExerciseList
          rows={trained.rows}
          emptyText={t('progress.byExerciseEmpty')}
          onOpen={(id) => router.push({ pathname: '/exercise-progress', params: { id } })}
        />
      </Card>

      <SectionHeader title={t('progress.recentWorkouts')} />
      <Card>
        <SessionHistoryList sessions={history.slice(0, 5)} emptyText={t('progress.noData')} />
      </Card>

      <View style={{ marginTop: spacing.xl }}>
        <FeatureRow icon="flash-outline" title={t('progress.powerLevel')} description={t('progress.powerPlanned')} badge={{ kind: 'planned', label: t('common.phase', { phase: 4 }) }} />
        <FeatureRow icon="trophy-outline" title={t('progress.victory')} description={t('progress.victoryPlanned')} badge={{ kind: 'planned', label: t('common.phase', { phase: 4 }) }} />
        <FeatureRow icon="analytics-outline" title={t('progress.charts')} description={t('progress.chartsPlanned')} badge={{ kind: 'planned', label: t('common.phase', { phase: 4 }) }} />
      </View>
    </TabScreen>
  );
}
