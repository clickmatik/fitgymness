/**
 * "Repetir este entreno" — start a new workout from a finished one (session 82). Pure.
 * Copies what was actually done: the completed sets (type, weight, reps, time, distance, side),
 * in order, with the same supersets. Nothing is marked as done; RIR/RPE start empty.
 */
import type { WorkoutSession, WorkoutSet } from './types';

export type RepeatSet = Pick<WorkoutSet, 'setType' | 'weightKg' | 'reps' | 'durationSeconds' | 'distanceMeters' | 'side'>;

export interface RepeatExercise {
  exerciseId: string;
  supersetId: string | null;
  sets: RepeatSet[];
}

export function repeatPlan(session: Pick<WorkoutSession, 'exercises'>): RepeatExercise[] {
  const out: RepeatExercise[] = [];
  for (const we of [...session.exercises].sort((a, b) => a.position - b.position)) {
    const done = we.sets.filter((s) => s.completed).sort((a, b) => a.position - b.position);
    if (done.length === 0) continue;
    out.push({
      exerciseId: we.exerciseId,
      supersetId: we.supersetId,
      sets: done.map((s) => ({ setType: s.setType, weightKg: s.weightKg, reps: s.reps, durationSeconds: s.durationSeconds, distanceMeters: s.distanceMeters, side: s.side })),
    });
  }
  // A superset left with a single exercise is no longer a superset.
  const sizes = new Map<string, number>();
  for (const e of out) if (e.supersetId) sizes.set(e.supersetId, (sizes.get(e.supersetId) ?? 0) + 1);
  return out.map((e) => (e.supersetId && (sizes.get(e.supersetId) ?? 0) < 2 ? { ...e, supersetId: null } : e));
}
