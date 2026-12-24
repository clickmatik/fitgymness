/**
 * "Tengo poco tiempo" — fit the rest of an active workout into the minutes left (session 77).
 * Pure. A rough time estimate (fixed work time per set + the planned rest), not a coaching rule:
 * every remaining exercise keeps one working set first, then extra sets are added back in order,
 * round by round, while they fit. Completed sets are never touched.
 */
import type { WorkoutExercise } from './types';

/** Assumed time to perform one set (seconds). Rest comes on top. */
export const SET_WORK_SECONDS = 45;
/** Assumed time for a warm-up set, rest included (seconds). */
export const WARMUP_SET_SECONDS = 60;
export const SHORTEN_MINUTES = [15, 20, 30, 45, 60] as const;

export interface ShortenChange {
  workoutExerciseId: string;
  exerciseId: string;
  /** Pending (not completed) sets before and after. */
  before: number;
  after: number;
}

export interface ShortenPlan {
  /** Pending sets to delete. */
  removeSetIds: string[];
  /** Exercises left with no set at all (none completed): removed from the workout. */
  removeExerciseIds: string[];
  /** Only exercises whose pending sets change. */
  changes: ShortenChange[];
  /** Estimated minutes for the pending sets before / after (rounded up). */
  minutesBefore: number;
  minutesAfter: number;
}

/** Seconds a pending set is estimated to take. */
function setCost(warmup: boolean, restSeconds: number): number {
  return warmup ? WARMUP_SET_SECONDS : SET_WORK_SECONDS + Math.max(0, restSeconds);
}

/** Pending sets per exercise: warm-ups (kept with the first working set) and the rest. */
function pendingOf(wex: Pick<WorkoutExercise, 'sets'>) {
  const pending = wex.sets.filter((s) => !s.completed);
  const warmups = pending.filter((s) => s.setType === 'warmup');
  const work = pending.filter((s) => s.setType !== 'warmup');
  // Only warm-ups planned: treat them as the work.
  return work.length === 0 ? { warmups: [], work: warmups, workIsWarmup: true } : { warmups, work, workIsWarmup: false };
}

/**
 * Plans which pending sets to drop so the rest fits in `minutes`.
 * `restFor(exerciseId)` gives the planned rest after a set (routine target or the user's default).
 */
export function shortenPlan(
  exercises: readonly Pick<WorkoutExercise, 'id' | 'exerciseId' | 'sets'>[],
  minutes: number,
  restFor: (exerciseId: string) => number,
): ShortenPlan {
  const budget = Math.max(0, minutes) * 60;
  const items = exercises.map((wex) => ({ wex, rest: restFor(wex.exerciseId), ...pendingOf(wex), keep: new Set<string>() }));

  let total = 0;
  for (const it of items) {
    total += it.warmups.length * setCost(true, it.rest) + it.work.length * setCost(it.workIsWarmup, it.rest);
  }

  let used = 0;
  const rounds = Math.max(0, ...items.map((it) => it.work.length));
  for (let r = 0; r < rounds; r++) {
    for (const it of items) {
      const set = it.work[r];
      if (!set) continue;
      // Round 1 brings the exercise's warm-ups with its first working set.
      const cost = setCost(it.workIsWarmup, it.rest) + (r === 0 ? it.warmups.length * setCost(true, it.rest) : 0);
      // Sets are kept in order: no third set without the second.
      if (r > 0 && !it.keep.has(it.work[r - 1]?.id ?? '')) continue;
      if (used + cost > budget) continue;
      used += cost;
      it.keep.add(set.id);
      if (r === 0) for (const w of it.warmups) it.keep.add(w.id);
    }
  }

  const removeSetIds: string[] = [];
  const removeExerciseIds: string[] = [];
  const changes: ShortenChange[] = [];
  for (const it of items) {
    const pending = [...it.warmups, ...it.work];
    const dropped = pending.filter((s) => !it.keep.has(s.id));
    if (dropped.length === 0) continue;
    removeSetIds.push(...dropped.map((s) => s.id));
    changes.push({ workoutExerciseId: it.wex.id, exerciseId: it.wex.exerciseId, before: pending.length, after: pending.length - dropped.length });
    if (dropped.length === it.wex.sets.length) removeExerciseIds.push(it.wex.id);
  }
  return { removeSetIds, removeExerciseIds, changes, minutesBefore: Math.ceil(total / 60), minutesAfter: Math.ceil(used / 60) };
}

/** True when there is at least one pending set to plan. */
export function canShorten(exercises: readonly Pick<WorkoutExercise, 'sets'>[]): boolean {
  return exercises.some((e) => e.sets.some((s) => !s.completed));
}
