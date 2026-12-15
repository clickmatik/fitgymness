import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { localDateKey } from '@/features/nutrition/domain/dates';
import { useWorkoutStore } from '@/features/workouts/state/workoutStore';

import { buildWeekPlan, type WeekPlanDay } from '../domain/weekdays';
import { useRoutineStore } from './routineStore';

function dateFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12);
}

/**
 * This week's plan (Monday → Sunday) from the routines' planned weekdays and the
 * completed workouts of the week. Re-checks the date when the screen gains focus,
 * so the plan moves on after midnight without restarting the app.
 */
export function useWeekPlan(): { plan: WeekPlanDay[]; hasPlan: boolean } {
  const routines = useRoutineStore((s) => s.routines);
  const weekSessions = useWorkoutStore((s) => s.weekSessions);
  const refreshHistory = useWorkoutStore((s) => s.refreshHistory);
  const [todayKey, setTodayKey] = useState(() => localDateKey(new Date()));

  useFocusEffect(
    useCallback(() => {
      const key = localDateKey(new Date());
      if (key !== todayKey) {
        setTodayKey(key);
        void refreshHistory(); // the week's lower bound may have moved
      }
    }, [todayKey, refreshHistory]),
  );

  return useMemo(() => {
    const plan = buildWeekPlan(routines, weekSessions, dateFromKey(todayKey));
    return { plan, hasPlan: routines.some((r) => r.weekdays !== 0) };
  }, [routines, weekSessions, todayKey]);
}
