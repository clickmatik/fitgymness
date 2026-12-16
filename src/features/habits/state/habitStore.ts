import { create } from 'zustand';

import { getDb } from '@/db/client';

import { HabitLimitError, HabitRepository } from '../data/habitRepository';
import { reorder, validateHabit, type Habit, type HabitDraft } from '../domain/habits';

let repoPromise: Promise<HabitRepository> | null = null;
export function getHabitRepository(): Promise<HabitRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new HabitRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type SaveHabitResult = { ok: true; id: string } | { ok: false; reason: 'invalid' | 'limit' | 'error' };

interface HabitState {
  habits: Habit[];
  loaded: boolean;
  error: boolean;
  /** Bumped after every write so day views reload their done marks. */
  version: number;
  refresh: () => Promise<void>;
  save: (id: string | null, draft: HabitDraft) => Promise<SaveHabitResult>;
  remove: (id: string) => Promise<boolean>;
  move: (id: string, direction: -1 | 1) => Promise<boolean>;
  setDone: (habitId: string, date: string, done: boolean) => Promise<boolean>;
}

export const useHabitStore = create<HabitState>()((set, get) => {
  const afterWrite = async () => {
    set({ version: get().version + 1 });
    await get().refresh();
  };
  return {
    habits: [],
    loaded: false,
    error: false,
    version: 0,

    refresh: async () => {
      try {
        const habits = await (await getHabitRepository()).list();
        set({ habits, loaded: true, error: false });
      } catch {
        set({ loaded: true, error: true });
      }
    },

    save: async (id, draft) => {
      if (!validateHabit(draft).ok) return { ok: false, reason: 'invalid' };
      try {
        const saved = await (await getHabitRepository()).save(id, draft);
        await afterWrite();
        return { ok: true, id: saved };
      } catch (e) {
        return { ok: false, reason: e instanceof HabitLimitError ? 'limit' : 'error' };
      }
    },

    remove: async (id) => {
      try {
        await (await getHabitRepository()).remove(id);
        await afterWrite();
        return true;
      } catch {
        return false;
      }
    },

    move: async (id, direction) => {
      const order = reorder(get().habits.map((h) => h.id), id, direction);
      if (!order) return false;
      try {
        await (await getHabitRepository()).setOrder(order);
        await afterWrite();
        return true;
      } catch {
        return false;
      }
    },

    setDone: async (habitId, date, done) => {
      try {
        await (await getHabitRepository()).setDone(habitId, date, done);
        set({ version: get().version + 1 });
        return true;
      } catch {
        return false;
      }
    },
  };
});
