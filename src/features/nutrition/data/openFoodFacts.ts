import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { parseOffProduct, parseOffSearch, type FoodProduct } from '../domain/foodSearch';

/**
 * Open Food Facts client (read-only, no account, no key).
 *
 * Called directly from the device on purpose: OFF limits search to 10
 * requests/min per IP, and a shared server proxy would put every user behind
 * one IP. Only the search words leave the device (plus what any web request
 * reveals: IP address and app identity) — never account or diary data.
 */
const SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl';
const PRODUCT_URL = 'https://world.openfoodfacts.org/api/v3/product/';
const FIELDS = 'code,product_name,product_name_es,product_name_en,brands,quantity,serving_size,serving_quantity,serving_quantity_unit,nutriments,allergens_tags,traces_tags,ingredients_analysis_tags';
const TIMEOUT_MS = 10_000;

/** OFF asks every app to identify itself as `AppName/Version (contact email)`; unidentified traffic can be refused. */
export const OFF_CONTACT = 'clickmatik@gmail.com';
export const OFF_USER_AGENT = `Fitgymness/${Constants.expoConfig?.version ?? '0'} (${OFF_CONTACT})`;

export type FoodSearchError = 'offline' | 'rateLimited' | 'unavailable';
export type FoodSearchResult = { ok: true; products: FoodProduct[]; total: number } | { ok: false; error: FoodSearchError };

export interface OffSearchOptions {
  language: string;
  /** ISO country code whose products are preferred (OFF `cc`). */
  country: string;
  pageSize?: number;
  fetchImpl?: typeof fetch;
  platform?: string;
}

export function buildSearchUrl(query: string, opts: Pick<OffSearchOptions, 'language' | 'country' | 'pageSize'>): string {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    json: '1',
    page_size: String(opts.pageSize ?? 20),
    lc: opts.language.slice(0, 2).toLowerCase(),
    cc: opts.country.toLowerCase(),
    fields: FIELDS,
  });
  return `${SEARCH_URL}?${params.toString()}`;
}

export async function searchOpenFoodFacts(query: string, opts: OffSearchOptions): Promise<FoodSearchResult> {
  const doFetch = opts.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  // Browsers forbid setting User-Agent; native apps must send it.
  const headers: Record<string, string> = { Accept: 'application/json' };
  if ((opts.platform ?? Platform.OS) !== 'web') headers['User-Agent'] = OFF_USER_AGENT;
  try {
    const res = await doFetch(buildSearchUrl(query, opts), { headers, signal: controller.signal });
    if (res.status === 429) return { ok: false, error: 'rateLimited' };
    if (!res.ok) return { ok: false, error: 'unavailable' };
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      // e.g. the HTML "account required" page OFF serves to traffic it considers abusive.
      return { ok: false, error: 'unavailable' };
    }
    const total = json && typeof json === 'object' && typeof (json as { count?: unknown }).count === 'number' ? (json as { count: number }).count : 0;
    return { ok: true, products: parseOffSearch(json, opts.language), total };
  } catch {
    return { ok: false, error: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

export type FoodLookupResult = { ok: true; product: FoodProduct } | { ok: false; error: FoodSearchError | 'notFound' | 'noData' };

/**
 * Reads one product by barcode (API v3). `notFound` = not in Open Food Facts;
 * `noData` = found but without a name or any usable nutrient.
 */
export async function lookupOpenFoodFacts(code: string, opts: Omit<OffSearchOptions, 'country' | 'pageSize'>): Promise<FoodLookupResult> {
  const doFetch = opts.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if ((opts.platform ?? Platform.OS) !== 'web') headers['User-Agent'] = OFF_USER_AGENT;
  try {
    const url = `${PRODUCT_URL}${encodeURIComponent(code)}?fields=${FIELDS}`;
    const res = await doFetch(url, { headers, signal: controller.signal });
    if (res.status === 429) return { ok: false, error: 'rateLimited' };
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      return { ok: false, error: 'unavailable' };
    }
    const body = (json && typeof json === 'object' ? json : {}) as { status?: unknown; result?: { id?: unknown }; product?: unknown };
    if (body.result?.id === 'product_not_found') return { ok: false, error: 'notFound' };
    if (!res.ok || body.status === 'failure') return { ok: false, error: 'unavailable' };
    const product = parseOffProduct(body.product, opts.language);
    return product ? { ok: true, product } : { ok: false, error: 'noData' };
  } catch {
    return { ok: false, error: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}
