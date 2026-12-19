import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText, Button, Card, Icon, StatusBadge } from '@/components/ui';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { useRoutineDraftStore, useRoutineStore } from '@/features/routines/state/routineStore';
import { newId } from '@/lib/id';
import { useTheme } from '@/theme/ThemeProvider';

import { proposalToDraft, proposalToRoutineUpdate, routineToDraft } from '../domain/proposal';
import type { CoachMessage } from '../domain/conversation';
import { useCoachStore } from '../state/coachStore';

const restLabel = (s: number) => (s % 60 === 0 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min` : `${s} s`);

/**
 * A routine the coach proposed, or changes to one of the user's saved routines (`message.target`).
 * Nothing is saved until the user taps Accept / Apply (creates or changes the routine) or Edit
 * (opens the routine editor with it, unsaved). Applied changes can be undone from the card.
 */
export function ProposalCard({ message }: { message: CoachMessage & { proposal: NonNullable<CoachMessage['proposal']> } }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const lookup = useExerciseLookup();
  const save = useRoutineStore((s) => s.save);
  const getRoutine = useRoutineStore((s) => s.get);
  const setStatus = useCoachStore((s) => s.setProposalStatus);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState(false);
  const [undoFailed, setUndoFailed] = useState(false);
  const p = message.proposal;
  const target = message.target;
  // Texts that differ for changes to a saved routine.
  const k = (key: string) => (target && !missing ? `coach.proposal.changes.${key}` : `coach.proposal.${key}`);
  const status = message.proposalStatus ?? 'pending';
  const lang = i18n.language?.startsWith('en') ? 'en' : 'es';

  /** The saved routine this proposal changes; null when it was deleted (then it becomes a new routine). */
  const currentTarget = async () => {
    if (!target || missing) return null;
    const current = await getRoutine(target.routineId).catch(() => null);
    if (!current) setMissing(true);
    return current;
  };

  const accept = async () => {
    setSaving(true);
    setFailed(false);
    const current = await currentTarget();
    if (target && !missing && !current) return setSaving(false);
    const draft = current ? proposalToRoutineUpdate(p, current, newId) : proposalToDraft(p, newId);
    const id = await save(draft).catch(() => null);
    setSaving(false);
    if (!id) return setFailed(true);
    setStatus(message.id, 'accepted', { routineId: id, previousRoutine: current ? routineToDraft(current) : null });
  };

  const edit = async () => {
    const current = await currentTarget();
    if (target && !missing && !current) return;
    useRoutineDraftStore.getState().loadDraft(current ? proposalToRoutineUpdate(p, current, newId) : proposalToDraft(p, newId));
    setStatus(message.id, 'edited');
    router.push({ pathname: '/routine/edit', params: current ? { id: current.id, prefilled: '1' } : { prefilled: '1' } });
  };

  /** Puts the routine back as it was before the changes. */
  const undoApply = async () => {
    if (!message.previousRoutine) return;
    setSaving(true);
    setUndoFailed(false);
    const id = await save(message.previousRoutine).catch(() => null);
    setSaving(false);
    if (!id) return setUndoFailed(true);
    setStatus(message.id, 'pending', { previousRoutine: null });
  };

  return (
    <Card variant="inset" style={{ gap: spacing.md, alignSelf: 'stretch' }} accessibilityLabel={t(k('label'), { name: target?.name ?? p.name })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name={target ? 'swap-horizontal-outline' : 'barbell-outline'} color={colors.accentText} size={20} />
        <AppText variant="heading" style={{ flex: 1 }}>
          {target ? t('coach.proposal.changes.title', { name: target.name }) : p.name}
        </AppText>
      </View>
      {target && status === 'pending' ? (
        <AppText variant="caption" tone="secondary">
          {missing ? t('coach.proposal.changes.missing') : t('coach.proposal.changes.explain')}
        </AppText>
      ) : null}
      {message.simulated ? <StatusBadge kind="sample" label={t('coach.proposal.simulated')} /> : null}
      {p.notes ? (
        <AppText variant="caption" tone="secondary">
          {p.notes}
        </AppText>
      ) : null}
      <View style={{ gap: spacing.sm }}>
        {p.exercises.map((e, i) => {
          const name = lookup(e.exerciseId)?.name[lang] ?? e.exerciseId;
          const reps = e.repMin != null ? (e.repMin === e.repMax ? `${e.repMin}` : `${e.repMin}–${e.repMax}`) : null;
          const detail = [reps ? t('coach.proposal.setsReps', { sets: e.sets, reps }) : t('coach.proposal.sets', { count: e.sets }), e.restSeconds != null ? t('coach.proposal.rest', { rest: restLabel(e.restSeconds) }) : null].filter(Boolean).join(' · ');
          return (
            <View key={`${e.exerciseId}-${i}`} style={{ gap: 2 }}>
              <AppText variant="bodyStrong">{`${i + 1}. ${name}`}</AppText>
              <AppText variant="caption" tone="secondary">
                {detail}
                {e.notes ? ` · ${e.notes}` : ''}
              </AppText>
            </View>
          );
        })}
      </View>
      {status === 'pending' ? (
        <View style={{ gap: spacing.sm }}>
          {failed ? (
            <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
              {t(target && !missing ? 'coach.proposal.changes.applyFailed' : 'coach.proposal.saveFailed')}
            </AppText>
          ) : null}
          <Button
            label={t(target && !missing ? 'coach.proposal.changes.apply' : missing ? 'coach.proposal.changes.saveAsNew' : 'coach.proposal.accept')}
            icon="checkmark"
            loading={saving}
            onPress={() => void accept()}
            fullWidth
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label={t('coach.proposal.edit')} icon="create-outline" variant="secondary" onPress={() => void edit()} fullWidth />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={t('coach.proposal.reject')} icon="close" variant="ghost" onPress={() => setStatus(message.id, 'rejected')} fullWidth />
            </View>
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
          <AppText variant="caption" tone={status === 'rejected' ? 'secondary' : 'accent'}>
            {t(k(`status.${status}`))}
          </AppText>
          {undoFailed ? (
            <AppText variant="caption" tone="danger">
              {t('coach.proposal.changes.undoFailed')}
            </AppText>
          ) : null}
          {status === 'accepted' && message.routineId ? (
            <Button label={t('coach.proposal.open')} icon="open-outline" variant="secondary" onPress={() => router.push({ pathname: '/routine/edit', params: { id: message.routineId } })} />
          ) : null}
          {status === 'accepted' && message.previousRoutine ? (
            <Button label={t('coach.proposal.changes.undo')} icon="arrow-undo-outline" variant="ghost" loading={saving} onPress={() => void undoApply()} />
          ) : null}
          {status === 'rejected' ? <Button label={t('coach.proposal.undo')} variant="ghost" onPress={() => setStatus(message.id, 'pending')} /> : null}
        </View>
      )}
    </Card>
  );
}
