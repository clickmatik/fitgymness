import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { addDays } from '@/features/nutrition/domain/dates';

import { habitsForDay, habitWeek, weekStartKey, type HabitDayItem, type HabitWeek } from '../domain/habits';
import { getHabitRepository, useHabitStore } from './habitStore';

export interface HabitDay {
  date: string;
  items: HabitDayItem[];
  /** Per habit id: planned and done days in the week containing `date`. */
  week: Map<string, HabitWeek>;
  hasHabits: boolean;
  loaded: boolean;
  error: boolean;
}

/** Habits for one day with their done marks and this week's counts. Reloads on focus and after writes. */
export function useHabitDay(date: string): HabitDay {
  const habits = useHabitStore((s) => s.habits);
  const habitsLoaded = useHabitStore((s) => s.loaded);
  const habitsError = useHabitStore((s) => s.error);
  const version = useHabitStore((s) => s.version);
  const [done, setDone] = useState<{ key: string; map: Map<string, Set<string>>; error: boolean } | null>(null);
  const key = `${date}:${version}`;

  useFocusEffect(
    useCallback(() => {
      void useHabitStore.getState().refresh();
      let cancelled = false;
      const start = weekStartKey(date);
      getHabitRepository()
        .then((repo) => repo.doneBetween(start, addDays(start, 6)))
        .then((map) => {
          if (!cancelled) setDone({ key, map, error: false });
        })
        .catch(() => {
          if (!cancelled) setDone({ key, map: new Map(), error: true });
        });
      return () => {
        cancelled = true;
      };
    }, [date, key]),
  );

  const current = done && done.key.startsWith(`${date}:`) ? done : null;
  const map = current?.map ?? new Map<string, Set<string>>();
  const doneToday = new Set<string>();
  for (const [id, dates] of map) if (dates.has(date)) doneToday.add(id);
  const week = new Map<string, HabitWeek>();
  for (const h of habits) week.set(h.id, habitWeek(h, map.get(h.id) ?? new Set(), date));
  return {
    date,
    items: current ? habitsForDay(habits, doneToday, date) : [],
    week,
    hasHabits: habits.length > 0,
    loaded: habitsLoaded && current != null,
    error: habitsError || (current?.error ?? false),
  };
}
