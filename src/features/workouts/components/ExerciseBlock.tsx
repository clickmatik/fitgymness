import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, IconButton } from '@/components/ui';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useTheme } from '@/theme/ThemeProvider';

import type { SetPatch } from '../data/workoutRepository';
import type { WorkoutExercise } from '../domain/types';
import { useWorkoutStore } from '../state/workoutStore';
import { SetRow } from './SetRow';

export function ExerciseBlock({
  workoutExercise,
  title,
  isFirst,
  isLast,
  onSetCompleted,
  actions,
}: {
  workoutExercise: WorkoutExercise;
  title: string;
  isFirst: boolean;
  isLast: boolean;
  onSetCompleted: (exerciseId: string) => void;
  /** Writes for a finished workout. Omitted → the active workout (with previous sets and routine targets). */
  actions?: ExerciseBlockActions;
}) {
  const { t } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing } = useTheme();
  const meta = getExercise(workoutExercise.exerciseId);
  const activePrevious = useWorkoutStore((s) => s.previous[workoutExercise.exerciseId]);
  const activeTarget = useWorkoutStore((s) => s.targets[workoutExercise.exerciseId]);
  const activeAddSet = useWorkoutStore((s) => s.addSet);
  const activeUpdateSet = useWorkoutStore((s) => s.updateSet);
  const activeRemoveSet = useWorkoutStore((s) => s.removeSet);
  const activeRemoveExercise = useWorkoutStore((s) => s.removeExercise);
  const activeMoveExercise = useWorkoutStore((s) => s.moveExercise);
  const { addSet, updateSet, removeSet, removeExercise, moveExercise } = actions ?? {
    addSet: activeAddSet,
    updateSet: activeUpdateSet,
    removeSet: activeRemoveSet,
    removeExercise: activeRemoveExercise,
    moveExercise: activeMoveExercise,
  };
  const previous = actions ? undefined : activePrevious;
  const target = actions ? undefined : activeTarget;
  const tracking = meta?.tracking ?? 'weight_reps';

  let working = 0;
  const workingIndexes = workoutExercise.sets.map((s) => (s.setType === 'working' ? ++working : null));

  return (
    <Card style={{ gap: spacing.sm, paddingHorizontal: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <AppText variant="heading" tone="accent" style={{ flex: 1, paddingLeft: spacing.xs }} accessibilityRole="header" numberOfLines={2}>
          {title}
        </AppText>
        <IconButton icon="chevron-up" size={18} disabled={isFirst} accessibilityLabel={`${t('workout.moveUp')}: ${title}`} onPress={() => void moveExercise(workoutExercise.id, -1)} />
        <IconButton icon="chevron-down" size={18} disabled={isLast} accessibilityLabel={`${t('workout.moveDown')}: ${title}`} onPress={() => void moveExercise(workoutExercise.id, 1)} />
        <IconButton icon="trash-outline" size={18} color={colors.danger} accessibilityLabel={`${t('workout.removeExercise')}: ${title}`} onPress={() => void removeExercise(workoutExercise.id)} />
      </View>

      {target ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs }}>
          <Icon name="flag-outline" size={14} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary">
            {t('routines.targetLine', {
              sets: target.targetSets,
              reps: target.repMin == null ? '' : target.repMin === target.repMax ? ` × ${target.repMin}` : ` × ${target.repMin}–${target.repMax}`,
            })}
            {target.restSeconds ? ` · ${t('routines.restShort', { seconds: target.restSeconds })}` : ''}
          </AppText>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: spacing.xs }} importantForAccessibility="no-hide-descendants">
        <AppText variant="overline" tone="secondary" style={{ width: 32, textAlign: 'center' }} numberOfLines={1}>
          #
        </AppText>
        <AppText variant="overline" tone="secondary" style={{ width: 58 }} numberOfLines={1}>
          {t('workout.previousShort').toUpperCase()}
        </AppText>
        {tracking === 'weight_reps' ? <ColHeader label={t('workout.weight')} /> : null}
        {tracking === 'weight_reps' || tracking === 'bodyweight_reps' ? <ColHeader label={t('workout.reps')} /> : null}
        {tracking === 'distance_duration' ? <ColHeader label={t('workout.distance')} /> : null}
        {tracking === 'duration' || tracking === 'distance_duration' ? <ColHeader label={t('workout.time')} /> : null}
        <View style={{ width: 44 + 44 }} />
      </View>

      {workoutExercise.sets.map((s, i) => (
        <SetRow
          key={s.id}
          set={s}
          index={i}
          workingIndex={workingIndexes[i] ?? null}
          tracking={tracking}
          previous={previous?.[i]}
          onChange={(patch) => void updateSet(s.id, patch)}
          onRemove={() => void removeSet(s.id)}
          onCompleted={() => onSetCompleted(workoutExercise.exerciseId)}
        />
      ))}
      <Button label={t('workout.addSet')} icon="add" variant="ghost" onPress={() => void addSet(workoutExercise.id)} />
    </Card>
  );
}

export interface ExerciseBlockActions {
  addSet: (workoutExerciseId: string) => Promise<void>;
  updateSet: (setId: string, patch: SetPatch) => Promise<void>;
  removeSet: (setId: string) => Promise<void>;
  removeExercise: (workoutExerciseId: string) => Promise<void>;
  moveExercise: (workoutExerciseId: string, direction: -1 | 1) => Promise<void>;
}

function ColHeader({ label }: { label: string }) {
  return (
    <AppText variant="overline" tone="secondary" style={{ flex: 1, minWidth: 48, textAlign: 'center' }} numberOfLines={1}>
      {label.toUpperCase()}
    </AppText>
  );
}
