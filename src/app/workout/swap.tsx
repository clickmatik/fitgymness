import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Card, Chip, EmptyState, Icon, StackScreen } from '@/components/ui';
import { exerciseName, libraryExercises } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { availableEquipment } from '@/features/onboarding/domain/profile';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { canSwap, swapOptions } from '@/features/workouts/domain/swap';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';
import { notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';
import { touchTarget } from '@/theme/tokens';

/** Swap an exercise of the active workout for a like-for-like one (same main muscle and movement). */
export default function SwapExerciseScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const { wex } = useLocalSearchParams<{ wex?: string }>();
  const active = useWorkoutStore((s) => s.active);
  const swapExercise = useWorkoutStore((s) => s.swapExercise);
  const getExercise = useExerciseLookup();
  const declared = useProfileStore((s) => s.preferences.equipment);
  const avoidedList = useProfileStore((s) => s.preferences.avoidedExercises);
  const myEquipment = useMemo(() => availableEquipment(declared), [declared]);
  const avoided = useMemo(() => new Set(avoidedList), [avoidedList]);
  const [onlyMine, setOnlyMine] = useState(myEquipment != null);
  const [busy, setBusy] = useState(false);

  const row = active?.exercises.find((e) => e.id === wex);
  const current = row ? getExercise(row.exerciseId) : undefined;
  if (!row || !current) {
    return (
      <StackScreen>
        <EmptyState icon="barbell-outline" body={t('swap.gone')} />
      </StackScreen>
    );
  }
  if (!canSwap(row)) {
    return (
      <StackScreen>
        <EmptyState icon="checkmark-done-outline" body={t('swap.hasDone')} />
      </StackScreen>
    );
  }
  const inWorkout = new Set(active?.exercises.map((e) => e.exerciseId));
  const options = swapOptions(current, libraryExercises(), myEquipment, avoided, onlyMine).filter((o) => !inWorkout.has(o.exercise.id));

  const choose = async (exerciseId: string) => {
    if (busy) return;
    setBusy(true);
    const ok = await swapExercise(row.id, exerciseId);
    setBusy(false);
    if (ok) router.back();
    else notify(t('swap.title'), t('swap.hasDone'));
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.md }}>
      <AppText variant="body" tone="secondary">
        {t('swap.intro', { name: exerciseName(current, i18n.language) })}
      </AppText>
      {myEquipment ? (
        <View style={{ flexDirection: 'row' }}>
          <Chip label={t('swap.onlyMine')} icon="construct-outline" selected={onlyMine} onPress={() => setOnlyMine(!onlyMine)} />
        </View>
      ) : null}
      {options.length === 0 ? (
        <EmptyState icon="search-outline" body={onlyMine ? t('swap.noneMine') : t('swap.none')} />
      ) : (
        <Card style={{ paddingVertical: 0 }}>
          {options.map((o, i) => {
            const name = exerciseName(o.exercise, i18n.language);
            const notes = [
              t(`equipment.${o.exercise.equipment}`),
              o.fitsMyEquipment ? null : t('swap.notMine'),
              o.differentTracking ? t('swap.differentTracking') : null,
              o.avoided ? t('swap.avoided') : null,
            ].filter(Boolean);
            return (
              <Pressable
                key={o.exercise.id}
                accessibilityRole="button"
                accessibilityLabel={t('swap.chooseA11y', { name })}
                disabled={busy}
                onPress={() => void choose(o.exercise.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 12, paddingVertical: spacing.sm, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{name}</AppText>
                  <AppText variant="caption" tone="secondary">
                    {notes.join(' · ')}
                  </AppText>
                </View>
                <Icon name="swap-horizontal" size={20} color={colors.textSecondary} />
              </Pressable>
            );
          })}
        </Card>
      )}
      <AppText variant="caption" tone="secondary">
        {t('swap.note')}
      </AppText>
    </StackScreen>
  );
}
