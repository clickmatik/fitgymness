import type { TFunction } from 'i18next';

import { exerciseName } from '@/features/exercises/domain/catalog';
import type { Exercise } from '@/features/exercises/domain/types';

import { encodeShareCode } from '../domain/shareCode';
import type { RoutineDraft } from '../domain/types';

/**
 * Readable routine summary + import code, ready for the system share sheet. The code
 * leaves out the user's own custom exercises (another device cannot resolve them); the
 * readable list still names them.
 */
export function buildShareMessage(
  routine: Pick<RoutineDraft, 'name' | 'exercises'>,
  deps: { t: TFunction; language: string; lookup: (id: string) => Exercise | undefined },
): { message: string; code: string; excluded: number } {
  const { t, language, lookup } = deps;
  const { code, excluded } = encodeShareCode(routine, (id) => {
    const e = lookup(id);
    return !!e && !e.custom;
  });
  const lines = routine.exercises.map((ex, i) => {
    const e = lookup(ex.exerciseId);
    const name = e ? exerciseName(e, language) : ex.exerciseId;
    const reps =
      ex.repMin != null && ex.repMax != null && ex.repMin !== ex.repMax
        ? t('routineShare.setsRange', { sets: ex.targetSets, min: ex.repMin, max: ex.repMax })
        : ex.repMin != null || ex.repMax != null
          ? t('routineShare.setsReps', { sets: ex.targetSets, reps: ex.repMin ?? ex.repMax })
          : t('routineShare.sets', { count: ex.targetSets });
    return `${i + 1}. ${name}: ${reps}${ex.supersetId ? ` (${t('routineShare.superset')})` : ''}`;
  });
  const message = [t('routineShare.header', { name: routine.name }), ...lines, '', t('routineShare.codeIntro'), code].join('\n');
  return { message, code, excluded };
}
