import { create } from 'zustand';

import { getDb } from '@/db/client';

import { SavedMealLimitError, SavedMealRepository } from '../data/savedMealRepository';
import { entriesFromSavedMeal, itemsFromEntries, type SavedMeal } from '../domain/savedMeals';
import type { DiaryEntry, MealType } from '../domain/types';
import { getDiaryRepository, useDiaryStore } from './diaryStore';

let repoPromise: Promise<SavedMealRepository> | null = null;
export function getSavedMealRepository(): Promise<SavedMealRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new SavedMealRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type CreateSavedMealResult = { ok: true; id: string } | { ok: false; reason: 'limit' | 'error' };

interface SavedMealsState {
  meals: SavedMeal[];
  loaded: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  /** Saves copies of these diary entries under `name`. */
  create: (name: string, entries: readonly DiaryEntry[]) => Promise<CreateSavedMealResult>;
  rename: (id: string, name: string) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  /** Adds every food of the saved meal to the diary on `date`, in `meal`. Returns how many were added, or null on error. */
  log: (id: string, date: string, meal: MealType) => Promise<number | null>;
}

export const useSavedMealsStore = create<SavedMealsState>()((set, get) => ({
  meals: [],
  loaded: false,
  error: false,

  refresh: async () => {
    try {
      const meals = await (await getSavedMealRepository()).list();
      set({ meals, loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },

  create: async (name, entries) => {
    try {
      const id = await (await getSavedMealRepository()).create(name, itemsFromEntries(entries));
      await get().refresh();
      return { ok: true, id };
    } catch (e) {
      return { ok: false, reason: e instanceof SavedMealLimitError ? 'limit' : 'error' };
    }
  },

  rename: async (id, name) => {
    try {
      await (await getSavedMealRepository()).rename(id, name);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },

  remove: async (id) => {
    try {
      await (await getSavedMealRepository()).remove(id);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },

  log: async (id, date, meal) => {
    const saved = get().meals.find((m) => m.id === id);
    if (!saved) return null;
    try {
      const diary = await getDiaryRepository();
      const rows = entriesFromSavedMeal(saved, meal);
      for (const r of rows) await diary.add(date, r.entry, r.origin);
      if (useDiaryStore.getState().date === date) await useDiaryStore.getState().refresh();
      return rows.length;
    } catch {
      return null;
    }
  },
}));
