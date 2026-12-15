import { create } from 'zustand';

import { searchOpenFoodFacts, type FoodSearchError, type FoodSearchResult } from '../data/openFoodFacts';
import { checkThrottle, normalizeQuery, type FoodProduct } from '../domain/foodSearch';

/** First market is Spain: prefer products sold there (OFF `cc`). */
const MARKET_COUNTRY = 'es';
const CACHE_MAX = 30;

export type FoodSearchStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'results'; products: FoodProduct[]; total: number }
  | { kind: 'error'; error: FoodSearchError }
  | { kind: 'throttled'; retryInSeconds: number };

interface FoodSearchState {
  status: FoodSearchStatus;
  lastQuery: string | null;
  /** Product chosen in the search screen, handed to the entry form (nonce = each pick is new). */
  pick: { product: FoodProduct; nonce: number } | null;
  search: (raw: string, language: string) => Promise<void>;
  choose: (product: FoodProduct) => void;
  reset: () => void;
}

// Session memory only: search words and results are never persisted.
let searchTimes: number[] = [];
const cache = new Map<string, Extract<FoodSearchResult, { ok: true }>>();
let requestSeq = 0;
let deps = { search: searchOpenFoodFacts, now: () => Date.now() };

/** Test seam. */
export function setFoodSearchDeps(next: Partial<typeof deps>) {
  deps = { ...deps, ...next };
  searchTimes = [];
  cache.clear();
}

export const useFoodSearchStore = create<FoodSearchState>()((set) => ({
  status: { kind: 'idle' },
  lastQuery: null,
  pick: null,

  search: async (raw, language) => {
    const query = normalizeQuery(raw);
    if (!query) return;
    const key = `${language.slice(0, 2)}|${query.toLowerCase()}`;
    const cached = cache.get(key);
    if (cached) {
      set({ lastQuery: query, status: { kind: 'results', products: cached.products, total: cached.total } });
      return;
    }
    const now = deps.now();
    const decision = checkThrottle(searchTimes, now);
    searchTimes = decision.recent;
    if (!decision.ok) {
      set({ lastQuery: query, status: { kind: 'throttled', retryInSeconds: decision.retryInSeconds } });
      return;
    }
    searchTimes.push(now);
    const seq = ++requestSeq;
    set({ lastQuery: query, status: { kind: 'loading' } });
    const result = await deps.search(query, { language, country: MARKET_COUNTRY });
    if (seq !== requestSeq) return; // a newer search superseded this one
    if (result.ok) {
      cache.set(key, result);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
      set({ status: { kind: 'results', products: result.products, total: result.total } });
    } else {
      set({ status: { kind: 'error', error: result.error } });
    }
  },

  choose: (product) => set((s) => ({ pick: { product, nonce: (s.pick?.nonce ?? 0) + 1 } })),
  reset: () => set({ status: { kind: 'idle' }, lastQuery: null }),
}));
