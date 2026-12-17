import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { create } from 'zustand';

import { getDb } from '@/db/client';

import { BodyRepository } from '../data/bodyRepository';
import type { BodyLog, BodyValues } from '../domain/body';

let repoPromise: Promise<BodyRepository> | null = null;
export function getBodyRepository(): Promise<BodyRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new BodyRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

interface BodyState {
  /** Bumped after every write so views reload. */
  version: number;
  save: (date: string, values: BodyValues) => Promise<boolean>;
  remove: (date: string) => Promise<boolean>;
}

export const useBodyStore = create<BodyState>()((set, get) => ({
  version: 0,
  save: async (date, values) => {
    try {
      await (await getBodyRepository()).save(date, values);
      set({ version: get().version + 1 });
      return true;
    } catch {
      return false;
    }
  },
  remove: async (date) => {
    try {
      await (await getBodyRepository()).remove(date);
      set({ version: get().version + 1 });
      return true;
    } catch {
      return false;
    }
  },
}));

export interface BodyLogs {
  /** Entries between `from` and `to` (inclusive), newest first. */
  logs: BodyLog[];
  loaded: boolean;
  error: boolean;
}

/** Entries between two dates. Reloads on focus and after writes. */
export function useBodyLogs(from: string, to: string): BodyLogs {
  const version = useBodyStore((s) => s.version);
  const key = `${from}:${to}:${version}`;
  const [state, setState] = useState<(BodyLogs & { key: string }) | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getBodyRepository()
        .then((repo) => repo.listBetween(from, to))
        .then((logs) => {
          if (!cancelled) setState({ key, logs, loaded: true, error: false });
        })
        .catch(() => {
          if (!cancelled) setState({ key, logs: [], loaded: true, error: true });
        });
      return () => {
        cancelled = true;
      };
    }, [from, to, key]),
  );

  return state && state.key === key ? state : { logs: state?.logs ?? [], loaded: false, error: false };
}
