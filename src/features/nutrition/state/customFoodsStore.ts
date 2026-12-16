import { create } from 'zustand';

import { getDb } from '@/db/client';

import { CustomFoodLimitError, CustomFoodRepository } from '../data/customFoodRepository';
import type { CustomFood, CustomFoodDraft } from '../domain/customFoods';

let repoPromise: Promise<CustomFoodRepository> | null = null;
export function getCustomFoodRepository(): Promise<CustomFoodRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new CustomFoodRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type SaveCustomFoodResult = { ok: true; id: string } | { ok: false; reason: 'limit' | 'error' };

interface CustomFoodsState {
  foods: CustomFood[];
  loaded: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  save: (id: string | null, draft: CustomFoodDraft) => Promise<SaveCustomFoodResult>;
  remove: (id: string) => Promise<boolean>;
}

export const useCustomFoodsStore = create<CustomFoodsState>()((set, get) => ({
  foods: [],
  loaded: false,
  error: false,
  refresh: async () => {
    try {
      const foods = await (await getCustomFoodRepository()).list();
      set({ foods, loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },
  save: async (id, draft) => {
    try {
      const saved = await (await getCustomFoodRepository()).save(id, draft);
      await get().refresh();
      return { ok: true, id: saved };
    } catch (e) {
      return { ok: false, reason: e instanceof CustomFoodLimitError ? 'limit' : 'error' };
    }
  },
  remove: async (id) => {
    try {
      await (await getCustomFoodRepository()).remove(id);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },
}));
