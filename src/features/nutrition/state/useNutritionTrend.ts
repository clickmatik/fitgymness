import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { localDateKey } from '../domain/dates';
import { nutritionTrend, trendRange, type NutritionTrend } from '../domain/trend';
import type { DiaryEntry } from '../domain/types';
import { getDiaryRepository } from './diaryStore';

interface TrendState {
  trend: NutritionTrend | null;
  loaded: boolean;
  error: boolean;
}

/** Food trend for the last `period` days (ending yesterday). Reloads on focus. */
export function useNutritionTrend(period: number, goalKcal: number | null): TrendState {
  const [entries, setEntries] = useState<{ key: string; list: DiaryEntry[]; error: boolean } | null>(null);
  const today = localDateKey(new Date());
  const key = `${today}:${period}`;

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const { from, to } = trendRange(today, period);
      const loadKey = `${today}:${period}`;
      getDiaryRepository()
        .then((repo) => repo.listRange(from, to))
        .then((list) => {
          if (!cancelled) setEntries({ key: loadKey, list, error: false });
        })
        .catch(() => {
          if (!cancelled) setEntries({ key: loadKey, list: [], error: true });
        });
      return () => {
        cancelled = true;
      };
    }, [today, period]),
  );

  if (!entries || entries.key !== key) return { trend: null, loaded: false, error: false };
  return { trend: nutritionTrend(entries.list, today, period, goalKcal), loaded: true, error: entries.error };
}
