import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText, Button, Card, Icon, StackScreen, TextField } from '@/components/ui';
import { exerciseName } from '@/features/exercises/domain/catalog';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { RoutineExerciseEditor } from '@/features/routines/components/RoutineExerciseEditor';
import { FolderPicker } from '@/features/routines/components/FolderPicker';
import { buildShareMessage } from '@/features/routines/components/shareRoutine';
import { WeekdayPicker } from '@/features/routines/components/WeekdayPicker';
import { folderNames, resolveFolderName } from '@/features/routines/domain/folders';
import { supersetLabel, supersetPosition } from '@/features/workouts/domain/supersets';
import { ROUTINE_NAME_MAX, validateRoutineDraft } from '@/features/routines/domain/routine';
import { useRoutineDraftStore, useRoutineStore } from '@/features/routines/state/routineStore';
import { confirmAsync, notify } from '@/lib/dialogs';
import { useTheme } from '@/theme/ThemeProvider';

/** Create (no id), edit (id) or finish a prepared draft (prefilled=1, e.g. from the coach; with id when it changes a saved routine). */
export default function RoutineEditScreen() {
  const { t, i18n } = useTranslation();
  const getExercise = useExerciseLookup();
  const { colors, spacing } = useTheme();
  const { id, prefilled } = useLocalSearchParams<{ id?: string; prefilled?: string }>();
  const draft = useRoutineDraftStore((s) => s.draft);
  const dirty = useRoutineDraftStore((s) => s.dirty);
  const { load, setName, setFolder, toggleWeekday, updateExercise, removeExercise, moveExercise, linkWithNext, unlinkSuperset, markSaved } = useRoutineDraftStore.getState();
  const getRoutine = useRoutineStore((s) => s.get);
  const save = useRoutineStore((s) => s.save);
  const remove = useRoutineStore((s) => s.remove);
  const allRoutines = useRoutineStore((s) => s.routines);
  const routinesLoaded = useRoutineStore((s) => s.loaded);
  const refreshRoutines = useRoutineStore((s) => s.refresh);
  const existingFolders = folderNames(allRoutines, i18n.language);
  const [loading, setLoading] = useState(!!id && prefilled !== '1');
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Shown when the system share sheet is not available (e.g. some browsers): the text to copy.
  const [shareFallback, setShareFallback] = useState<{ message: string; excluded: number } | null>(null);
  const [shareExcluded, setShareExcluded] = useState(0);

  const onShare = async () => {
    const { message, excluded } = buildShareMessage(draft, { t, language: i18n.language, lookup: getExercise });
    setShareExcluded(excluded);
    const canShare = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');
    if (!canShare) return setShareFallback({ message, excluded });
    try {
      await Share.share({ message, title: draft.name });
    } catch {
      setShareFallback({ message, excluded });
    }
  };

  // Existing folders come from the routine list; load it if this screen was opened directly.
  useEffect(() => {
    if (!routinesLoaded) void refreshRoutines();
  }, [routinesLoaded, refreshRoutines]);

  useEffect(() => {
    // A prepared draft (loadDraft, e.g. coach changes to a saved routine) is already in the store: keep it.
    if (prefilled === '1') return;
    if (!id) {
      load(null);
      return;
    }
    let cancelled = false;
    void getRoutine(id).then((r) => {
      if (cancelled) return;
      load(r);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [id, prefilled, getRoutine, load]);

  usePreventRemove(dirty && !leaving, ({ repeat }) => {
    void confirmAsync({
      title: t('routines.discardTitle'),
      message: t('routines.discardBody'),
      confirmLabel: t('routines.discardConfirm'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    }).then((ok) => {
      if (!ok) return;
      markSaved();
      repeat();
    });
  });

  // Runs after the guard above has been lifted (effects run in declaration order).
  useEffect(() => {
    if (leaving && !dirty) router.back();
  }, [leaving, dirty]);

  const error = validateRoutineDraft(draft);

  const onSave = async () => {
    if (error) {
      setShowErrors(true);
      return;
    }
    setSaving(true);
    const savedId = await save({ ...draft, folder: resolveFolderName(draft.folder, existingFolders) });
    if (!savedId) {
      setSaving(false);
      notify(t('routines.saveFailed'), t('errors.database'));
      return;
    }
    markSaved();
    setLeaving(true);
  };

  const onDelete = async () => {
    if (!draft.id) return;
    const ok = await confirmAsync({
      title: t('routines.deleteTitle'),
      message: t('routines.deleteBody', { name: draft.name }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    await remove(draft.id);
    markSaved();
    setLeaving(true);
  };

  return (
    <StackScreen contentContainerStyle={{ gap: spacing.lg }}>
      <Stack.Screen
        options={{
          title: id ? t('routines.editTitle') : t('routines.newTitle'),
          headerRight: () => <Button label={t('common.save')} loading={saving} disabled={loading} onPress={() => void onSave()} />,
        }}
      />
      {loading ? (
        <AppText variant="body" tone="secondary">
          …
        </AppText>
      ) : (
        <>
          <TextField
            label={t('routines.name')}
            value={draft.name}
            onChangeText={setName}
            placeholder={t('routines.namePlaceholder')}
            maxLength={ROUTINE_NAME_MAX}
            error={showErrors && error === 'nameRequired' ? t('routines.errors.nameRequired') : null}
            returnKeyType="done"
          />

          <WeekdayPicker value={draft.weekdays} onToggle={toggleWeekday} />

          <FolderPicker value={draft.folder} existing={existingFolders} onChange={setFolder} />

          {draft.exercises.length === 0 ? (
            <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl }}>
              <Icon name="barbell-outline" size={32} color={colors.accentText} />
              <AppText variant="body" tone={showErrors && error === 'noExercises' ? 'danger' : 'secondary'} align="center">
                {t('routines.errors.noExercises')}
              </AppText>
            </Card>
          ) : (
            draft.exercises.map((ex, i) => {
              const title = exerciseName(getExercise(ex.exerciseId), i18n.language);
              return (
                <RoutineExerciseEditor
                  key={ex.id}
                  exercise={ex}
                  title={title}
                  isFirst={i === 0}
                  isLast={i === draft.exercises.length - 1}
                  onChange={(patch) => updateExercise(ex.id, patch)}
                  onMove={(d) => moveExercise(ex.id, d)}
                  onRemove={() => removeExercise(ex.id)}
                  superset={(() => {
                    const pos = supersetPosition(draft.exercises, ex.id);
                    return pos ? { label: supersetLabel(pos.supersetIndex), position: pos.position, size: pos.size } : null;
                  })()}
                  onLinkNext={() => linkWithNext(ex.id)}
                  onUnlink={() => unlinkSuperset(ex.id)}
                />
              );
            })
          )}

          <Button
            label={t('workout.addExercise')}
            icon="add"
            variant="secondary"
            size="lg"
            onPress={() => router.push({ pathname: '/workout/exercises', params: { mode: 'routine' } })}
          />

          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }}>
            <Icon name="information-circle-outline" size={14} color={colors.textSecondary} />
            <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
              {t('routines.prefillNote')}
            </AppText>
          </View>

          {draft.exercises.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Button label={t('routineShare.share')} variant="secondary" icon="share-outline" onPress={() => void onShare()} />
              {shareExcluded > 0 && !shareFallback ? (
                <AppText variant="caption" tone="secondary">
                  {t('routineShare.customExcluded', { count: shareExcluded })}
                </AppText>
              ) : null}
              {shareFallback ? (
                <Card style={{ gap: spacing.sm }}>
                  <AppText variant="caption" tone="secondary">
                    {t('routineShare.copyBelow')}
                  </AppText>
                  <AppText variant="caption" selectable accessibilityLabel={t('routineShare.textLabel')}>
                    {shareFallback.message}
                  </AppText>
                  {shareFallback.excluded > 0 ? (
                    <AppText variant="caption" tone="secondary">
                      {t('routineShare.customExcluded', { count: shareFallback.excluded })}
                    </AppText>
                  ) : null}
                </Card>
              ) : null}
            </View>
          ) : null}

          {draft.id ? <Button label={t('routines.delete')} variant="danger" icon="trash-outline" onPress={() => void onDelete()} /> : null}
        </>
      )}
    </StackScreen>
  );
}
