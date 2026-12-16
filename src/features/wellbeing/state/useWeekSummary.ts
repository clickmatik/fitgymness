import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getHabitRepository, useHabitStore } from '@/features/habits/state/habitStore';
import { getWaterRepository, useHydrationStore } from '@/features/hydration/state/hydrationStore';
import { addDays, dateFromKey, localDateKey } from '@/features/nutrition/domain/dates';
import { getDiaryRepository } from '@/features/nutrition/state/diaryStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { getSleepRepository, useSleepStore } from '@/features/sleep/state/sleepStore';
import { getWorkoutRepository, useWorkoutStore } from '@/features/workouts/state/workoutStore';

import { weekSummary, type WeekSummary } from '../domain/weekSummary';

export interface WeekSummaryState {
  summary: WeekSummary | null;
  loaded: boolean;
  error: boolean;
}

/**
 * The wellbeing summary of the Monday–Sunday week starting on `weekStart`, from local data.
 * Reloads on focus and after any write to the sources it reads.
 */
export function useWeekSummary(weekStart: string): WeekSummaryState {
  const history = useWorkoutStore((s) => s.history);
  const water = useHydrationStore((s) => s.version);
  const habits = useHabitStore((s) => s.version);
  const sleep = useSleepStore((s) => s.version);
  const waterGoalMl = useProfileStore((s) => s.preferences.waterGoalMl);
  const key = `${weekStart}:${water}:${habits}:${sleep}:${waterGoalMl ?? ''}`;
  const [state, setState] = useState<(WeekSummaryState & { key: string; history: unknown }) | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const weekEnd = addDays(weekStart, 6);
      // Sessions are stored with UTC timestamps; load from a day early and let the domain
      // keep those that started on a local day of this week.
      const since = dateFromKey(addDays(weekStart, -1)).toISOString();
      Promise.all([
        getWorkoutRepository().then((r) => r.getStatsData(since)),
        getDiaryRepository().then((r) => r.datesWithEntries(weekStart, weekEnd)),
        getWaterRepository().then((r) => r.dailyTotals(weekStart, weekEnd)),
        getHabitRepository().then(async (r) => ({ list: await r.list(), done: await r.doneBetween(weekStart, weekEnd) })),
        getSleepRepository().then((r) => r.listBetween(weekStart, weekEnd)),
      ])
        .then(([stats, diaryDays, waterTotals, habitData, nights]) => {
          const summary = weekSummary({
            weekStart,
            today: localDateKey(new Date()),
            sessions: stats.sessions,
            sets: stats.sets,
            diaryDays,
            water: waterTotals,
            waterGoalMl,
            habits: habitData.list,
            habitDone: habitData.done,
            sleep: nights,
          });
          if (!cancelled) setState({ key, history, summary, loaded: true, error: false });
        })
        .catch(() => {
          if (!cancelled) setState({ key, history, summary: null, loaded: true, error: true });
        });
      return () => {
        cancelled = true;
      };
    }, [weekStart, waterGoalMl, key, history]),
  );

  return state && state.key === key && state.history === history ? state : { summary: state?.summary ?? null, loaded: false, error: false };
}
