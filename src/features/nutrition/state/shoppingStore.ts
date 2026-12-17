import { create } from 'zustand';

import { getDb } from '@/db/client';

import { ShoppingLimitError, ShoppingRepository } from '../data/shoppingRepository';
import type { ShoppingAddition, ShoppingItem } from '../domain/shopping';

let repoPromise: Promise<ShoppingRepository> | null = null;
function getShoppingRepository(): Promise<ShoppingRepository> {
  if (!repoPromise) {
    repoPromise = getDb().then((db) => new ShoppingRepository(db));
    repoPromise.catch(() => {
      repoPromise = null;
    });
  }
  return repoPromise;
}

export type AddShoppingResult = { ok: true; inserted: number; merged: number } | { ok: false; reason: 'limit' | 'error' };

interface ShoppingState {
  items: ShoppingItem[];
  loaded: boolean;
  error: boolean;
  /** Short confirmation shown on the list after adding from another screen; cleared when read. */
  notice: { inserted: number; merged: number; recipe: string | null } | null;
  refresh: () => Promise<void>;
  add: (additions: readonly ShoppingAddition[], recipe?: string | null) => Promise<AddShoppingResult>;
  update: (id: string, value: ShoppingAddition) => Promise<boolean>;
  toggle: (id: string) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  removeChecked: () => Promise<number | null>;
  clearNotice: () => void;
}

export const useShoppingStore = create<ShoppingState>()((set, get) => {
  const run = async (fn: (repo: ShoppingRepository) => Promise<unknown>): Promise<boolean> => {
    try {
      await fn(await getShoppingRepository());
      await get().refresh();
      return true;
    } catch {
      return false;
    }
  };
  return {
    items: [],
    loaded: false,
    error: false,
    notice: null,
    refresh: async () => {
      try {
        const items = await (await getShoppingRepository()).list();
        set({ items, loaded: true, error: false });
      } catch {
        set({ loaded: true, error: true });
      }
    },
    add: async (additions, recipe = null) => {
      try {
        const res = await (await getShoppingRepository()).add(additions);
        await get().refresh();
        set({ notice: { ...res, recipe } });
        return { ok: true, ...res };
      } catch (e) {
        return { ok: false, reason: e instanceof ShoppingLimitError ? 'limit' : 'error' };
      }
    },
    update: (id, value) => run((repo) => repo.update(id, value)),
    toggle: async (id) => {
      const item = get().items.find((i) => i.id === id);
      if (!item) return false;
      // Optimistic: the tick shows at once; a failed write puts it back.
      set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, checked: !item.checked } : i)) }));
      return run((repo) => repo.setChecked(id, !item.checked)).then(async (ok) => {
        if (!ok) await get().refresh();
        return ok;
      });
    },
    remove: (id) => run((repo) => repo.remove(id)),
    removeChecked: async () => {
      try {
        const n = await (await getShoppingRepository()).removeChecked();
        await get().refresh();
        return n;
      } catch {
        return null;
      }
    },
    clearNotice: () => set({ notice: null }),
  };
});
