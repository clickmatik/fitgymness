import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, SectionHeader, Stat, StackScreen, TextField } from '@/components/ui';
import type { TrackingType } from '@/features/exercises/domain/types';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useSettingsStore } from '@/features/settings/settingsStore';
import { ExerciseBlock } from '@/features/workouts/components/ExerciseBlock';
import { SessionTimesEditor } from '@/features/workouts/components/SessionTimesEditor';
import { completedSetCount, sessionVolumeKg } from '@/features/workouts/domain/calculations';
import { draftFromSession, resolveSessionTimes, type SessionTimesDraft, type SessionTimesError } from '@/features/workouts/domain/sessionTimes';
import type { WorkoutSet } from '@/features/workouts/domain/types';
import { supersetLabel, supersetPosition } from '@/features/workouts/domain/supersets';
import { repeatPlan } from '@/features/workouts/domain/repeat';
import { useSessionEditStore } from '@/features/workouts/state/sessionEditStore';
import { useRepeatWorkout } from '@/features/workouts/state/useStartWorkout';
import { confirmAsync, notify } from '@/lib/dialogs';
import { formatDuration, secondsBetween } from '@/lib/time';
import { formatWeight, type WeightUnit } from '@/lib/units';
import { useTheme } from '@/theme/ThemeProvider';

/** A finished workout: read it, fix it (sets, names, notes, exercises) or delete it. */
export default function PastWorkoutScreen() {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const getExercise = useExerciseLookup();
  const unit = useSettingsStore((s) => s.weightUnit);
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSessionEditStore((s) => (s.session?.id === id ? s.session : null));
  const loading = useSessionEditStore((s) => s.loading);
  const error = useSessionEditStore((s) => s.error);
  const load = useSessionEditStore((s) => s.load);
  const rename = useSessionEditStore((s) => s.rename);
  const setNotes = useSessionEditStore((s) => s.setNotes);
  const setTimes = useSessionEditStore((s) => s.setTimes);
  const remove = useSessionEditStore((s) => s.remove);
  const addSet = useSessionEditStore((s) => s.addSet);
  const updateSet = useSessionEditStore((s) => s.updateSet);
  const removeSet = useSessionEditStore((s) => s.removeSet);
  const removeExercise = useSessionEditStore((s) => s.removeExercise);
  const moveExercise = useSessionEditStore((s) => s.moveExercise);
  const linkWithNext = useSessionEditStore((s) => s.linkWithNext);
  const unlinkSuperset = useSessionEditStore((s) => s.unlinkSuperset);
  const setExerciseNotes = useSessionEditStore((s) => s.setExerciseNotes);

  const [editing, setEditing] = useState(false);
  const repeatWorkout = useRepeatWorkout();
  const [repeating, setRepeating] = useState(false);
  const [name, setName] = useState('');
  const [notes, setNotesText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [timesDraft, setTimesDraft] = useState<SessionTimesDraft | null>(null);
  const [timesError, setTimesError] = useState<SessionTimesError | null>(null);
  const [savingTimes, setSavingTimes] = useState(false);

  useEffect(() => {
    if (id) void load(id);
  }, [id, load]);

  const startEditing = () => {
    if (!session) return;
    setName(session.name);
    setNotesText(session.notes);
    setTimesDraft(draftFromSession(session.startedAt, session.endedAt));
    setTimesError(null);
    setEditing(true);
  };

  const timesDirty = (() => {
    if (!session || !timesDraft) return false;
    const original = draftFromSession(session.startedAt, session.endedAt);
    return original.dateKey !== timesDraft.dateKey || original.time !== timesDraft.time.trim() || original.duration !== timesDraft.duration.trim();
  })();

  /** Saves the date/time draft if it changed; false when it is invalid or could not be saved. */
  const saveTimes = async (): Promise<boolean> => {
    if (!timesDraft || !timesDirty) return true;
    const result = resolveSessionTimes(timesDraft, new Date());
    if (!result.ok) {
      setTimesError(result.error);
      return false;
    }
    setTimesError(null);
    setSavingTimes(true);
    const saved = await setTimes(result.startedAt, result.endedAt);
    setSavingTimes(false);
    if (!saved) {
      notify(t('sessionTimes.saveFailed'), t('errors.database'));
      return false;
    }
    setTimesDraft(draftFromSession(result.startedAt, result.endedAt));
    return true;
  };

  const finishEditing = async () => {
    if (session && name.trim() && name.trim() !== session.name) await rename(name);
    if (session && notes !== session.notes) await setNotes(notes);
    if (!(await saveTimes())) return; // keep editing so the error stays visible
    setEditing(false);
  };

  const onDelete = async () => {
    const ok = await confirmAsync({
      title: t('pastWorkout.deleteConfirmTitle'),
      message: t('pastWorkout.deleteConfirmBody'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    const done = await remove();
    setDeleting(false);
    if (!done) return notify(t('pastWorkout.deleteFailed'), t('errors.database'));
    router.back();
  };

  if (!session) {
    return (
      <StackScreen>
        <Stack.Screen options={{ title: t('pastWorkout.title') }} />
        <AppText variant="body" tone="secondary" align="center">
          {loading ? '…' : t('pastWorkout.notFound')}
        </AppText>
        {!loading && error ? (
          <AppText variant="caption" tone="danger" align="center">
            {t('errors.database')}
          </AppText>
        ) : null}
      </StackScreen>
    );
  }

  const dateFmt = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const actions = { addSet, updateSet, removeSet, removeExercise, moveExercise, linkWithNext, unlinkSuperset, setExerciseNotes };
  const supersetOf = (wexId: string) => {
    const pos = supersetPosition(session.exercises, wexId);
    return pos ? { label: supersetLabel(pos.supersetIndex), position: pos.position, size: pos.size } : null;
  };

  return (
    <StackScreen>
      <Stack.Screen
        options={{
          title: t('pastWorkout.title'),
          headerRight: () =>
            editing ? (
              <Button label={t('pastWorkout.doneEditing')} onPress={() => void finishEditing()} />
            ) : (
              <Button label={t('common.edit')} accessibilityLabel={t('pastWorkout.edit')} variant="ghost" icon="create-outline" onPress={startEditing} />
            ),
        }}
      />

      {editing ? (
        <TextField label={t('pastWorkout.name')} value={name} onChangeText={setName} maxLength={80} onBlur={() => void (name.trim() ? rename(name) : undefined)} />
      ) : (
        <AppText variant="title" accessibilityRole="header">
          {session.name}
        </AppText>
      )}
      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xs, marginBottom: spacing.lg }}>
        {dateFmt.format(new Date(session.startedAt))}
      </AppText>

      {editing && timesDraft ? (
        <View style={{ marginBottom: spacing.lg }}>
          <SessionTimesEditor
            draft={timesDraft}
            onChange={(d) => {
              setTimesDraft(d);
              setTimesError(null);
            }}
            error={timesError}
            dirty={timesDirty}
            saving={savingTimes}
            onSave={() => void saveTimes()}
          />
        </View>
      ) : null}

      <Card style={{ flexDirection: 'row', gap: spacing.lg }}>
        <Stat label={t('gym.duration')} value={session.endedAt ? formatDuration(secondsBetween(session.startedAt, session.endedAt)) : '—'} />
        <Stat label={t('gym.volume')} value={formatWeight(sessionVolumeKg(session), unit, i18n.language)} unit={unit} />
        <Stat label={t('workout.setsDone')} value={String(completedSetCount(session))} />
      </Card>

      {editing ? (
        <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md }}>
          <Icon name="information-circle-outline" size={16} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            {t('pastWorkout.editNote')}
          </AppText>
        </View>
      ) : null}

      <SectionHeader title={t('pastWorkout.exercises')} />
      {session.exercises.length === 0 ? (
        <AppText variant="body" tone="secondary">
          {t('pastWorkout.noExercises')}
        </AppText>
      ) : editing ? (
        <View style={{ gap: spacing.lg }}>
          {session.exercises.map((we, i) => (
            <ExerciseBlock
              key={we.id}
              workoutExercise={we}
              title={exerciseName(getExercise(we.exerciseId), i18n.language)}
              isFirst={i === 0}
              isLast={i === session.exercises.length - 1}
              onSetCompleted={() => undefined}
              actions={actions}
              superset={supersetOf(we.id)}
            />
          ))}
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          {session.exercises.map((we) => (
            <ReadOnlyExercise
              key={we.id}
              title={exerciseName(getExercise(we.exerciseId), i18n.language)}
              tracking={getExercise(we.exerciseId)?.tracking ?? 'weight_reps'}
              sets={we.sets}
              unit={unit}
              notes={we.notes}
              superset={supersetOf(we.id)}
            />
          ))}
        </View>
      )}

      {editing ? (
        <View style={{ marginTop: spacing.lg }}>
          <Button
            label={t('workout.addExercise')}
            icon="add"
            variant="secondary"
            onPress={() => router.push({ pathname: '/workout/exercises', params: { mode: 'session' } })}
          />
        </View>
      ) : null}

      <SectionHeader title={t('pastWorkout.notes')} />
      {editing ? (
        <TextField
          label={t('pastWorkout.notes')}
          value={notes}
          onChangeText={setNotesText}
          onBlur={() => void setNotes(notes)}
          placeholder={t('workout.notesPlaceholder')}
          multiline
          maxLength={2000}
          style={{ minHeight: 88, paddingTop: spacing.md, textAlignVertical: 'top' }}
        />
      ) : (
        <AppText variant="body" tone={session.notes ? 'primary' : 'secondary'}>
          {session.notes || t('pastWorkout.noNotes')}
        </AppText>
      )}

      {!editing && repeatPlan(session).length > 0 ? (
        <View style={{ marginTop: spacing.xl }}>
          <Button
            label={t('pastWorkout.repeat')}
            icon="repeat-outline"
            variant="secondary"
            size="lg"
            fullWidth
            accessibilityHint={t('pastWorkout.repeatHint')}
            loading={repeating}
            onPress={() => {
              setRepeating(true);
              void repeatWorkout(session.id).then((result) => {
                setRepeating(false);
                if (result === 'busy') notify(t('pastWorkout.repeatBusyTitle'), t('pastWorkout.repeatBusyBody'));
                if (result === 'failed') notify(t('pastWorkout.repeatFailed'), t('errors.database'));
              });
            }}
          />
        </View>
      ) : null}

      {editing ? (
        <View style={{ marginTop: spacing.xxl }}>
          <Button label={t('pastWorkout.delete')} variant="danger" icon="trash-outline" loading={deleting} onPress={() => void onDelete()} />
        </View>
      ) : null}
    </StackScreen>
  );
}

function ReadOnlyExercise({
  title,
  tracking,
  sets,
  unit,
  notes,
  superset,
}: {
  title: string;
  tracking: TrackingType;
  sets: WorkoutSet[];
  unit: WeightUnit;
  notes: string;
  superset: { label: string; position: number; size: number } | null;
}) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const done = sets.filter((s) => s.completed);
  const notDone = sets.length - done.length;

  const describe = (s: WorkoutSet): string => {
    const parts: string[] = [];
    if (tracking === 'weight_reps') parts.push(`${s.weightKg != null ? formatWeight(s.weightKg, unit, i18n.language) : '—'} ${unit} × ${s.reps ?? '—'}`);
    else if (tracking === 'bodyweight_reps') parts.push(t('records.reps', { count: s.reps ?? 0 }));
    if (tracking === 'distance_duration' && s.distanceMeters != null) parts.push(`${s.distanceMeters} m`);
    if ((tracking === 'duration' || tracking === 'distance_duration') && s.durationSeconds != null) parts.push(formatDuration(s.durationSeconds));
    if (s.side) parts.push(t(`sides.${s.side}`).toLowerCase());
    if (s.setType !== 'working') parts.push(t(`workout.setTypeNames.${s.setType}`).toLowerCase());
    return parts.join(' · ');
  };

  return (
    <Card style={[{ gap: spacing.xs }, superset ? { borderLeftWidth: 4, borderLeftColor: colors.accent } : null]}>
      {superset ? (
        <AppText variant="overline" tone="accent">
          {t('supersets.badge', { label: superset.label, position: superset.position + 1, size: superset.size })}
        </AppText>
      ) : null}
      <AppText variant="bodyStrong" accessibilityRole="header">
        {title}
      </AppText>
      {done.length === 0 ? (
        <AppText variant="caption" tone="secondary">
          {t('pastWorkout.noSetsDone')}
        </AppText>
      ) : (
        done.map((s, i) => (
          <AppText key={s.id} variant="body" tabular>
            {i + 1}. {describe(s)}
          </AppText>
        ))
      )}
      {notDone > 0 ? (
        <AppText variant="caption" tone="secondary">
          {t('pastWorkout.notDone', { count: notDone })}
        </AppText>
      ) : null}
      {notes.trim() ? (
        <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs }}>
          <Icon name="create-outline" size={14} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            {notes}
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}
