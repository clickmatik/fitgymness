import { supersetBlocks } from '@/features/workouts/domain/supersets';
import type { TrackingType } from '@/features/exercises/domain/types';
import { nextSide } from '@/features/workouts/domain/sides';
import type { SetSide, WorkoutSession, WorkoutSet } from '@/features/workouts/domain/types';

import type { RoutineDraft, RoutineExercise } from './types';

export const MIN_TARGET_SETS = 1;
export const MAX_TARGET_SETS = 10;
export const MIN_REPS = 1;
export const MAX_REPS = 100;
export const REST_OPTIONS = [60, 90, 120, 180] as const;
/** Bounds for a custom rest (same as the database check: 15 s – 10 min). */
export const MIN_REST_SECONDS = 15;
export const MAX_REST_SECONDS = 600;

export function isValidRestSeconds(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_REST_SECONDS && value <= MAX_REST_SECONDS;
}

/**
 * Parses a custom rest typed by the user: seconds ("75") or minutes:seconds ("1:30").
 * Returns the seconds, or null when empty, malformed or outside 15 s – 10 min.
 */
export function parseRestInput(text: string): number | null {
  const t = text.trim();
  const mmss = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  const seconds = mmss ? Number(mmss[1]) * 60 + Number(mmss[2]) : /^\d{1,3}$/.test(t) ? Number(t) : NaN;
  return isValidRestSeconds(seconds) ? seconds : null;
}
export const ROUTINE_NAME_MAX = 80;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function clampTargetSets(value: number): number {
  return clamp(Math.round(value), MIN_TARGET_SETS, MAX_TARGET_SETS);
}

/** Clamps to 1–100, fills a missing bound from the other one, and orders min ≤ max. */
export function normalizeRepRange(min: number | null, max: number | null): { repMin: number | null; repMax: number | null } {
  const norm = (v: number | null) => (v == null || !Number.isFinite(v) ? null : clamp(Math.round(v), MIN_REPS, MAX_REPS));
  let lo = norm(min);
  let hi = norm(max);
  if (lo == null && hi == null) return { repMin: null, repMax: null };
  lo ??= hi;
  hi ??= lo;
  if ((lo as number) > (hi as number)) [lo, hi] = [hi, lo];
  return { repMin: lo, repMax: hi };
}

export type RoutineDraftError = 'nameRequired' | 'noExercises';

export function validateRoutineDraft(draft: Pick<RoutineDraft, 'name' | 'exercises'>): RoutineDraftError | null {
  if (draft.name.trim().length === 0) return 'nameRequired';
  if (draft.exercises.length === 0) return 'noExercises';
  return null;
}

const COUNTED = new Set(['working', 'drop', 'failure']);

/**
 * Builds routine exercises from a finished session: one entry per exercise
 * with at least one completed (non warm-up) set. Target sets = sets done;
 * rep range = lowest–highest reps done. Ids/positions are assigned by `newId`.
 */
export function routineExercisesFromSession(session: WorkoutSession, newId: () => string): RoutineExercise[] {
  const out: RoutineExercise[] = [];
  // Only real supersets of the session carry over (a stale group id on a lone exercise must
  // not join a neighbour once skipped exercises are left out).
  const inSuperset = new Set(
    supersetBlocks(session.exercises).flatMap((b) => (b.supersetId == null ? [] : b.items.map((i) => i.id))),
  );
  for (const ex of session.exercises) {
    const done = ex.sets.filter((s) => s.completed && COUNTED.has(s.setType));
    if (done.length === 0) continue;
    const reps = done.map((s) => s.reps).filter((r): r is number => r != null && r > 0);
    const range = reps.length > 0 ? normalizeRepRange(Math.min(...reps), Math.max(...reps)) : { repMin: null, repMax: null };
    out.push({
      id: newId(),
      exerciseId: ex.exerciseId,
      position: out.length,
      targetSets: clampTargetSets(done.length),
      ...range,
      restSeconds: null,
      notes: '',
      supersetId: inSuperset.has(ex.id) ? ex.supersetId : null,
    });
  }
  return out;
}

export interface PlannedSet {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  side: SetSide | null;
}

/**
 * Pre-fills the sets of a routine exercise from what the user did last time
 * (same set position, then the last working set). Reps fall back to the bottom
 * of the target range. Nothing is invented: unknown values stay null.
 */
export function planSets(target: RoutineExercise, previous: WorkoutSet[], tracking: TrackingType): PlannedSet[] {
  const working = previous.filter((s) => s.setType !== 'warmup');
  const usesReps = tracking === 'weight_reps' || tracking === 'bodyweight_reps';
  const out: PlannedSet[] = [];
  for (let i = 0; i < target.targetSets; i++) {
    const ref = working[i] ?? working[working.length - 1];
    out.push({
      weightKg: tracking === 'weight_reps' ? (ref?.weightKg ?? null) : null,
      reps: usesReps ? (ref?.reps ?? target.repMin ?? null) : null,
      durationSeconds: ref?.durationSeconds ?? null,
      distanceMeters: ref?.distanceMeters ?? null,
      // Same side as last time at this position; beyond that, keep alternating.
      side: working[i] ? (working[i]?.side ?? null) : nextSide(out[i - 1]?.side),
    });
  }
  return out;
}

/** Renumbers positions after a reorder/removal. */
export function reindex(exercises: RoutineExercise[]): RoutineExercise[] {
  return exercises.map((e, i) => (e.position === i ? e : { ...e, position: i }));
}

export function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;
  const copy = list.slice();
  [copy[index], copy[target]] = [copy[target] as T, copy[index] as T];
  return copy;
}
