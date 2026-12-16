/**
 * Food search on Open Food Facts (ODbL). Pure parsing, validation and
 * throttling rules. No I/O here: the HTTP client lives in data/openFoodFacts.ts.
 *
 * Data is crowd-sourced: values are copied as published (never invented),
 * out-of-range numbers are dropped (null = unknown), and inconsistent energy
 * is flagged so the user checks the label.
 */
import { parseDietaryInfo, type ProductDietaryInfo } from './dietary';
import { kcalLooksInconsistent } from './nutrients';
import type { Nutrients } from './types';

export const OFF_SOURCE = 'open_food_facts' as const;

export interface FoodProduct {
  /** Barcode as published by Open Food Facts (digits). */
  code: string;
  name: string;
  brand: string | null;
  /** Package size as printed, e.g. "200 g". Display only. */
  quantity: string | null;
  /** Values per 100 g. Null = not published or implausible. */
  per100g: Nutrients;
  /** Grams in one serving when the label states it in grams. */
  servingG: number | null;
  /** True when the published values disagree with each other (kcal vs kJ, energy vs macros, macros over 100 g). */
  needsCheck: boolean;
  /** Allergens, traces and vegan/vegetarian analysis as declared by OFF (may be incomplete). */
  dietary: ProductDietaryInfo;
}

const KJ_PER_KCAL = 4.184;
const BARCODE = /^[0-9]{4,24}$/;

function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function inRange(v: number | null, max: number): number | null {
  if (v == null || v < 0 || v > max) return null;
  return v;
}

/** Rounds away float noise from the source (e.g. 4.90000009536743 → 4.9). */
function round1(v: number | null): number | null {
  return v == null ? null : Math.round(v * 10) / 10;
}

function text(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s === '' ? null : s.slice(0, max);
}

/**
 * Energy per 100 g in kcal. Uses the published kcal value; when only kJ is
 * published it converts (1 kcal = 4.184 kJ), which is how labels derive it.
 */
function energyKcal(n: Record<string, unknown>): number | null {
  const kcal = inRange(toNumber(n['energy-kcal_100g']), 900);
  if (kcal != null) return kcal;
  const kj = inRange(toNumber(n['energy-kj_100g']), 900 * KJ_PER_KCAL);
  return kj == null ? null : kj / KJ_PER_KCAL;
}

/** Serving grams from `serving_quantity` (OFF normalises to g/ml) or a "125 g" serving text. */
function servingGrams(p: Record<string, unknown>): number | null {
  const unit = typeof p.serving_quantity_unit === 'string' ? p.serving_quantity_unit.toLowerCase() : null;
  const fromQty = toNumber(p.serving_quantity);
  if (fromQty != null && fromQty > 0 && fromQty <= 2000 && (unit == null || unit === 'g')) {
    // Without a unit, only trust it when the serving text is in grams too.
    const servingText = typeof p.serving_size === 'string' ? p.serving_size : '';
    if (unit === 'g' || /\d\s*g\b/i.test(servingText)) return round1(fromQty);
  }
  if (typeof p.serving_size === 'string') {
    const m = /(\d+(?:[.,]\d+)?)\s*g\b/i.exec(p.serving_size);
    const g = m ? toNumber(m[1]) : null;
    if (g != null && g > 0 && g <= 2000) return round1(g);
  }
  return null;
}

/** Picks the product name in the user's language, then the generic one. */
function productName(p: Record<string, unknown>, language: string): string | null {
  const lang = language.slice(0, 2).toLowerCase();
  return text(p[`product_name_${lang}`], 120) ?? text(p.product_name, 120) ?? text(p.product_name_en, 120);
}

/**
 * One raw OFF product → FoodProduct, or null when it can't be logged
 * (no barcode, no name, or no usable nutrient at all).
 */
export function parseOffProduct(raw: unknown, language: string): FoodProduct | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const code = typeof p.code === 'string' ? p.code.trim() : null;
  if (!code || !BARCODE.test(code)) return null;
  const name = productName(p, language);
  if (!name) return null;
  const n = (p.nutriments && typeof p.nutriments === 'object' ? p.nutriments : {}) as Record<string, unknown>;
  const per100g: Nutrients = {
    kcal: round1(energyKcal(n)),
    proteinG: round1(inRange(toNumber(n.proteins_100g), 100)),
    carbsG: round1(inRange(toNumber(n.carbohydrates_100g), 100)),
    fatG: round1(inRange(toNumber(n.fat_100g), 100)),
  };
  if (per100g.kcal == null && per100g.proteinG == null && per100g.carbsG == null && per100g.fatG == null) return null;
  const macroGrams = (per100g.proteinG ?? 0) + (per100g.carbsG ?? 0) + (per100g.fatG ?? 0);
  // Published kcal and kJ should describe the same energy (labels round, so allow 10 % / 5 kcal).
  const kcalPub = toNumber(n['energy-kcal_100g']);
  const kjPub = toNumber(n['energy-kj_100g']);
  const energyMismatch = kcalPub != null && kjPub != null && Math.abs(kcalPub - kjPub / KJ_PER_KCAL) > Math.max(5, 0.1 * kcalPub);
  const brandRaw = text(p.brands, 200);
  return {
    code,
    name,
    brand: brandRaw ? (brandRaw.split(',')[0]?.trim() ?? null) || null : null,
    quantity: text(p.quantity, 40),
    per100g,
    servingG: servingGrams(p),
    // Macros can't exceed 100 g per 100 g; energy must roughly match the macros.
    needsCheck: macroGrams > 100.5 || energyMismatch || kcalLooksInconsistent(per100g),
    dietary: parseDietaryInfo(p),
  };
}

/** Search response (`products` array) → unique, loggable products in the original (relevance) order. */
export function parseOffSearch(json: unknown, language: string): FoodProduct[] {
  const list = json && typeof json === 'object' ? (json as { products?: unknown }).products : null;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: FoodProduct[] = [];
  for (const raw of list) {
    const product = parseOffProduct(raw, language);
    if (product && !seen.has(product.code)) {
      seen.add(product.code);
      out.push(product);
    }
  }
  return out;
}

export const QUERY_MIN = 2;
export const QUERY_MAX = 80;

/** Trimmed, single-spaced query, or null when too short to search. */
export function normalizeQuery(raw: string): string | null {
  const q = raw.replace(/\s+/g, ' ').trim().slice(0, QUERY_MAX);
  return q.length >= QUERY_MIN ? q : null;
}

/**
 * Open Food Facts allows 10 searches/min per user (IP). We stay under it
 * on the device so a user is never banned: 8 per rolling minute.
 */
export const SEARCH_LIMIT = 8;
export const SEARCH_WINDOW_MS = 60_000;

export type ThrottleDecision = { ok: true; recent: number[] } | { ok: false; retryInSeconds: number; recent: number[] };

/** Sliding-window throttle over the timestamps (ms) of earlier searches. */
export function checkThrottle(previous: readonly number[], now: number, limit = SEARCH_LIMIT, windowMs = SEARCH_WINDOW_MS): ThrottleDecision {
  const recent = previous.filter((t) => t > now - windowMs && t <= now).sort((a, b) => a - b);
  if (recent.length < limit) return { ok: true, recent };
  const oldest = recent[recent.length - limit] as number;
  return { ok: false, retryInSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)), recent };
}

/** Public product page, for attribution. */
export function offProductUrl(code: string): string {
  return `https://world.openfoodfacts.org/product/${encodeURIComponent(code)}`;
}

/** Text for the diary entry name: "Name (Brand)" within the 120-char limit. */
export function entryNameFor(product: FoodProduct): string {
  const withBrand = product.brand && !product.name.toLowerCase().includes(product.brand.toLowerCase()) ? `${product.name} (${product.brand})` : product.name;
  return withBrand.length <= 120 ? withBrand : product.name.slice(0, 120);
}
