import { useEffect, useState } from 'react';

import type { TrainedExerciseRow } from '../data/workoutRepository';
import { buildProgressPoints, type ExerciseProgressPoint } from '../domain/progress';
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

export function useExerciseProgress(exerciseId: string | undefined): { points: ExerciseProgressPoint[]; loading: boolean } {
  const history = useWorkoutStore((s) => s.history);
  const [state, setState] = useState<{ points: ExerciseProgressPoint[]; loading: boolean }>({ points: [], loading: true });
  useEffect(() => {
    if (!exerciseId) return;
    let cancelled = false;
    void getWorkoutRepository()
      .then((repo) => repo.getExerciseProgressSets(exerciseId))
      .then((sets) => !cancelled && setState({ points: buildProgressPoints(sets), loading: false }))
      .catch(() => !cancelled && setState({ points: [], loading: false }));
    return () => {
      cancelled = true;
    };
  }, [exerciseId, history]);
  return state;
}
