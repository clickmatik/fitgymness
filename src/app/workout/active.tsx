import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, EmptyState, Icon, Stat, StatusBadge } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useElapsed } from '@/features/workouts/components/ActiveWorkoutBanner';
import { ExerciseBlock } from '@/features/workouts/components/ExerciseBlock';
import { restAfterSet, supersetLabel, supersetPosition } from '@/features/workouts/domain/supersets';
import { RestTimer } from '@/features/workouts/components/RestTimer';
import { completedSetCount, sessionVolumeKg } from '@/features/workouts/domain/calculations';
import { canShorten } from '@/features/workouts/domain/shorten';
import { useRestTimerStore } from '@/features/workouts/state/restTimerStore';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { formatDuration } from '@/lib/time';
import { formatWeight } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

export default function ActiveWorkoutScreen() {
  const { t, i18n } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing, radii, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const active = useWorkoutStore((s) => s.active);
  const ready = useWorkoutStore((s) => s.ready);
  const error = useWorkoutStore((s) => s.error);
  const finish = useWorkoutStore((s) => s.finish);
  const discard = useWorkoutStore((s) => s.discard);
  const setSessionNotes = useWorkoutStore((s) => s.setSessionNotes);
  const unit = useSettingsStore((s) => s.weightUnit);
  const restSeconds = useSettingsStore((s) => s.defaultRestSeconds);
  const targets = useWorkoutStore((s) => s.targets);
  const elapsed = useElapsed(active?.startedAt ?? null);
  const restEndsAt = useRestTimerStore((r) => r.endsAt);
  const restSessionId = useRestTimerStore((r) => r.sessionId);
  const startRest = useRestTimerStore((r) => r.start);
  const extendRest = useRestTimerStore((r) => r.extend);
  const stopRest = useRestTimerStore((r) => r.stop);
  const activeId = active?.id;
  // A rest left over from another (finished/discarded) workout must not show here.
  useEffect(() => {
    if (activeId && restSessionId && restSessionId !== activeId) void stopRest();
  }, [activeId, restSessionId, stopRest]);
  const [finishing, setFinishing] = useState(false);
  const [notes, setNotes] = useState(active?.notes ?? '');

  const onFinish = async () => {
    if (!active) return;
    if (completedSetCount(active) === 0) {
      notify(t('workout.finishEmptyTitle'), t('workout.finishEmptyBody'));
      return;
    }
    setFinishing(true);
    void stopRest();
    await setSessionNotes(notes);
    const result = await finish();
    setFinishing(false);
    if (result) router.replace({ pathname: '/workout/summary', params: { id: result.sessionId } });
  };

  const onDiscard = async () => {
    const ok = await confirmAsync({
      title: t('workout.discardConfirmTitle'),
      message: t('workout.discardConfirmBody'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    void stopRest();
    await discard();
    router.back();
  };

  if (!active) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, padding: spacing.xl, gap: spacing.lg, justifyContent: 'center' }}>
        <Stack.Screen options={{ headerLeft: () => null }} />
        <AppText variant="heading" align="center">
          {ready ? t('home.noActiveWorkout') : '…'}
        </AppText>
        {error ? (
          <AppText variant="caption" tone="danger" align="center">
            {t('errors.database')}
          </AppText>
        ) : null}
        <Button label={t('common.close')} variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={{
          title: active.name,
          headerLeft: () => <Button label={t('common.close')} variant="ghost" size="sm" onPress={() => router.back()} />,
          headerRight: () => <Button label={t('workout.finish')} icon="checkmark" size="sm" loading={finishing} onPress={() => void onFinish()} />,
        }}
      />
      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: insets.bottom + 140, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
        <Card variant="accent" style={{ gap: spacing.lg }}>
          <View accessible accessibilityLabel={`${t('workout.elapsed')}: ${formatDuration(elapsed)}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <AppText variant="overline" tone="secondary" uppercase>
                {t('workout.elapsed')}
              </AppText>
              <AppText variant="hero" tabular>
                {formatDuration(elapsed)}
              </AppText>
            </View>
            <StatusBadge kind="live" label={t('home.workoutInProgress')} />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Stat size="sm" label={t('workout.volume')} value={formatWeight(sessionVolumeKg(active), unit, i18n.language)} unit={unit} />
            <Stat size="sm" label={t('workout.setsDone')} value={String(completedSetCount(active))} />
          </View>
        </Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Icon name="save-outline" size={14} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary">
            {t('workout.savedLocallyNote')}
          </AppText>
        </View>

        {active.exercises.length === 0 ? (
          <Card style={{ paddingVertical: spacing.xxl }}>
            <EmptyState icon="barbell-outline" title={t('workout.emptyTitle')} body={t('workout.emptyBody')} />
          </Card>
        ) : (
          active.exercises.map((we, i) => {
            const pos = supersetPosition(active.exercises, we.id);
            return (
              <ExerciseBlock
                key={we.id}
                workoutExercise={we}
                title={exerciseName(getExercise(we.exerciseId), i18n.language)}
                isFirst={i === 0}
                isLast={i === active.exercises.length - 1}
                superset={pos ? { label: supersetLabel(pos.supersetIndex), position: pos.position, size: pos.size } : null}
                onSetCompleted={(wexId) => {
                  // Inside a superset you go straight to the next exercise; rest comes after the last one.
                  if (restAfterSet(active.exercises, wexId) === 'next_exercise') return;
                  void startRest(active.id, targets[we.exerciseId]?.restSeconds ?? restSeconds);
                }}
              />
            );
          })
        )}

        <Button label={t('workout.addExercise')} icon="add" variant="secondary" size="lg" onPress={() => router.push({ pathname: '/workout/exercises', params: { mode: 'add' } })} />
        {canShorten(active.exercises) ? (
          <Button label={t('shorten.open')} icon="timer-outline" variant="ghost" accessibilityHint={t('shorten.openHint')} onPress={() => router.push('/workout/shorten')} />
        ) : null}

        <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
          <AppText variant="overline" tone="secondary" uppercase>
            {t('workout.notes')}
          </AppText>
          <TextInput
            accessibilityLabel={t('workout.notes')}
            value={notes}
            onChangeText={setNotes}
            onBlur={() => void setSessionNotes(notes)}
            placeholder={t('workout.notesPlaceholder')}
            placeholderTextColor={colors.textTertiary}
            multiline
            maxLength={2000}
            style={{ minHeight: 88, borderRadius: radii.md, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, color: colors.textPrimary, padding: spacing.md, textAlignVertical: 'top', ...typography.body }}
          />
        </View>

        <Button label={t('workout.discard')} variant="danger" icon="trash-outline" onPress={() => void onDiscard()} />
      </ScrollView>

      {restEndsAt != null && restSessionId === active.id ? (
        <View style={{ position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: insets.bottom + spacing.lg }}>
          <RestTimer endsAt={restEndsAt} onAdd={() => void extendRest()} onSkip={() => void stopRest()} />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
