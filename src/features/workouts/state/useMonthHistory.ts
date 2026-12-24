import { useEffect, useState } from 'react';

import { monthBounds, type MonthKey } from '../domain/calendar';
import type { SessionSummaryRow } from '../data/workoutRepository';
import { getWorkoutRepository, useWorkoutStore } from './workoutStore';

export interface MonthHistoryState {
  key: string;
  sessions: SessionSummaryRow[];
  loading: boolean;
  error: boolean;
}

/** Completed workouts of one month; reloads when the history changes (finish, edit, delete, sync). */
export function useMonthHistory(month: MonthKey): MonthHistoryState {
  const history = useWorkoutStore((s) => s.history);
  const key = `${month.year}-${month.month}`;
  const [state, setState] = useState<MonthHistoryState>({ key: '', sessions: [], loading: true, error: false });
  useEffect(() => {
    let cancelled = false;
    const loadKey = `${month.year}-${month.month}`;
    const { fromIso, toIso } = monthBounds({ year: month.year, month: month.month });
    void getWorkoutRepository()
      .then((repo) => repo.listCompletedSessionsBetween(fromIso, toIso))
      .then((sessions) => {
        if (!cancelled) setState({ key: loadKey, sessions, loading: false, error: false });
      })
      .catch(() => {
        if (!cancelled) setState({ key: loadKey, sessions: [], loading: false, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [month.year, month.month, history]);
  return state.key === key ? state : { key, sessions: [], loading: true, error: false };
}
