import { create } from 'zustand';

import { getDb } from '@/db/client';

import { DiaryRepository } from '../data/diaryRepository';
import { addDays, isDateKey, localDateKey } from '../domain/dates';
import type { ValidEntry } from '../domain/entryForm';
import { MANUAL_ORIGIN, type DiaryEntry, type EntryOrigin } from '../domain/types';

let repoPromise: Promise<DiaryRepository> | null = null;
export function getDiaryRepository(): Promise<DiaryRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new DiaryRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

interface DiaryState {
  date: string;
  entries: DiaryEntry[];
  recent: DiaryEntry[];
  loaded: boolean;
  error: boolean;
  setDate: (date: string) => Promise<void>;
  shiftDate: (days: number) => Promise<void>;
  goToToday: () => Promise<void>;
  refresh: () => Promise<void>;
  get: (id: string) => Promise<DiaryEntry | null>;
  /** Adds (id null) or updates an entry on `date`. Returns false on a database error. */
  save: (id: string | null, date: string, entry: ValidEntry, origin?: EntryOrigin) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  /** Adds the given entries to `date`. Returns false on a database error. */
  addMany: (date: string, rows: readonly { entry: ValidEntry; origin: EntryOrigin }[]) => Promise<boolean>;
}

export const useDiaryStore = create<DiaryState>()((set, get) => ({
  date: localDateKey(new Date()),
  entries: [],
  recent: [],
  loaded: false,
  error: false,

  setDate: async (date) => {
    if (!isDateKey(date)) return;
    set({ date, loaded: false });
    await get().refresh();
  },
  shiftDate: (days) => get().setDate(addDays(get().date, days)),
  goToToday: () => get().setDate(localDateKey(new Date())),

  refresh: async () => {
    const date = get().date;
    try {
      const repo = await getDiaryRepository();
      const [entries, recent] = await Promise.all([repo.listDay(date), repo.recent()]);
      // Ignore a stale response if the user moved to another day meanwhile.
      if (get().date === date) set({ entries, recent, loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },

  get: async (id) => (await getDiaryRepository()).get(id),

  save: async (id, date, entry, origin = MANUAL_ORIGIN) => {
    try {
      const repo = await getDiaryRepository();
      if (id) await repo.update(id, entry, origin);
      else await repo.add(date, entry, origin);
      await get().refresh();
      return true;
    } catch {
      set({ error: true });
      return false;
    }
  },

  addMany: async (date, rows) => {
    try {
      const repo = await getDiaryRepository();
      for (const r of rows) await repo.add(date, r.entry, r.origin);
      await get().refresh();
      return true;
    } catch {
      set({ error: true });
      return false;
    }
  },

  remove: async (id) => {
    try {
      await (await getDiaryRepository()).remove(id);
      await get().refresh();
      return true;
    } catch {
      set({ error: true });
      return false;
    }
  },
}));
