import { create } from 'zustand';

import { getDb } from '@/db/client';

import { FavoritesRepository } from '../data/favoritesRepository';

let repoPromise: Promise<FavoritesRepository> | null = null;
function getRepository(): Promise<FavoritesRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new FavoritesRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

interface FavoritesState {
  ids: ReadonlySet<string>;
  loaded: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  /** Optimistic toggle; reverts and returns false if the database write fails. */
  toggle: (exerciseId: string) => Promise<boolean>;
}

export const useFavoritesStore = create<FavoritesState>()((set, get) => ({
  ids: new Set(),
  loaded: false,
  error: false,

  refresh: async () => {
    try {
      const repo = await getRepository();
      set({ ids: new Set(await repo.listIds()), loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },

  toggle: async (exerciseId) => {
    const before = get().ids;
    const favorite = !before.has(exerciseId);
    const next = new Set(before);
    if (favorite) next.add(exerciseId);
    else next.delete(exerciseId);
    set({ ids: next });
    try {
      const repo = await getRepository();
      await repo.set(exerciseId, favorite);
      return true;
    } catch {
      set({ ids: before });
      return false;
    }
  },
}));
