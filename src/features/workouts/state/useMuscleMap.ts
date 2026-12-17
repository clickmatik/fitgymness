import { useEffect, useState } from 'react';

import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';

import { computeMuscleMap, type MuscleMap } from '../domain/muscleMap';
import { getWorkoutRepository, useWorkoutStore } from './workoutStore';

export interface MuscleMapState {
  map: MuscleMap | null;
  loading: boolean;
  error: boolean;
}

/**
 * Muscle map from local data. Reads every completed workout (the last date of a muscle may be
 * older than the period) and recomputes when history, custom exercises or the options change.
 */
export function useMuscleMap(weeks: number, includeSecondary: boolean): MuscleMapState {
  const history = useWorkoutStore((s) => s.history);
  const getExercise = useExerciseLookup();
  const [state, setState] = useState<MuscleMapState>({ map: null, loading: true, error: false });
  useEffect(() => {
    let cancelled = false;
    const now = new Date();
    void getWorkoutRepository()
      .then((repo) => repo.getStatsData(null))
      .then(({ sessions, sets }) => {
        const map = computeMuscleMap({
          sessions,
          sets,
          weeks,
          includeSecondary,
          now,
          musclesOf: (id) => {
            const e = getExercise(id);
            return e ? { primary: e.primaryMuscles, secondary: e.secondaryMuscles } : null;
          },
        });
        if (!cancelled) setState({ map, loading: false, error: false });
      })
      .catch(() => !cancelled && setState({ map: null, loading: false, error: true }));
    return () => {
      cancelled = true;
    };
  }, [history, getExercise, weeks, includeSecondary]);
  return state;
}
