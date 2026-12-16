import { create } from 'zustand';

import { lookupOpenFoodFacts, searchOpenFoodFacts, type FoodLookupResult, type FoodSearchError, type FoodSearchResult } from '../data/openFoodFacts';
import { LOOKUP_LIMIT, normalizeBarcode } from '../domain/barcode';
import type { CiqualFood } from '../domain/basicFoods';
import type { CustomFood } from '../domain/customFoods';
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

export type BarcodeLookupStatus =
  | { kind: 'idle' }
  | { kind: 'loading'; code: string }
  | { kind: 'invalid' }
  | { kind: 'error'; code: string; error: FoodSearchError | 'notFound' | 'noData' }
  | { kind: 'throttled'; retryInSeconds: number };

/** A food chosen in a picker screen, handed to the entry form. */
export type PickedFood = { kind: 'off'; product: FoodProduct } | { kind: 'ciqual'; food: CiqualFood } | { kind: 'custom'; food: CustomFood };

interface FoodSearchState {
  status: FoodSearchStatus;
  lastQuery: string | null;
  /** Food chosen in the search, scan or basic-foods screen, handed to the entry form (nonce = each pick is new). */
  pick: { item: PickedFood; nonce: number } | null;
  search: (raw: string, language: string) => Promise<void>;
  lookupStatus: BarcodeLookupStatus;
  /** Validates and looks up a scanned/typed barcode; on success the product becomes the pick. */
  lookup: (raw: string, language: string) => Promise<FoodProduct | null>;
  resetLookup: () => void;
  choose: (product: FoodProduct) => void;
  chooseBasic: (food: CiqualFood) => void;
  chooseCustom: (food: CustomFood) => void;
  reset: () => void;
}

// Session memory only: search words and results are never persisted.
let searchTimes: number[] = [];
let lookupTimes: number[] = [];
const productCache = new Map<string, FoodProduct>();
const cache = new Map<string, Extract<FoodSearchResult, { ok: true }>>();
let requestSeq = 0;
let deps: {
  search: typeof searchOpenFoodFacts;
  lookup: (code: string, opts: { language: string }) => Promise<FoodLookupResult>;
  now: () => number;
} = { search: searchOpenFoodFacts, lookup: lookupOpenFoodFacts, now: () => Date.now() };

/** Test seam. */
export function setFoodSearchDeps(next: Partial<typeof deps>) {
  deps = { ...deps, ...next };
  searchTimes = [];
  lookupTimes = [];
  cache.clear();
  productCache.clear();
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

  lookupStatus: { kind: 'idle' },
  lookup: async (raw, language) => {
    const code = normalizeBarcode(raw);
    if (!code) {
      set({ lookupStatus: { kind: 'invalid' } });
      return null;
    }
    const pickProduct = (product: FoodProduct) => {
      set((s) => ({ lookupStatus: { kind: 'idle' }, pick: { item: { kind: 'off', product }, nonce: (s.pick?.nonce ?? 0) + 1 } }));
      return product;
    };
    const cached = productCache.get(code);
    if (cached) return pickProduct(cached);
    const now = deps.now();
    const decision = checkThrottle(lookupTimes, now, LOOKUP_LIMIT);
    lookupTimes = decision.recent;
    if (!decision.ok) {
      set({ lookupStatus: { kind: 'throttled', retryInSeconds: decision.retryInSeconds } });
      return null;
    }
    lookupTimes.push(now);
    set({ lookupStatus: { kind: 'loading', code } });
    const result = await deps.lookup(code, { language });
    if (!result.ok) {
      set({ lookupStatus: { kind: 'error', code, error: result.error } });
      return null;
    }
    productCache.set(code, result.product);
    if (productCache.size > CACHE_MAX) productCache.delete(productCache.keys().next().value as string);
    return pickProduct(result.product);
  },
  resetLookup: () => set({ lookupStatus: { kind: 'idle' } }),

  choose: (product) => set((s) => ({ pick: { item: { kind: 'off', product }, nonce: (s.pick?.nonce ?? 0) + 1 } })),
  chooseBasic: (food) => set((s) => ({ pick: { item: { kind: 'ciqual', food }, nonce: (s.pick?.nonce ?? 0) + 1 } })),
  chooseCustom: (food) => set((s) => ({ pick: { item: { kind: 'custom', food }, nonce: (s.pick?.nonce ?? 0) + 1 } })),
  reset: () => set({ status: { kind: 'idle' }, lastQuery: null }),
}));
