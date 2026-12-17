import { create } from 'zustand';

import { getDb } from '@/db/client';

import { RecipeLimitError, RecipeRepository } from '../data/recipeRepository';
import type { Recipe, RecipeDraft } from '../domain/recipes';

let repoPromise: Promise<RecipeRepository> | null = null;
export function getRecipeRepository(): Promise<RecipeRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new RecipeRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type SaveRecipeResult = { ok: true; id: string } | { ok: false; reason: 'limit' | 'error' };

interface RecipesState {
  recipes: Recipe[];
  loaded: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  save: (draft: RecipeDraft) => Promise<SaveRecipeResult>;
  remove: (id: string) => Promise<boolean>;
}

export const useRecipesStore = create<RecipesState>()((set, get) => ({
  recipes: [],
  loaded: false,
  error: false,
  refresh: async () => {
    try {
      const recipes = await (await getRecipeRepository()).list();
      set({ recipes, loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },
  save: async (draft) => {
    try {
      const id = await (await getRecipeRepository()).save(draft);
      await get().refresh();
      return { ok: true, id };
    } catch (e) {
      return { ok: false, reason: e instanceof RecipeLimitError ? 'limit' : 'error' };
    }
  },
  remove: async (id) => {
    try {
      await (await getRecipeRepository()).remove(id);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },
}));
