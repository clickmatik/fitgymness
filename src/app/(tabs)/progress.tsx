import { router } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, EmptyState, FeatureRow, ListGroup, SectionHeader, TabScreen } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useSocialNews, useSocialSession } from '@/features/social/state/useSocial';
import { RecordCard } from '@/features/workouts/components/RecordCard';
import { TrainingStatsSection } from '@/features/workouts/components/TrainingStatsSection';
import { TrainedExerciseList } from '@/features/workouts/components/TrainedExerciseList';
import { SessionHistoryList } from '@/features/workouts/components/SessionHistoryList';
import { useRecentRecords, useTrainedExercises } from '@/features/workouts/state/useExerciseProgress';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { useVictory } from '@/features/victory/state/useVictory';
import { useTheme } from '@/theme/ThemeProvider';

export default function ProgressScreen() {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const getExercise = useExerciseLookup();
  const recent = useRecentRecords(5);
  const dateFmt = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });
  const history = useWorkoutStore((s) => s.history);
  const unit = useSettingsStore((s) => s.weightUnit);
  const trained = useTrainedExercises();
  const victory = useVictory();

  return (
    <TabScreen title={t('progress.title')}>
      {/* Real data from every completed workout on this device, for the chosen period. */}
      <SectionHeader title={t('stats.summary')} />
      <TrainingStatsSection />
      <ListGroup style={{ marginTop: spacing.md }}>
        <FeatureRow icon="grid-outline" title={t('muscleMap.title')} description={t('progress.muscleMapDesc')} onPress={() => router.push('/muscle-map')} />
      </ListGroup>

      <SectionHeader title={t('victory.title')} />
      <ListGroup>
        <FeatureRow
          icon="flash-outline"
          title={t('victory.rowTitle')}
          description={
            victory.victory
              ? t('victory.rowDesc', { level: victory.victory.level.level, unlocked: victory.victory.achievements.filter((a) => a.unlockedOn).length, total: victory.victory.achievements.length })
              : t('victory.rowDescLoading')
          }
          onPress={() => router.push('/victory')}
        />
      </ListGroup>

      <SectionHeader title={t('records.recentTitle')} />
      {recent.error ? (
        <AppText variant="caption" tone="danger">
          {t('records.loadError')}
        </AppText>
      ) : recent.loading ? null : recent.records.length === 0 ? (
        <Card>
          <EmptyState compact icon="trophy-outline" body={t('records.recentEmpty')} />
        </Card>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {recent.records.map((r) => (
            <RecordCard
              key={`${r.exerciseId}-${r.sessionId}-${r.type}`}
              record={r}
              unit={unit}
              name={exerciseName(getExercise(r.exerciseId), i18n.language)}
              date={dateFmt.format(new Date(r.date))}
              onPress={() => router.push({ pathname: '/exercise-progress', params: { id: r.exerciseId } })}
            />
          ))}
        </View>
      )}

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

      <SectionHeader title={t('progress.habitsTitle')} />
      <ListGroup>
        <FeatureRow icon="calendar-outline" title={t('weekSummary.title')} description={t('progress.weekSummaryDesc')} onPress={() => router.push('/week-summary')} />
        <FeatureRow icon="checkbox-outline" title={t('habits.title')} description={t('progress.habitsDesc')} onPress={() => router.push('/habits')} />
        <FeatureRow icon="stats-chart-outline" title={t('trend.title')} description={t('trend.rowDesc')} onPress={() => router.push('/nutrition-trend')} />
        <FeatureRow icon="water-outline" title={t('hydration.title')} description={t('progress.waterDesc')} onPress={() => router.push('/hydration')} />
        <FeatureRow icon="moon-outline" title={t('sleep.title')} description={t('progress.sleepDesc')} onPress={() => router.push('/sleep')} />
        <FeatureRow icon="body-outline" title={t('body.title')} description={t('progress.bodyDesc')} onPress={() => router.push('/body')} />
        <SocialRow />
        <FeatureRow icon="camera-outline" title={t('photos.title')} description={t('progress.photosDesc')} onPress={() => router.push('/progress-photos')} />
        <FeatureRow icon="book-outline" title={t('journal.title')} description={t('progress.journalDesc')} onPress={() => router.push('/journal')} />
        <FeatureRow icon="leaf-outline" title={t('breathing.title')} description={t('progress.breathingDesc')} onPress={() => router.push('/breathing')} />
      </ListGroup>

    </TabScreen>
  );
}

/** Friends row with a "new" badge (incoming requests + new cheers), loaded when the tab gains focus. */
function SocialRow() {
  const { t } = useTranslation();
  useSocialSession();
  const news = useSocialNews();
  return (
    <FeatureRow
      icon="people-outline"
      title={t('social.title')}
      description={t('progress.socialDesc')}
      badge={news.total > 0 ? { kind: 'live', label: t('social.newBadge', { count: news.total }) } : undefined}
      onPress={() => router.push('/social')}
    />
  );
}
