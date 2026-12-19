import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { create } from 'zustand';

import { getDb } from '@/db/client';
import { addDays } from '@/features/nutrition/domain/dates';

import { JournalRepository } from '../data/journalRepository';
import type { JournalDraft, JournalEntry } from '../domain/journal';

let repoPromise: Promise<JournalRepository> | null = null;
export function getJournalRepository(): Promise<JournalRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new JournalRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

interface JournalState {
  /** Bumped after every write so views reload. */
  version: number;
  save: (date: string, draft: JournalDraft) => Promise<boolean>;
  remove: (date: string) => Promise<boolean>;
}

export const useJournalStore = create<JournalState>()((set, get) => ({
  version: 0,
  save: async (date, draft) => {
    try {
      await (await getJournalRepository()).save(date, draft);
      set({ version: get().version + 1 });
      return true;
    } catch {
      return false;
    }
  },
  remove: async (date) => {
    try {
      await (await getJournalRepository()).remove(date);
      set({ version: get().version + 1 });
      return true;
    } catch {
      return false;
    }
  },
}));

/** The last `days` days of entries up to `today` (newest first), reloaded on focus and after writes. */
export function useJournalEntries(today: string, days = 30): { entries: JournalEntry[]; loaded: boolean; error: boolean } {
  const version = useJournalStore((s) => s.version);
  const [state, setState] = useState<{ entries: JournalEntry[]; loaded: boolean; error: boolean }>({ entries: [], loaded: false, error: false });
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getJournalRepository()
        .then((r) => r.listBetween(addDays(today, -(days - 1)), today))
        .then((entries) => !cancelled && setState({ entries, loaded: true, error: false }))
        .catch(() => !cancelled && setState({ entries: [], loaded: true, error: true }));
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- version is the reload trigger
    }, [today, days, version]),
  );
  return state;
}
