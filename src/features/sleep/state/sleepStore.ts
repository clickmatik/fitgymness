import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { create } from 'zustand';

import { getDb } from '@/db/client';
import { addDays } from '@/features/nutrition/domain/dates';

import { SleepRepository } from '../data/sleepRepository';
import type { SleepDraft, SleepLog } from '../domain/sleep';

let repoPromise: Promise<SleepRepository> | null = null;
export function getSleepRepository(): Promise<SleepRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new SleepRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

interface SleepState {
  /** Bumped after every write so views reload. */
  version: number;
  save: (date: string, draft: Pick<SleepDraft, 'bedMinutes' | 'wakeMinutes' | 'quality'>) => Promise<boolean>;
  remove: (date: string) => Promise<boolean>;
}

export const useSleepStore = create<SleepState>()((set, get) => ({
  version: 0,
  save: async (date, draft) => {
    try {
      await (await getSleepRepository()).save(date, draft);
      set({ version: get().version + 1 });
      return true;
    } catch {
      return false;
    }
  },
  remove: async (date) => {
    try {
      await (await getSleepRepository()).remove(date);
      set({ version: get().version + 1 });
      return true;
    } catch {
      return false;
    }
  },
}));

export interface SleepNights {
  /** Logged nights in the `days` ending on `endDate`, newest first. */
  logs: SleepLog[];
  loaded: boolean;
  error: boolean;
}

/** Nights logged in the `days` days ending on `endDate`. Reloads on focus and after writes. */
export function useSleepNights(endDate: string, days = 7): SleepNights {
  const version = useSleepStore((s) => s.version);
  const key = `${endDate}:${days}:${version}`;
  const [state, setState] = useState<(SleepNights & { key: string }) | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getSleepRepository()
        .then((repo) => repo.listBetween(addDays(endDate, -(days - 1)), endDate))
        .then((logs) => {
          if (!cancelled) setState({ key, logs, loaded: true, error: false });
        })
        .catch(() => {
          if (!cancelled) setState({ key, logs: [], loaded: true, error: true });
        });
      return () => {
        cancelled = true;
      };
    }, [endDate, days, key]),
  );

  return state && state.key === key ? state : { logs: state?.logs ?? [], loaded: false, error: false };
}
