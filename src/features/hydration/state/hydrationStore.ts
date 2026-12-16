import { create } from 'zustand';

import { getDb } from '@/db/client';

import { WaterRepository } from '../data/waterRepository';
import { isValidLogAmount } from '../domain/hydration';

let repoPromise: Promise<WaterRepository> | null = null;
export function getWaterRepository(): Promise<WaterRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new WaterRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

interface HydrationState {
  /** Bumped after every write so screens showing water data reload. */
  version: number;
  /** Logs a drink on `date`. Returns its id, or null on an invalid amount or a database error. */
  add: (date: string, amountMl: number) => Promise<string | null>;
  remove: (id: string) => Promise<boolean>;
}

export const useHydrationStore = create<HydrationState>()((set, get) => ({
  version: 0,
  add: async (date, amountMl) => {
    if (!isValidLogAmount(amountMl)) return null;
    try {
      const id = await (await getWaterRepository()).add(date, amountMl);
      set({ version: get().version + 1 });
      return id;
    } catch {
      return null;
    }
  },
  remove: async (id) => {
    try {
      await (await getWaterRepository()).remove(id);
      set({ version: get().version + 1 });
      return true;
    } catch {
      return false;
    }
  },
}));
