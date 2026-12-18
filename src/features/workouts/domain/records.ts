import type { TrackingType } from '@/features/exercises/domain/types';

import { detectFirstMarks, detectPersonalRecords, estimateOneRepMax, isCountedSet, type PersonalRecord } from './calculations';
import type { ProgressSetInput } from './progress';
import type { HistoricalSet } from './types';

/**
 * Personal records are DERIVED from completed sets, never stored: editing or
 * deleting a workout (on any device, after sync) changes them automatically.
 * The rules are exactly those used at the end of a workout (detectPersonalRecords).
 */

export interface DatedRecord extends PersonalRecord {
  sessionId: string;
  /** Start time of the session in which the record was set (ISO). */
  date: string;
}

function groupBySession(sets: readonly ProgressSetInput[]): { sessionId: string; date: string; sets: ProgressSetInput[] }[] {
  const out: { sessionId: string; date: string; sets: ProgressSetInput[] }[] = [];
  const index = new Map<string, number>();
  const ordered = [...sets].sort((a, b) => (a.sessionStartedAt < b.sessionStartedAt ? -1 : a.sessionStartedAt > b.sessionStartedAt ? 1 : a.sessionId.localeCompare(b.sessionId)));
  for (const s of ordered) {
    let i = index.get(s.sessionId);
    if (i == null) {
      i = out.push({ sessionId: s.sessionId, date: s.sessionStartedAt, sets: [] }) - 1;
      index.set(s.sessionId, i);
    }
    (out[i] as { sets: ProgressSetInput[] }).sets.push(s);
  }
  return out;
}

/** Every record an exercise has had (its first mark included), oldest first, replaying its sessions in order. */
export function recordTimeline(exerciseId: string, tracking: TrackingType, sets: readonly ProgressSetInput[]): DatedRecord[] {
  const sessions = groupBySession(sets);
  const history: HistoricalSet[] = [];
  const out: DatedRecord[] = [];
  for (const session of sessions) {
    const current = session.sets.map((s) => ({ setType: s.setType, completed: true, weightKg: s.weightKg, reps: s.reps, durationSeconds: s.durationSeconds }));
    for (const r of [...detectPersonalRecords(exerciseId, tracking, current, history), ...detectFirstMarks(exerciseId, tracking, current, history)]) {
      out.push({ ...r, sessionId: session.sessionId, date: session.date });
    }
    for (const s of session.sets) {
      history.push({ sessionId: s.sessionId, exerciseId, setType: s.setType, weightKg: s.weightKg, reps: s.reps, durationSeconds: s.durationSeconds, completedAt: null });
    }
  }
  return out;
}

export type BestType = 'max_weight' | 'estimated_1rm' | 'max_reps' | 'max_duration';

export interface PersonalBest {
  type: BestType;
  value: number;
  /** Reps of the set that set the best (max_weight, estimated_1rm). */
  reps: number | null;
  /** Weight used for the estimate (estimated_1rm). */
  weightKg: number | null;
  sessionId: string;
  date: string;
}

/**
 * Current bests for one exercise (the first session that reached the value wins ties).
 * Distance-based exercises have none yet: distance records come with pace work.
 */
export function personalBests(tracking: TrackingType, sets: readonly ProgressSetInput[]): PersonalBest[] {
  const ordered = groupBySession(sets).flatMap((g) => g.sets.filter((s) => isCountedSet({ setType: s.setType, completed: true })));
  const better = (cur: PersonalBest | null, next: PersonalBest) => (!cur || next.value > cur.value + 1e-9 ? next : cur);
  let maxWeight: PersonalBest | null = null;
  let e1rm: PersonalBest | null = null;
  let maxReps: PersonalBest | null = null;
  let maxDuration: PersonalBest | null = null;
  for (const s of ordered) {
    const base = { sessionId: s.sessionId, date: s.sessionStartedAt };
    if (tracking === 'weight_reps' && s.weightKg != null && s.weightKg > 0 && s.reps != null && s.reps > 0) {
      maxWeight = better(maxWeight, { type: 'max_weight', value: s.weightKg, reps: s.reps, weightKg: null, ...base });
      const est = estimateOneRepMax(s.weightKg, s.reps);
      if (est != null) e1rm = better(e1rm, { type: 'estimated_1rm', value: Math.round(est * 100) / 100, reps: s.reps, weightKg: s.weightKg, ...base });
    }
    if (tracking === 'bodyweight_reps' && s.reps != null && s.reps > 0) maxReps = better(maxReps, { type: 'max_reps', value: s.reps, reps: null, weightKg: null, ...base });
    if (tracking === 'duration' && s.durationSeconds != null && s.durationSeconds > 0) {
      maxDuration = better(maxDuration, { type: 'max_duration', value: s.durationSeconds, reps: null, weightKg: null, ...base });
    }
  }
  return [maxWeight, e1rm, maxReps, maxDuration].filter((b): b is PersonalBest => b != null);
}

export interface ExerciseSets {
  exerciseId: string;
  /** Unknown exercises (e.g. not yet loaded) are skipped rather than guessed. */
  tracking: TrackingType | null;
  sets: readonly ProgressSetInput[];
}

const TYPE_ORDER: Record<PersonalRecord['type'], number> = { max_weight: 0, estimated_1rm: 1, reps_at_weight: 2, max_reps: 3, max_duration: 4 };

/** The latest records across all exercises, newest first. */
export function recentRecords(exercises: readonly ExerciseSets[], limit = 10): DatedRecord[] {
  const all = exercises.flatMap((e) => (e.tracking ? recordTimeline(e.exerciseId, e.tracking, e.sets) : []));
  all.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.exerciseId.localeCompare(b.exerciseId) || TYPE_ORDER[a.type] - TYPE_ORDER[b.type]));
  return all.slice(0, limit);
}
