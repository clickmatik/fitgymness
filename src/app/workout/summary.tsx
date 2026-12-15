import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, SectionHeader, Stat, StackScreen } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { completedSetCount, sessionVolumeKg, type PersonalRecord } from '@/features/workouts/domain/calculations';
import type { WorkoutSession } from '@/features/workouts/domain/types';
import { useRoutineStore } from '@/features/routines/state/routineStore';
import { getWorkoutRepository, useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { notify } from '@/lib/dialogs';
import { formatDuration, secondsBetween } from '@/lib/time';
import { formatWeight, type WeightUnit } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

export default function WorkoutSummaryScreen() {
  const { t, i18n } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing, radii } = useTheme();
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

  const records = lastFinished?.sessionId === id ? lastFinished.records : [];

  return (
    <StackScreen>
      <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xl }}>
        <View style={{ width: 72, height: 72, borderRadius: radii.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="checkmark-done" size={36} color={colors.textOnAccent} />
        </View>
        <AppText variant="title" align="center" accessibilityRole="header">
          {session?.name ?? t('summary.title')}
        </AppText>
        <AppText variant="body" tone="secondary" align="center">
          {t('summary.subtitle')}
        </AppText>
      </View>

      {session ? (
        <Card style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Stat label={t('gym.duration')} value={session.endedAt ? formatDuration(secondsBetween(session.startedAt, session.endedAt)) : '—'} />
          <Stat label={t('gym.volume')} value={formatWeight(sessionVolumeKg(session), unit)} unit={unit} />
          <Stat label={t('workout.setsDone')} value={String(completedSetCount(session))} />
        </Card>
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
          <AppText variant="caption" tone="secondary">
            {t('summary.powerXpPending')}
          </AppText>
        </View>
      )}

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
        <Button label={t('summary.backHome')} size="lg" onPress={() => router.replace('/gym')} />
      </View>
    </StackScreen>
  );
}

function RecordCard({ record, unit, name }: { record: PersonalRecord; unit: WeightUnit; name: string }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const isWeight = record.type === 'max_weight' || record.type === 'estimated_1rm';
  const fmt = (v: number) => {
    if (isWeight) return `${formatWeight(v, unit)} ${unit}`;
    if (record.type === 'max_duration') return formatDuration(v);
    return `${v} reps`;
  };
  const delta = isWeight ? `+${formatWeight(record.delta, unit)} ${unit}` : record.type === 'max_duration' ? `+${record.delta} s` : `+${record.delta} reps`;
  const typeLabel =
    record.type === 'reps_at_weight'
      ? t('summary.recordTypes.reps_at_weight', { weight: `${formatWeight(record.weightKg ?? 0, unit)} ${unit}` })
      : t(`summary.recordTypes.${record.type}`);
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }} accessible accessibilityLabel={`${name}. ${typeLabel}. ${fmt(record.newValue)}. ${delta}. ${t('summary.previously', { value: fmt(record.previousValue) })}`}>
      <Icon name="trophy" color={colors.accentText} size={26} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{name}</AppText>
        <AppText variant="caption" tone="secondary">
          {typeLabel} · {t('summary.previously', { value: fmt(record.previousValue) })}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <AppText variant="heading" tabular>
          {fmt(record.newValue)}
        </AppText>
        <AppText variant="caption" tone="accent" tabular style={{ fontWeight: '800' }}>
          {delta}
        </AppText>
      </View>
    </Card>
  );
}
