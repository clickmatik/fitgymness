import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, IconButton } from '@/components/ui';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useTheme } from '@/theme/ThemeProvider';

import type { SetPatch } from '../data/workoutRepository';
import { sideBalance } from '../domain/sides';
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
  superset,
}: {
  workoutExercise: WorkoutExercise;
  title: string;
  isFirst: boolean;
  isLast: boolean;
  /** Called with the workout-exercise row id when a set is marked done. */
  onSetCompleted: (workoutExerciseId: string) => void;
  /** Present when this exercise is part of a superset. */
  superset?: { label: string; position: number; size: number } | null;
  /** Writes for a finished workout. Omitted → the active workout (with previous sets and routine targets). */
  actions?: ExerciseBlockActions;
}) {
  const { t, i18n } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing, radii, typography } = useTheme();
  const meta = getExercise(workoutExercise.exerciseId);
  const activePrevious = useWorkoutStore((s) => s.previous[workoutExercise.exerciseId]);
  const activePreviousNote = useWorkoutStore((s) => s.previousNotes[workoutExercise.exerciseId]);
  const activeTarget = useWorkoutStore((s) => s.targets[workoutExercise.exerciseId]);
  const activeAddSet = useWorkoutStore((s) => s.addSet);
  const activeUpdateSet = useWorkoutStore((s) => s.updateSet);
  const activeRemoveSet = useWorkoutStore((s) => s.removeSet);
  const activeRemoveExercise = useWorkoutStore((s) => s.removeExercise);
  const activeMoveExercise = useWorkoutStore((s) => s.moveExercise);
  const activeLinkWithNext = useWorkoutStore((s) => s.linkWithNext);
  const activeUnlink = useWorkoutStore((s) => s.unlinkSuperset);
  const activeSetNotes = useWorkoutStore((s) => s.setExerciseNotes);
  const { addSet, updateSet, removeSet, removeExercise, moveExercise, linkWithNext, unlinkSuperset, setExerciseNotes } = actions ?? {
    addSet: activeAddSet,
    updateSet: activeUpdateSet,
    removeSet: activeRemoveSet,
    removeExercise: activeRemoveExercise,
    moveExercise: activeMoveExercise,
    linkWithNext: activeLinkWithNext,
    unlinkSuperset: activeUnlink,
    setExerciseNotes: activeSetNotes,
  };
  const [notes, setNotes] = useState(workoutExercise.notes);
  const [notesOpen, setNotesOpen] = useState(workoutExercise.notes.length > 0);
  const previous = actions ? undefined : activePrevious;
  const previousNote = actions ? null : (activePreviousNote ?? null);
  const target = actions ? undefined : activeTarget;
  const tracking = meta?.tracking ?? 'weight_reps';
  const balance = sideBalance(workoutExercise.sets);

  let working = 0;
  const workingIndexes = workoutExercise.sets.map((s) => (s.setType === 'working' ? ++working : null));

  return (
    <Card
      style={[
        { gap: spacing.sm, paddingHorizontal: spacing.md },
        superset ? { borderLeftWidth: 4, borderLeftColor: colors.accent } : null,
      ]}
    >
      {superset ? (
        <View style={{ gap: 2, paddingHorizontal: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Icon name="link" size={14} color={colors.accentText} />
            <AppText variant="overline" tone="accent">
              {t('supersets.badge', { label: superset.label, position: superset.position + 1, size: superset.size })}
            </AppText>
          </View>
          <AppText variant="caption" tone="secondary">
            {superset.position < superset.size - 1 ? t('supersets.noRestHint') : t('supersets.restHint')}
          </AppText>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <AppText variant="title" style={{ flex: 1, paddingLeft: spacing.xs, fontSize: 21, lineHeight: 25 }} accessibilityRole="header" numberOfLines={2}>
          {title}
        </AppText>
        {!actions && !workoutExercise.sets.some((s) => s.completed) ? (
          <IconButton
            icon="swap-horizontal"
            size={18}
            accessibilityLabel={`${t('swap.open')}: ${title}`}
            onPress={() => router.push({ pathname: '/workout/swap', params: { wex: workoutExercise.id } })}
          />
        ) : null}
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
          unilateral={meta?.unilateral === true}
          previous={previous?.[i]}
          onChange={(patch) => void updateSet(s.id, patch)}
          onRemove={() => void removeSet(s.id)}
          onCompleted={() => onSetCompleted(workoutExercise.id)}
        />
      ))}
      {balance && balance.left !== balance.right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs }}>
          <Icon name="swap-horizontal-outline" size={14} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary">
            {t('sides.balance', { left: balance.left, right: balance.right })}
          </AppText>
        </View>
      ) : null}
      <Button label={t('workout.addSet')} icon="add" variant="secondary" size="sm" onPress={() => void addSet(workoutExercise.id)} />

      {previousNote ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, paddingHorizontal: spacing.xs }}>
          <Icon name="document-text-outline" size={14} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            {t('exerciseNotes.previous', {
              date: new Date(previousNote.startedAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' }),
              note: previousNote.notes,
            })}
          </AppText>
        </View>
      ) : null}

      {notesOpen ? (
        <TextInput
          accessibilityLabel={t('exerciseNotes.label', { name: title })}
          value={notes}
          onChangeText={setNotes}
          onBlur={() => {
            if (notes !== workoutExercise.notes) void setExerciseNotes(workoutExercise.id, notes);
            if (!notes.trim()) setNotesOpen(false);
          }}
          placeholder={t('exerciseNotes.placeholder')}
          placeholderTextColor={colors.textSecondary}
          multiline
          maxLength={1000}
          style={{ minHeight: 44, borderRadius: radii.md, backgroundColor: colors.surfaceElevated, color: colors.textPrimary, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, textAlignVertical: 'top', ...typography.body }}
        />
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        {!notesOpen ? (
          <Button label={t('exerciseNotes.add')} accessibilityLabel={`${t('exerciseNotes.add')}: ${title}`} icon="create-outline" variant="ghost" onPress={() => setNotesOpen(true)} />
        ) : (
          <View />
        )}
        {superset ? (
          <Button
            label={t('supersets.unlink')}
            accessibilityLabel={`${t('supersets.unlink')}: ${title}`}
            icon="unlink-outline"
            variant="ghost"
            onPress={() => void unlinkSuperset(workoutExercise.id)}
          />
        ) : null}
        {!isLast && !(superset && superset.position < superset.size - 1) ? (
          <Button
            label={t('supersets.linkNext')}
            accessibilityLabel={`${t('supersets.linkNext')}: ${title}`}
            icon="link-outline"
            variant="ghost"
            onPress={() => void linkWithNext(workoutExercise.id)}
          />
        ) : null}
      </View>
    </Card>
  );
}

export interface ExerciseBlockActions {
  addSet: (workoutExerciseId: string) => Promise<void>;
  updateSet: (setId: string, patch: SetPatch) => Promise<void>;
  removeSet: (setId: string) => Promise<void>;
  removeExercise: (workoutExerciseId: string) => Promise<void>;
  moveExercise: (workoutExerciseId: string, direction: -1 | 1) => Promise<void>;
  linkWithNext: (workoutExerciseId: string) => Promise<void>;
  unlinkSuperset: (workoutExerciseId: string) => Promise<void>;
  setExerciseNotes: (workoutExerciseId: string, notes: string) => Promise<void>;
}

function ColHeader({ label }: { label: string }) {
  return (
    <AppText variant="overline" tone="secondary" style={{ flex: 1, minWidth: 48, textAlign: 'center' }} numberOfLines={1}>
      {label.toUpperCase()}
    </AppText>
  );
}
