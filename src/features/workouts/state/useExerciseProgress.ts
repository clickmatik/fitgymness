import { useEffect, useState } from 'react';

import type { TrainedExerciseRow } from '../data/workoutRepository';
import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';

import { buildProgressPoints, type ExerciseProgressPoint, type ProgressSetInput } from '../domain/progress';
import { recentRecords, type DatedRecord } from '../domain/records';
import { getWorkoutRepository, useWorkoutStore } from './workoutStore';

/**
 * Local-only reads for progress screens. Re-run whenever workout history
 * changes (a workout finished, or sync pulled sessions from another device).
 */
export function useTrainedExercises(): { rows: TrainedExerciseRow[]; loading: boolean } {
  const history = useWorkoutStore((s) => s.history);
  const [state, setState] = useState<{ rows: TrainedExerciseRow[]; loading: boolean }>({ rows: [], loading: true });
  useEffect(() => {
    let cancelled = false;
    void getWorkoutRepository()
      .then((repo) => repo.listTrainedExercises())
      .then((rows) => !cancelled && setState({ rows, loading: false }))
      .catch(() => !cancelled && setState({ rows: [], loading: false }));
    return () => {
      cancelled = true;
    };
  }, [history]);
  return state;
}

export interface ExerciseProgressState {
  points: ExerciseProgressPoint[];
  /** The raw completed sets, oldest first (records are derived from them). */
  sets: ProgressSetInput[];
  loading: boolean;
}

export function useExerciseProgress(exerciseId: string | undefined): ExerciseProgressState {
  const history = useWorkoutStore((s) => s.history);
  const [state, setState] = useState<ExerciseProgressState>({ points: [], sets: [], loading: true });
  useEffect(() => {
    if (!exerciseId) return;
    let cancelled = false;
    void getWorkoutRepository()
      .then((repo) => repo.getExerciseProgressSets(exerciseId))
      .then((sets) => !cancelled && setState({ points: buildProgressPoints(sets), sets, loading: false }))
      .catch(() => !cancelled && setState({ points: [], sets: [], loading: false }));
    return () => {
      cancelled = true;
    };
  }, [exerciseId, history]);
  return state;
}

/** Latest personal records across every exercise, derived from local completed sets. */
export function useRecentRecords(limit = 5): { records: DatedRecord[]; loading: boolean; error: boolean } {
  const history = useWorkoutStore((s) => s.history);
  const getExercise = useExerciseLookup();
  const [state, setState] = useState<{ records: DatedRecord[]; loading: boolean; error: boolean }>({ records: [], loading: true, error: false });
  useEffect(() => {
    let cancelled = false;
    void getWorkoutRepository()
      .then((repo) => repo.getAllProgressSets())
      .then((rows) => {
        const byExercise = new Map<string, ProgressSetInput[]>();
        for (const r of rows) {
          const list = byExercise.get(r.exerciseId);
          if (list) list.push(r);
          else byExercise.set(r.exerciseId, [r]);
        }
        const input = [...byExercise].map(([exerciseId, sets]) => ({ exerciseId, tracking: getExercise(exerciseId)?.tracking ?? null, sets }));
        if (!cancelled) setState({ records: recentRecords(input, limit), loading: false, error: false });
      })
      .catch(() => !cancelled && setState({ records: [], loading: false, error: true }));
    return () => {
      cancelled = true;
    };
  }, [history, getExercise, limit]);
  return state;
}
