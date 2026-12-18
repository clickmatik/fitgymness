import type { HistoricalSet, SetType, WorkoutSession, WorkoutSet } from './types';

/** Set types that count toward training volume and records. Warm-ups never do. */
const COUNTED_SET_TYPES: readonly SetType[] = ['working', 'drop', 'failure'];

export function isCountedSet(set: Pick<WorkoutSet, 'setType' | 'completed'>): boolean {
  return set.completed && COUNTED_SET_TYPES.includes(set.setType);
}

/** Volume load in kg (weight × reps) of one set. 0 for uncounted or incomplete data. */
export function setVolumeKg(set: WorkoutSet): number {
  if (!isCountedSet(set) || set.weightKg == null || set.reps == null) return 0;
  return set.weightKg * set.reps;
}

export function sessionVolumeKg(session: WorkoutSession): number {
  return session.exercises.reduce(
    (sum, ex) => sum + ex.sets.reduce((s, set) => s + setVolumeKg(set), 0),
    0,
  );
}

export function completedSetCount(session: WorkoutSession): number {
  return session.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => isCountedSet(s)).length,
    0,
  );
}

/** Max reps for which an e1RM estimate is shown (accuracy degrades beyond). */
export const E1RM_MAX_REPS = 12;

/**
 * Estimated one-repetition maximum using the Epley formula: w × (1 + reps/30).
 * Returns null outside 1..E1RM_MAX_REPS reps or for non-positive weight.
 * A single rep returns the lifted weight itself.
 */
export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (!(weightKg > 0) || !Number.isInteger(reps) || reps < 1 || reps > E1RM_MAX_REPS) return null;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

/** Weights are compared with a tolerance so kg↔lb round trips don't create false records. */
export const WEIGHT_EPSILON_KG = 0.01;

export type RecordType = 'max_weight' | 'reps_at_weight' | 'estimated_1rm' | 'max_reps' | 'max_duration';

export interface PersonalRecord {
  exerciseId: string;
  type: RecordType;
  /** Weight (kg) the record refers to, when relevant. */
  weightKg: number | null;
  previousValue: number;
  newValue: number;
  /** Positive improvement in the record's own unit (kg, reps or seconds). 0 for a first mark. */
  delta: number;
  /** First time the exercise is logged: the mark is the starting point (previousValue/delta are 0). */
  firstTime?: boolean;
}

interface CandidateSet {
  setType: SetType;
  completed: boolean;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
}

function counted<T extends CandidateSet>(sets: readonly T[]): T[] {
  return sets.filter((s) => isCountedSet(s));
}

function maxOf(values: number[]): number | null {
  return values.length === 0 ? null : Math.max(...values);
}

/**
 * Detects personal records for ONE exercise by comparing the current session's
 * completed sets against completed historical sets (previous sessions only).
 *
 * Rules (deterministic, see FITGYMNESS_MASTER §5.3/§5.9):
 * - Warm-ups and incomplete sets never count.
 * - With no history, nothing is beaten: the first session sets the baseline
 *   (shown as a "first mark" by detectFirstMarks).
 * - Weighted exercises: max weight, more reps at the same-or-heavier weight
 *   already lifted, and estimated 1RM (≤12 reps). At most one record per type.
 * - Bodyweight exercises: max reps. Duration exercises: max duration.
 */
export function detectPersonalRecords(
  exerciseId: string,
  tracking: 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration',
  currentSets: readonly CandidateSet[],
  history: readonly HistoricalSet[],
): PersonalRecord[] {
  const now = counted(currentSets.map((s) => ({ ...s })));
  const past = history.filter((h) => h.exerciseId === exerciseId && COUNTED_SET_TYPES.includes(h.setType));
  if (now.length === 0 || past.length === 0) return [];

  const records: PersonalRecord[] = [];

  if (tracking === 'weight_reps') {
    const nowWeighted = now.filter((s) => s.weightKg != null && s.weightKg > 0 && s.reps != null && s.reps > 0);
    const pastWeighted = past.filter((s) => s.weightKg != null && s.weightKg > 0 && s.reps != null && s.reps > 0);
    if (nowWeighted.length === 0 || pastWeighted.length === 0) return [];

    // 1) Heaviest weight lifted for at least one rep.
    const prevMax = maxOf(pastWeighted.map((s) => s.weightKg as number)) as number;
    const curMax = maxOf(nowWeighted.map((s) => s.weightKg as number)) as number;
    if (curMax > prevMax + WEIGHT_EPSILON_KG) {
      records.push({ exerciseId, type: 'max_weight', weightKg: curMax, previousValue: prevMax, newValue: curMax, delta: round2(curMax - prevMax) });
    }

    // 2) More reps at a weight already lifted before (only when not already a new max weight at that load).
    let bestRepsRecord: PersonalRecord | null = null;
    for (const s of nowWeighted) {
      const w = s.weightKg as number;
      if (w > prevMax + WEIGHT_EPSILON_KG) continue; // covered by max_weight
      const prevRepsAtOrAbove = maxOf(
        pastWeighted.filter((p) => (p.weightKg as number) >= w - WEIGHT_EPSILON_KG).map((p) => p.reps as number),
      );
      if (prevRepsAtOrAbove == null) continue;
      const reps = s.reps as number;
      if (reps > prevRepsAtOrAbove) {
        const delta = reps - prevRepsAtOrAbove;
        if (!bestRepsRecord || w > (bestRepsRecord.weightKg ?? 0) || (w === bestRepsRecord.weightKg && delta > bestRepsRecord.delta)) {
          bestRepsRecord = { exerciseId, type: 'reps_at_weight', weightKg: w, previousValue: prevRepsAtOrAbove, newValue: reps, delta };
        }
      }
    }
    if (bestRepsRecord) records.push(bestRepsRecord);

    // 3) Estimated 1RM.
    const e1rm = (s: { weightKg: number | null; reps: number | null }) =>
      estimateOneRepMax(s.weightKg as number, s.reps as number);
    const prevE = maxOf(pastWeighted.map(e1rm).filter((v): v is number => v != null));
    const curE = maxOf(nowWeighted.map(e1rm).filter((v): v is number => v != null));
    if (prevE != null && curE != null && curE > prevE + WEIGHT_EPSILON_KG) {
      records.push({ exerciseId, type: 'estimated_1rm', weightKg: null, previousValue: round2(prevE), newValue: round2(curE), delta: round2(curE - prevE) });
    }
    return records;
  }

  if (tracking === 'bodyweight_reps') {
    const prev = maxOf(past.map((s) => s.reps ?? 0));
    const cur = maxOf(now.map((s) => s.reps ?? 0));
    if (prev != null && cur != null && prev > 0 && cur > prev) {
      records.push({ exerciseId, type: 'max_reps', weightKg: null, previousValue: prev, newValue: cur, delta: cur - prev });
    }
    return records;
  }

  // duration & distance_duration: longest duration (distance records come with pace work in Phase 4).
  const prev = maxOf(past.map((s) => s.durationSeconds ?? 0));
  const cur = maxOf(now.map((s) => s.durationSeconds ?? 0));
  if (tracking === 'duration' && prev != null && cur != null && prev > 0 && cur > prev) {
    records.push({ exerciseId, type: 'max_duration', weightKg: null, previousValue: prev, newValue: cur, delta: cur - prev });
  }
  return records;
}

/**
 * First marks for ONE exercise: when it has no counted history, the session's best
 * set becomes a "first mark" (heaviest weight, most reps or longest time), so the
 * first workout of an exercise also shows and keeps a record. Distance: none yet.
 */
export function detectFirstMarks(
  exerciseId: string,
  tracking: 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration',
  currentSets: readonly CandidateSet[],
  history: readonly HistoricalSet[],
): PersonalRecord[] {
  if (history.some((h) => h.exerciseId === exerciseId && COUNTED_SET_TYPES.includes(h.setType))) return [];
  const now = counted(currentSets.map((s) => ({ ...s })));
  const first = (type: RecordType, value: number | null, weightKg: number | null = null): PersonalRecord[] =>
    value != null && value > 0 ? [{ exerciseId, type, weightKg, previousValue: 0, newValue: value, delta: 0, firstTime: true }] : [];
  if (tracking === 'weight_reps') {
    return first('max_weight', maxOf(now.filter((s) => s.weightKg != null && s.weightKg > 0 && s.reps != null && s.reps > 0).map((s) => s.weightKg as number)));
  }
  if (tracking === 'bodyweight_reps') return first('max_reps', maxOf(now.map((s) => s.reps ?? 0)));
  if (tracking === 'duration') return first('max_duration', maxOf(now.map((s) => s.durationSeconds ?? 0)));
  return [];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Whether the set has the minimum data required to be marked complete for its tracking type. */
export function canCompleteSet(
  tracking: 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration',
  set: Pick<WorkoutSet, 'weightKg' | 'reps' | 'durationSeconds' | 'distanceMeters'>,
): boolean {
  switch (tracking) {
    case 'weight_reps':
      return set.weightKg != null && set.reps != null && set.reps > 0;
    case 'bodyweight_reps':
      return set.reps != null && set.reps > 0;
    case 'duration':
      return set.durationSeconds != null && set.durationSeconds > 0;
    case 'distance_duration':
      return (set.durationSeconds ?? 0) > 0 || (set.distanceMeters ?? 0) > 0;
  }
}
