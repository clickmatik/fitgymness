/**
 * Swap an exercise during a workout (busy machine, missing equipment, discomfort) — session 75.
 * Pure. Options come from the catalog classification (same main muscle and movement), so this is
 * a like-for-like stand-in, not a coaching recommendation.
 */
import { alternativesFor } from '@/features/exercises/domain/catalog';
import type { Equipment, Exercise } from '@/features/exercises/domain/types';

import type { WorkoutExercise } from './types';

export interface SwapOption {
  exercise: Exercise;
  /** False when the user declared their equipment and this needs something else. */
  fitsMyEquipment: boolean;
  /** Logged differently (e.g. time instead of weight × reps): the planned sets start empty. */
  differentTracking: boolean;
  /** In the user's "avoid" list (shown last). */
  avoided: boolean;
}

export const SWAP_OPTIONS_MAX = 8;

/** Only before any set is done: a swap must never rewrite what was already logged. */
export function canSwap(wex: Pick<WorkoutExercise, 'sets'>): boolean {
  return !wex.sets.some((s) => s.completed);
}

export function swapOptions(
  current: Exercise,
  library: readonly Exercise[],
  myEquipment: ReadonlySet<Equipment> | null,
  avoided: ReadonlySet<string>,
  onlyMine: boolean,
): SwapOption[] {
  const fits = (e: Exercise) => myEquipment == null || myEquipment.has(e.equipment);
  const pool = onlyMine ? library.filter(fits) : library;
  return alternativesFor(current, pool, SWAP_OPTIONS_MAX, avoided).map((exercise) => ({
    exercise,
    fitsMyEquipment: fits(exercise),
    differentTracking: exercise.tracking !== current.tracking,
    avoided: avoided.has(exercise.id),
  }));
}
