import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { addDays } from '@/features/nutrition/domain/dates';

import { dailySeries, totalMl, type WaterLog } from '../domain/hydration';
import { getWaterRepository, useHydrationStore } from './hydrationStore';

export interface WaterDay {
  date: string;
  logs: WaterLog[];
  totalMl: number;
  loaded: boolean;
  error: boolean;
}

/** Drinks logged on `date`. Reloads on focus and after any water write. */
export function useWaterDay(date: string): WaterDay {
  const [state, setState] = useState<WaterDay>({ date, logs: [], totalMl: 0, loaded: false, error: false });
  const version = useHydrationStore((s) => s.version);

  useFocusEffect(
    useCallback(() => {
      void version; // reload after every write
      let cancelled = false;
      getWaterRepository()
        .then((repo) => repo.listDay(date))
        .then((logs) => {
          if (!cancelled) setState({ date, logs, totalMl: totalMl(logs), loaded: true, error: false });
        })
        .catch(() => {
          if (!cancelled) setState({ date, logs: [], totalMl: 0, loaded: true, error: true });
        });
      return () => {
        cancelled = true;
      };
    }, [date, version]),
  );

  // While another day loads, don't show the previous day's numbers under the new date.
  return state.date === date ? state : { date, logs: [], totalMl: 0, loaded: false, error: false };
}

/** Total per day for the `days` days ending on `endDate` (oldest first). */
export function useWaterHistory(endDate: string, days = 7): { series: { date: string; totalMl: number }[]; loaded: boolean } {
  const [state, setState] = useState<{ key: string; series: { date: string; totalMl: number }[] } | null>(null);
  const version = useHydrationStore((s) => s.version);
  const key = `${endDate}:${days}`;

  useFocusEffect(
    useCallback(() => {
      void version;
      let cancelled = false;
      const from = addDays(endDate, -(days - 1));
      getWaterRepository()
        .then((repo) => repo.dailyTotals(from, endDate))
        .then((totals) => {
          if (!cancelled) setState({ key, series: dailySeries(totals, endDate, days, addDays) });
        })
        .catch(() => {
          if (!cancelled) setState({ key, series: [] });
        });
      return () => {
        cancelled = true;
      };
    }, [endDate, days, key, version]),
  );

  return state?.key === key ? { series: state.series, loaded: true } : { series: [], loaded: false };
}
