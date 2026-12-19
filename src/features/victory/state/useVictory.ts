import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useExerciseLookup } from '@/features/exercises/state/customExercisesStore';
import { getHabitRepository, useHabitStore } from '@/features/habits/state/habitStore';
import { getWaterRepository, useHydrationStore } from '@/features/hydration/state/hydrationStore';
import { localDateKey } from '@/features/nutrition/domain/dates';
import { getDiaryRepository } from '@/features/nutrition/state/diaryStore';
import { useProfileStore } from '@/features/onboarding/state/profileStore';
import { getSleepRepository, useSleepStore } from '@/features/sleep/state/sleepStore';
import type { ProgressSetInput } from '@/features/workouts/domain/progress';
import { recentRecords } from '@/features/workouts/domain/records';
import { getWorkoutRepository, useWorkoutStore } from '@/features/workouts/state/workoutStore';

import { qualifyingSessions, type VictoryInput } from '../domain/achievements';
import { dayStreak, type DayStreak } from '../domain/streak';
import { usePauseStore } from './pauseStore';
import { computeVictory, victoryGain, type Victory, type VictoryGain } from '../domain/powerLevel';

const ALL_FROM = '0000-01-01';
const ALL_TO = '9999-12-31';

export interface VictoryState {
  victory: Victory | null;
  /** What the workout `sessionId` added (only when a session id was given). */
  gain: VictoryGain | null;
  /** Day streak (rest days inside the allowance count). */
  streak: DayStreak | null;
  loaded: boolean;
  error: boolean;
}

type Lookup = ReturnType<typeof useExerciseLookup>;

/** Every record across exercises, rebuilt from completed sets (optionally without one workout). */
function allRecords(rows: readonly (ProgressSetInput & { exerciseId: string })[], getExercise: Lookup, excludeSessionId?: string) {
  const byExercise = new Map<string, ProgressSetInput[]>();
  for (const r of rows) {
    if (r.sessionId === excludeSessionId) continue;
    const list = byExercise.get(r.exerciseId);
    if (list) list.push(r);
    else byExercise.set(r.exerciseId, [r]);
  }
  const input = [...byExercise].map(([exerciseId, sets]) => ({ exerciseId, tracking: getExercise(exerciseId)?.tracking ?? null, sets }));
  return recentRecords(input, Number.MAX_SAFE_INTEGER);
}

/**
 * Achievements and Power Level from everything logged on this device (local data only).
 * Reloads on focus and after workouts, water, habits or sleep change.
 */
export function useVictory(sessionId?: string): VictoryState {
  const history = useWorkoutStore((s) => s.history);
  const water = useHydrationStore((s) => s.version);
  const habits = useHabitStore((s) => s.version);
  const sleep = useSleepStore((s) => s.version);
  const getExercise = useExerciseLookup();
  const weeklyDays = useProfileStore((s) => s.preferences.weeklyDays);
  const pauses = usePauseStore((s) => s.pauses);
  const [state, setState] = useState<VictoryState>({ victory: null, gain: null, streak: null, loaded: false, error: false });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      Promise.all([
        getWorkoutRepository().then(async (r) => ({ stats: await r.getStatsData(null), progress: await r.getAllProgressSets() })),
        getDiaryRepository().then((r) => r.datesWithEntries(ALL_FROM, ALL_TO)),
        getWaterRepository().then((r) => r.dailyTotals(ALL_FROM, ALL_TO)),
        getHabitRepository().then((r) => r.doneBetween(ALL_FROM, ALL_TO)),
        getSleepRepository().then((r) => r.listBetween(ALL_FROM, ALL_TO)),
      ])
        .then(([workouts, diaryDays, waterTotals, habitDone, nights]) => {
          const base: Omit<VictoryInput, 'sessions' | 'sets' | 'records'> = {
            diaryDays,
            waterDays: Object.keys(waterTotals).filter((d) => (waterTotals[d] ?? 0) > 0),
            sleepNights: nights.map((n) => n.date),
            habitChecks: [...habitDone.values()].flatMap((days) => [...days]),
            weeklyDays,
            today: localDateKey(new Date()),
            pauses,
          };
          const victory = computeVictory({ ...base, ...workouts.stats, records: allRecords(workouts.progress, getExercise) });
          let gain: VictoryGain | null = null;
          if (sessionId) {
            const before = computeVictory({
              ...base,
              sessions: workouts.stats.sessions.filter((s) => s.id !== sessionId),
              sets: workouts.stats.sets.filter((s) => s.sessionId !== sessionId),
              records: allRecords(workouts.progress, getExercise, sessionId),
            });
            gain = victoryGain(before, victory);
          }
          const trainingDays = qualifyingSessions(workouts.stats).map((s) => localDateKey(new Date(s.startedAt)));
          const streak = dayStreak(trainingDays, weeklyDays, localDateKey(new Date()), pauses);
          if (!cancelled) setState({ victory, gain, streak, loaded: true, error: false });
        })
        .catch(() => {
          if (!cancelled) setState((s) => ({ ...s, loaded: true, error: true }));
        });
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the store versions are reload triggers
    }, [history, water, habits, sleep, getExercise, sessionId, weeklyDays, pauses]),
  );

  return state;
}
