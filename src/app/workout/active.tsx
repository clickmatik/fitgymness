import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, Stat } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { useElapsed } from '@/features/workouts/components/ActiveWorkoutBanner';
import { ExerciseBlock } from '@/features/workouts/components/ExerciseBlock';
import { restAfterSet, supersetLabel, supersetPosition } from '@/features/workouts/domain/supersets';
import { RestTimer } from '@/features/workouts/components/RestTimer';
import { completedSetCount, sessionVolumeKg } from '@/features/workouts/domain/calculations';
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
          headerLeft: () => <Button label={t('common.close')} variant="ghost" onPress={() => router.back()} />,
          headerRight: () => <Button label={t('workout.finish')} loading={finishing} onPress={() => void onFinish()} />,
        }}
      />
      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: insets.bottom + 140, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
        <Card style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Stat label={t('workout.elapsed')} value={formatDuration(elapsed)} />
          <Stat label={t('workout.volume')} value={formatWeight(sessionVolumeKg(active), unit, i18n.language)} unit={unit} />
          <Stat label={t('workout.setsDone')} value={String(completedSetCount(active))} />
        </Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Icon name="save-outline" size={14} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary">
            {t('workout.savedLocallyNote')}
          </AppText>
        </View>

        {active.exercises.length === 0 ? (
          <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl }}>
            <Icon name="barbell-outline" size={36} color={colors.accentText} />
            <AppText variant="heading" align="center">
              {t('workout.emptyTitle')}
            </AppText>
            <AppText variant="body" tone="secondary" align="center">
              {t('workout.emptyBody')}
            </AppText>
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
            placeholderTextColor={colors.textSecondary}
            multiline
            maxLength={2000}
            style={{ minHeight: 88, borderRadius: radii.md, backgroundColor: colors.surface, color: colors.textPrimary, padding: spacing.md, textAlignVertical: 'top', ...typography.body }}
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
