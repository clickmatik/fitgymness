import { create } from 'zustand';

import { getDb } from '@/db/client';

import { PantryLimitError, PantryRepository } from '../data/pantryRepository';
import { pantryFromBought, shoppingFromPantry, type PantryItem, type PantryUse, type PantryValue } from '../domain/pantry';
import { useShoppingStore } from './shoppingStore';

let repoPromise: Promise<PantryRepository> | null = null;
export function getPantryRepository(): Promise<PantryRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new PantryRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type PantryAddResult = { ok: true; inserted: number; merged: number } | { ok: false; reason: 'limit' | 'error' };
export type PantryMoveResult = { ok: true; moved: number; skipped: number } | { ok: false; reason: 'limit' | 'error' };

interface PantryState {
  items: PantryItem[];
  loaded: boolean;
  error: boolean;
  /** Short confirmation shown on the pantry after moving bought items; cleared when read. */
  notice: { moved: number; skipped: number } | null;
  refresh: () => Promise<void>;
  add: (values: readonly PantryValue[]) => Promise<PantryAddResult>;
  update: (id: string, value: PantryValue) => Promise<boolean>;
  /** Applies what cooking took (confirmed by the user): lowers amounts, removes items used up. */
  consume: (uses: readonly PantryUse[]) => Promise<boolean>;
  /** Removes an item ("se acabó"); with `toList`, also puts it on the shopping list. */
  finish: (id: string, toList?: boolean) => Promise<boolean>;
  /** Moves the shopping list's bought items into the pantry and takes them off the list. */
  moveBought: () => Promise<PantryMoveResult>;
  clearNotice: () => void;
}

export const usePantryStore = create<PantryState>()((set, get) => ({
  items: [],
  loaded: false,
  error: false,
  notice: null,
  refresh: async () => {
    try {
      const items = await (await getPantryRepository()).list();
      set({ items, loaded: true, error: false });
    } catch {
      set({ loaded: true, error: true });
    }
  },
  add: async (values) => {
    try {
      const res = await (await getPantryRepository()).add(values);
      await get().refresh();
      return { ok: true, ...res };
    } catch (e) {
      return { ok: false, reason: e instanceof PantryLimitError ? 'limit' : 'error' };
    }
  },
  update: async (id, value) => {
    try {
      await (await getPantryRepository()).update(id, value);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },
  consume: async (uses) => {
    try {
      const repo = await getPantryRepository();
      for (const u of uses) {
        const item = get().items.find((i) => i.id === u.itemId);
        if (!item) continue;
        if (u.after <= 0) await repo.remove(item.id);
        else await repo.update(item.id, { name: item.name, amount: u.after, unit: item.unit, location: item.location, expiresOn: item.expiresOn });
      }
      await get().refresh();
      return true;
    } catch {
      await get().refresh();
      return false;
    }
  },
  finish: async (id, toList = false) => {
    const item = get().items.find((i) => i.id === id);
    if (!item) return false;
    try {
      // List first: if that fails, the item stays in the pantry and nothing is lost.
      if (toList) {
        const res = await useShoppingStore.getState().add([shoppingFromPantry(item)]);
        if (!res.ok) return false;
      }
      await (await getPantryRepository()).remove(id);
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  },
  moveBought: async () => {
    try {
      const shopping = useShoppingStore.getState();
      const move = pantryFromBought(shopping.items);
      if (move.ids.length > 0) await (await getPantryRepository()).moveFromShopping(move.ids, move.values);
      await Promise.all([get().refresh(), shopping.refresh()]);
      set({ notice: { moved: move.ids.length, skipped: move.skipped } });
      return { ok: true, moved: move.ids.length, skipped: move.skipped };
    } catch (e) {
      return { ok: false, reason: e instanceof PantryLimitError ? 'limit' : 'error' };
    }
  },
  clearNotice: () => set({ notice: null }),
}));
