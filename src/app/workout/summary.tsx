import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, FadeIn, Icon, PopIn, SectionHeader, Stat, StackScreen, StatusBadge } from '@/components/ui';
import { AchievementList, PowerLevelBlock } from '@/features/victory/components/VictoryParts';
import { useVictory } from '@/features/victory/state/useVictory';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { RecordCard } from '@/features/workouts/components/RecordCard';
import { completedSetCount, sessionVolumeKg } from '@/features/workouts/domain/calculations';
import type { WorkoutSession } from '@/features/workouts/domain/types';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { getWorkoutRepository, useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { notify } from '@/lib/dialogs';
import { formatDuration, secondsBetween } from '@/lib/time';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

export default function WorkoutSummaryScreen() {
  const { t, i18n } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing, radii, shadows } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const unit = useSettingsStore((s) => s.weightUnit);
  const lastFinished = useWorkoutStore((s) => s.lastFinished);
  const [session, setSession] = useState<WorkoutSession | null>(null);
  const createFromSession = useRoutineStore((s) => s.createFromSession);
  const [savingRoutine, setSavingRoutine] = useState(false);
  const [savedRoutineId, setSavedRoutineId] = useState<string | null>(null);

  const onSaveAsRoutine = async () => {
    if (!session) return;
    setSavingRoutine(true);
    const routineId = await createFromSession(session);
    setSavingRoutine(false);
    if (!routineId) return notify(t('routines.saveFailed'), t('errors.database'));
    setSavedRoutineId(routineId);
  };

  useEffect(() => {
    if (!id) return;
    void getWorkoutRepository()
      .then((repo) => repo.getSession(id))
      .then(setSession);
  }, [id]);

  const { victory, gain } = useVictory(id);
  const share = (achievementId: string) => router.push({ pathname: '/share-card', params: { kind: 'achievement', id: achievementId } });
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });
  const records = lastFinished && lastFinished.sessionId === id ? lastFinished.records : [];

  return (
    <StackScreen>
      <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xl }}>
        <PopIn>
          <View style={{ width: 88, height: 88, borderRadius: radii.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', boxShadow: shadows.glow, marginBottom: spacing.sm }}>
            <Icon name="checkmark-done" size={44} color={colors.textOnAccent} />
          </View>
        </PopIn>
        <AppText variant="display" align="center" accessibilityRole="header">
          {session?.name ?? t('summary.title')}
        </AppText>
        <AppText variant="body" tone="secondary" align="center">
          {t('summary.subtitle')}
        </AppText>
      </View>

      {session ? (
        <FadeIn delay={150}>
          <Card variant="accent" style={{ flexDirection: 'row', gap: spacing.lg }}>
            <Stat label={t('gym.duration')} value={session.endedAt ? formatDuration(secondsBetween(session.startedAt, session.endedAt)) : '—'} />
            <Stat label={t('gym.volume')} value={formatWeight(sessionVolumeKg(session), unit, i18n.language)} unit={unit} />
            <Stat label={t('workout.setsDone')} value={String(completedSetCount(session))} />
          </Card>
        </FadeIn>
      ) : null}

      <SectionHeader title={t('summary.records')} />
      {records.length === 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="body">{t('summary.noRecords')}</AppText>
          <AppText variant="caption" tone="secondary">
            {t('summary.baselineNote')}
          </AppText>
        </Card>
      ) : (
        <View style={{ gap: spacing.md }}>
          {records.map((r) => (
            <RecordCard key={`${r.exerciseId}-${r.type}`} record={r} unit={unit} name={exerciseName(getExercise(r.exerciseId), i18n.language)} />
          ))}
        </View>
      )}

      {gain ? (
        <FadeIn delay={250}>
          <SectionHeader title={t('victory.title')} />
          <Card variant="elevated" style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="title" tone="accent">
                {t('victory.gainXp', { xp: gain.xp })}
              </AppText>
              {gain.level.level > gain.levelBefore ? <StatusBadge kind="live" label={t('victory.levelUp', { level: gain.level.level })} /> : null}
            </View>
            <AppText variant="caption" tone="secondary">
              {[
                gain.bySource.workout ? t('victory.gainWorkout', { xp: gain.bySource.workout }) : null,
                gain.bySource.record ? t('victory.gainRecords', { xp: gain.bySource.record }) : null,
                gain.bySource.achievement ? t('victory.gainAchievements', { xp: gain.bySource.achievement }) : null,
              ]
                .filter(Boolean)
                .join(' · ') || t('victory.gainNone')}
            </AppText>
            <PowerLevelBlock level={gain.level} />
          </Card>
          {gain.newAchievements.length > 0 ? (
            <View style={{ marginTop: spacing.md }}>
              <SectionHeader title={t('victory.newAchievements')} />
              <AchievementList items={victory?.achievements.filter((a) => gain.newAchievements.includes(a.id)) ?? []} dateFormat={dateFormat} onShare={share} />
            </View>
          ) : null}
        </FadeIn>
      ) : null}

      <View style={{ marginTop: spacing.xxl, gap: spacing.md }}>
        {session && !session.routineId ? (
          savedRoutineId ? (
            <Button
              label={t('routines.savedEdit')}
              icon="create-outline"
              variant="secondary"
              onPress={() => router.push({ pathname: '/routine/edit', params: { id: savedRoutineId } })}
            />
          ) : (
            <Button label={t('routines.saveFromWorkout')} icon="bookmark-outline" variant="secondary" loading={savingRoutine} onPress={() => void onSaveAsRoutine()} />
          )
        ) : null}
        {session ? (
          <Button label={t('share.workout')} icon="share-outline" variant="secondary" onPress={() => router.push({ pathname: '/share-card', params: { kind: 'workout', id: session.id } })} />
        ) : null}
        <Button label={t('summary.backHome')} size="lg" onPress={() => router.replace('/gym')} />
      </View>
    </StackScreen>
  );
}
