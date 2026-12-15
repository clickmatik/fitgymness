import { useEffect, useState } from 'react';

import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';

import { computeStats, periodStart, type StatsPeriod, type TrainingStats } from '../domain/stats';
import { getWorkoutRepository, useWorkoutStore } from './workoutStore';

export interface TrainingStatsState {
  stats: TrainingStats | null;
  loading: boolean;
  error: boolean;
}

/**
 * Statistics for the period from local data. Recomputed whenever workout
 * history changes (finish, edit, delete, sync pull) or custom exercises do.
 */
export function useTrainingStats(period: StatsPeriod): TrainingStatsState {
  const history = useWorkoutStore((s) => s.history);
  const getExercise = useExerciseLookup();
  const [state, setState] = useState<TrainingStatsState>({ stats: null, loading: true, error: false });
  useEffect(() => {
    let cancelled = false;
    const now = new Date();
    const start = periodStart(period, now);
    void getWorkoutRepository()
      .then((repo) => repo.getStatsData(start ? start.toISOString() : null))
      .then(({ sessions, sets }) => {
        const stats = computeStats({ sessions, sets, period, now, primaryMusclesOf: (id) => getExercise(id)?.primaryMuscles ?? null });
        if (!cancelled) setState({ stats, loading: false, error: false });
      })
      .catch(() => !cancelled && setState({ stats: null, loading: false, error: true }));
    return () => {
      cancelled = true;
    };
  }, [history, getExercise, period]);
  return state;
}
